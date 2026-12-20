use actix_web::{delete, get, post, put, web, HttpResponse};
use chrono::{Duration, NaiveDate, Utc};
use sqlx::SqlitePool;
use std::collections::{BTreeMap, HashMap};
use uuid::Uuid;

use crate::{
    auth::AuthenticatedUser,
    dietary::{increment_dietary_count, parse_allergy_list},
    error::ApiError,
    models::{
        AllergyCount, CreateWeddingRequest, DietaryCounts, EventCateringSummary, EventHeadcount,
        FlaggedCateringGuest, SideBreakdown, UpdateWeddingRequest, Wedding, WeddingCateringReport,
        WeddingEvent, WeddingSummary,
    },
    routes::ensure_wedding_owner,
    templates::find_template,
};

fn slugify(input: &str) -> String {
    let base: String = input
        .to_lowercase()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
        .collect();
    let trimmed = base
        .split('-')
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join("-");
    if trimmed.is_empty() {
        format!("wedding-{}", &Uuid::new_v4().to_string()[..6])
    } else {
        trimmed
    }
}

fn parse_optional_date(raw: Option<&str>, field_name: &str) -> Result<Option<NaiveDate>, ApiError> {
    let Some(s) = raw.map(str::trim).filter(|s| !s.is_empty()) else {
        return Ok(None);
    };
    NaiveDate::parse_from_str(s, "%Y-%m-%d")
        .map(Some)
        .map_err(|_| ApiError::BadRequest(format!("{field_name} must be formatted as YYYY-MM-DD")))
}

#[get("/weddings")]
pub async fn list_weddings(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
) -> Result<HttpResponse, ApiError> {
    let mut weddings: Vec<Wedding> = sqlx::query_as(
        "SELECT id, owner_id, title, slug, culture_template, start_date, end_date, city, created_at
         FROM weddings WHERE owner_id = ? ORDER BY created_at DESC",
    )
    .bind(&auth.id)
    .fetch_all(pool.get_ref())
    .await?;

    let event_ranges: Vec<(String, Option<String>, Option<String>)> = sqlx::query_as(
        "SELECT e.wedding_id,
                MIN(SUBSTR(TRIM(e.starts_at), 1, 10)),
                MAX(SUBSTR(TRIM(e.starts_at), 1, 10))
         FROM wedding_events e
         JOIN weddings w ON w.id = e.wedding_id
         WHERE w.owner_id = ? AND e.starts_at IS NOT NULL AND TRIM(e.starts_at) != ''
         GROUP BY e.wedding_id",
    )
    .bind(&auth.id)
    .fetch_all(pool.get_ref())
    .await?;

    let range_map: HashMap<String, (Option<String>, Option<String>)> = event_ranges
        .into_iter()
        .map(|(wid, min_d, max_d)| (wid, (min_d, max_d)))
        .collect();

    for w in &mut weddings {
        if let Some((min_d, max_d)) = range_map.get(&w.id) {
            if min_d.is_some() {
                w.start_date = min_d.clone();
                w.end_date = if max_d == min_d { None } else { max_d.clone() };
            }
        }
    }

    Ok(HttpResponse::Ok().json(weddings))
}

#[post("/weddings")]
pub async fn create_wedding(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    body: web::Json<CreateWeddingRequest>,
) -> Result<HttpResponse, ApiError> {
    let title = body.title.trim().to_string();
    if title.is_empty() {
        return Err(ApiError::BadRequest("Wedding title is required".to_string()));
    }

    let culture_id = body
        .culture_template
        .as_deref()
        .unwrap_or("custom")
        .trim()
        .to_string();
    let template = find_template(&culture_id).ok_or_else(|| {
        ApiError::BadRequest(format!("Unknown culture template: {culture_id}"))
    })?;

    let start_date_parsed = parse_optional_date(body.start_date.as_deref(), "Start date")?;
    let end_date_parsed = parse_optional_date(body.end_date.as_deref(), "End date")?;

    // Allow a 1-day UTC tolerance so users in non-UTC timezones don't hit false rejections around midnight.
    let earliest_allowed = Utc::now().date_naive() - Duration::days(1);
    if let Some(start) = start_date_parsed {
        if start < earliest_allowed {
            return Err(ApiError::BadRequest(
                "Start date cannot be in the past".to_string(),
            ));
        }
    }

    if end_date_parsed.is_some() && start_date_parsed.is_none() {
        return Err(ApiError::BadRequest(
            "Start date is required when end date is provided".to_string(),
        ));
    }

    if let (Some(start), Some(end)) = (start_date_parsed, end_date_parsed) {
        if end < start {
            return Err(ApiError::BadRequest(
                "End date cannot be earlier than start date".to_string(),
            ));
        }
    }

    let start_date = start_date_parsed.map(|d| d.format("%Y-%m-%d").to_string());
    let end_date = end_date_parsed.map(|d| d.format("%Y-%m-%d").to_string());

    let mut slug = body
        .slug
        .as_deref()
        .filter(|s| !s.trim().is_empty())
        .map(slugify)
        .unwrap_or_else(|| slugify(&title));

    let existing_slug: Option<(String,)> =
        sqlx::query_as("SELECT id FROM weddings WHERE slug = ?")
            .bind(&slug)
            .fetch_optional(pool.get_ref())
            .await?;
    if existing_slug.is_some() {
        slug = format!("{}-{}", slug, &Uuid::new_v4().to_string()[..6]);
    }

    let id = Uuid::new_v4().to_string();
    let created_at = Utc::now().to_rfc3339();

    let mut tx = pool.begin().await?;
    sqlx::query(
        "INSERT INTO weddings (id, owner_id, title, slug, culture_template, start_date, end_date, city, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(&auth.id)
    .bind(&title)
    .bind(&slug)
    .bind(&template.id)
    .bind(&start_date)
    .bind(&end_date)
    .bind(&body.city)
    .bind(&created_at)
    .execute(&mut *tx)
    .await?;

    let mut event_ids_by_name: HashMap<String, String> = HashMap::new();
    if body.seed_template_events && !template.events.is_empty() {
        for ev in &template.events {
            let ev_id = Uuid::new_v4().to_string();
            let metadata_json = serde_json::json!({
                "source_template": template.id,
                "ritual_tags": ev.ritual_tags,
                "default_duration_hours": ev.default_duration_hours
            })
            .to_string();

            sqlx::query(
                "INSERT INTO wedding_events
                 (id, wedding_id, name, category, description, dress_code, metadata_json, sort_order)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            )
            .bind(&ev_id)
            .bind(&id)
            .bind(&ev.name)
            .bind(&ev.category)
            .bind(&ev.description)
            .bind(&ev.typical_dress_code)
            .bind(&metadata_json)
            .bind(ev.sort_order)
            .execute(&mut *tx)
            .await?;

            event_ids_by_name.insert(ev.name.to_lowercase(), ev_id);
        }
    }

    if body.seed_template_checklists && !template.checklist.is_empty() {
        for item in &template.checklist {
            let item_id = Uuid::new_v4().to_string();
            let event_id = item
                .event_name
                .as_deref()
                .and_then(|name| event_ids_by_name.get(&name.to_lowercase()))
                .cloned();
            let item_created_at = Utc::now().to_rfc3339();

            sqlx::query(
                "INSERT INTO checklist_items
                 (id, wedding_id, event_id, title, category, side, assigned_to, notes,
                  is_completed, source_template, sort_order, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, NULL, ?, 0, ?, ?, ?)",
            )
            .bind(&item_id)
            .bind(&id)
            .bind(&event_id)
            .bind(&item.title)
            .bind(&item.category)
            .bind(&item.side)
            .bind(&item.notes)
            .bind(&template.id)
            .bind(item.sort_order)
            .bind(&item_created_at)
            .execute(&mut *tx)
            .await?;
        }
    }

    tx.commit().await?;

    Ok(HttpResponse::Created().json(Wedding {
        id,
        owner_id: auth.id,
        title,
        slug,
        culture_template: template.id,
        start_date,
        end_date,
        city: body.city.clone(),
        created_at,
    }))
}

#[get("/weddings/{wedding_id}")]
pub async fn get_wedding(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<String>,
) -> Result<HttpResponse, ApiError> {
    let wedding_id = path.into_inner();
    let mut wedding: Wedding = sqlx::query_as(
        "SELECT id, owner_id, title, slug, culture_template, start_date, end_date, city, created_at
         FROM weddings WHERE id = ? AND owner_id = ?",
    )
    .bind(&wedding_id)
    .bind(&auth.id)
    .fetch_one(pool.get_ref())
    .await?;

    let (min_d, max_d): (Option<String>, Option<String>) = sqlx::query_as(
        "SELECT MIN(SUBSTR(TRIM(starts_at), 1, 10)), MAX(SUBSTR(TRIM(starts_at), 1, 10))
         FROM wedding_events
         WHERE wedding_id = ? AND starts_at IS NOT NULL AND TRIM(starts_at) != ''",
    )
    .bind(&wedding_id)
    .fetch_one(pool.get_ref())
    .await?;

    if min_d.is_some() {
        wedding.start_date = min_d.clone();
        wedding.end_date = if max_d == min_d { None } else { max_d };
    }

    Ok(HttpResponse::Ok().json(wedding))
}

#[put("/weddings/{wedding_id}")]
pub async fn update_wedding(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<String>,
    body: web::Json<UpdateWeddingRequest>,
) -> Result<HttpResponse, ApiError> {
    let wedding_id = path.into_inner();
    let current: Wedding = sqlx::query_as(
        "SELECT id, owner_id, title, slug, culture_template, start_date, end_date, city, created_at
         FROM weddings WHERE id = ? AND owner_id = ?",
    )
    .bind(&wedding_id)
    .bind(&auth.id)
    .fetch_one(pool.get_ref())
    .await?;

    let title = match body.title.as_deref() {
        Some(raw) => {
            let trimmed = raw.trim();
            if trimmed.is_empty() {
                return Err(ApiError::BadRequest("Wedding title is required".to_string()));
            }
            trimmed.to_string()
        }
        None => current.title,
    };

    let city = match body.city.as_deref() {
        Some(raw) => {
            let trimmed = raw.trim();
            if trimmed.is_empty() {
                None
            } else {
                Some(trimmed.to_string())
            }
        }
        None => current.city,
    };

    let start_date_str = match body.start_date.as_deref() {
        Some(raw) => {
            let parsed = parse_optional_date(Some(raw), "start_date")?;
            parsed.map(|d| d.format("%Y-%m-%d").to_string())
        }
        None => current.start_date,
    };

    let end_date_str = match body.end_date.as_deref() {
        Some(raw) => {
            let parsed = parse_optional_date(Some(raw), "end_date")?;
            parsed.map(|d| d.format("%Y-%m-%d").to_string())
        }
        None => current.end_date,
    };

    if let (Some(s), Some(e)) = (start_date_str.as_deref(), end_date_str.as_deref()) {
        if e < s {
            return Err(ApiError::BadRequest(
                "end_date cannot be earlier than start_date".to_string(),
            ));
        }
    }

    sqlx::query(
        "UPDATE weddings SET title = ?, city = ?, start_date = ?, end_date = ?
         WHERE id = ? AND owner_id = ?",
    )
    .bind(&title)
    .bind(&city)
    .bind(&start_date_str)
    .bind(&end_date_str)
    .bind(&wedding_id)
    .bind(&auth.id)
    .execute(pool.get_ref())
    .await?;

    Ok(HttpResponse::Ok().json(Wedding {
        id: current.id,
        owner_id: current.owner_id,
        title,
        slug: current.slug,
        culture_template: current.culture_template,
        start_date: start_date_str,
        end_date: end_date_str,
        city,
        created_at: current.created_at,
    }))
}

#[delete("/weddings/{wedding_id}")]
pub async fn delete_wedding(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<String>,
) -> Result<HttpResponse, ApiError> {
    let wedding_id = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &auth.id).await?;
    sqlx::query("DELETE FROM weddings WHERE id = ?")
        .bind(&wedding_id)
        .execute(pool.get_ref())
        .await?;
    Ok(HttpResponse::NoContent().finish())
}

#[get("/weddings/{wedding_id}/summary")]
pub async fn get_summary(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<String>,
) -> Result<HttpResponse, ApiError> {
    let wedding_id = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &auth.id).await?;

    let (total_households,): (i64,) =
        sqlx::query_as("SELECT COUNT(*) FROM households WHERE wedding_id = ?")
            .bind(&wedding_id)
            .fetch_one(pool.get_ref())
            .await?;

    let (total_guests,): (i64,) = sqlx::query_as(
        "SELECT COUNT(*) FROM guests g
         JOIN households h ON g.household_id = h.id
         WHERE h.wedding_id = ?",
    )
    .bind(&wedding_id)
    .fetch_one(pool.get_ref())
    .await?;

    let (accommodation_needed_households,): (i64,) = sqlx::query_as(
        "SELECT COUNT(*) FROM households WHERE wedding_id = ? AND needs_accommodation = 1",
    )
    .bind(&wedding_id)
    .fetch_one(pool.get_ref())
    .await?;

    let (total_rooms, total_room_capacity): (i64, i64) = sqlx::query_as(
        "SELECT COUNT(*), COALESCE(SUM(capacity), 0) FROM rooms WHERE wedding_id = ?",
    )
    .bind(&wedding_id)
    .fetch_one(pool.get_ref())
    .await?;

    let (assigned_guests_in_rooms,): (i64,) = sqlx::query_as(
        "SELECT COUNT(*) FROM guests g
         JOIN room_assignments ra ON ra.household_id = g.household_id
         JOIN rooms r ON r.id = ra.room_id
         WHERE r.wedding_id = ?",
    )
    .bind(&wedding_id)
    .fetch_one(pool.get_ref())
    .await?;

    let side_rows: Vec<(String, i64, i64)> = sqlx::query_as(
        "SELECT h.side, COUNT(DISTINCT h.id), COUNT(g.id)
         FROM households h
         LEFT JOIN guests g ON g.household_id = h.id
         WHERE h.wedding_id = ?
         GROUP BY h.side",
    )
    .bind(&wedding_id)
    .fetch_all(pool.get_ref())
    .await?;

    let side_breakdown = side_rows
        .into_iter()
        .map(|(side, households, guests)| SideBreakdown {
            side,
            households,
            guests,
        })
        .collect();

    let events: Vec<WeddingEvent> = sqlx::query_as(
        "SELECT id, wedding_id, name, category, description, starts_at, ends_at,
                venue_name, venue_address, venue_map_url, dress_code, metadata_json, sort_order
         FROM wedding_events WHERE wedding_id = ? ORDER BY sort_order ASC, name ASC",
    )
    .bind(&wedding_id)
    .fetch_all(pool.get_ref())
    .await?;

    let mut event_headcounts = Vec::with_capacity(events.len());
    for ev in events {
        let (invited_households,): (i64,) =
            sqlx::query_as("SELECT COUNT(*) FROM event_invites WHERE event_id = ?")
                .bind(&ev.id)
                .fetch_one(pool.get_ref())
                .await?;

        let (invited_guests,): (i64,) = sqlx::query_as(
            "SELECT COUNT(*) FROM guests g
             JOIN event_invites ei ON ei.household_id = g.household_id
             WHERE ei.event_id = ?",
        )
        .bind(&ev.id)
        .fetch_one(pool.get_ref())
        .await?;

        let (attending, attending_adults, attending_kids, declined): (i64, i64, i64, i64) =
            sqlx::query_as(
                "SELECT
                    COALESCE(SUM(CASE WHEN r.status = 'attending' THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN r.status = 'attending' AND g.is_child = 0 THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN r.status = 'attending' AND g.is_child = 1 THEN 1 ELSE 0 END), 0),
                    COALESCE(SUM(CASE WHEN r.status = 'declined' THEN 1 ELSE 0 END), 0)
                 FROM event_invites ei
                 JOIN guests g ON g.household_id = ei.household_id
                 LEFT JOIN rsvps r ON r.event_id = ei.event_id AND r.guest_id = g.id
                 WHERE ei.event_id = ?",
            )
            .bind(&ev.id)
            .fetch_one(pool.get_ref())
            .await?;

        let attending_diet_rows: Vec<(String, Option<String>)> = sqlx::query_as(
            "SELECT g.dietary_pref, g.allergies
             FROM event_invites ei
             JOIN guests g ON g.household_id = ei.household_id
             JOIN rsvps r ON r.event_id = ei.event_id AND r.guest_id = g.id
             WHERE ei.event_id = ? AND r.status = 'attending'",
        )
        .bind(&ev.id)
        .fetch_all(pool.get_ref())
        .await?;

        let mut dietary = DietaryCounts::default();
        let mut allergy_count = 0i64;
        for (pref, allergies) in attending_diet_rows {
            increment_dietary_count(&mut dietary, &pref);
            if !parse_allergy_list(allergies.as_deref()).is_empty() {
                allergy_count += 1;
            }
        }

        let pending = (invited_guests - attending - declined).max(0);

        event_headcounts.push(EventHeadcount {
            event_id: ev.id,
            event_name: ev.name,
            category: ev.category,
            starts_at: ev.starts_at,
            invited_households,
            invited_guests,
            attending,
            attending_adults,
            attending_kids,
            declined,
            pending,
            dietary,
            allergy_count,
        });
    }

    Ok(HttpResponse::Ok().json(WeddingSummary {
        total_households,
        total_guests,
        accommodation_needed_households,
        total_rooms,
        total_room_capacity,
        assigned_guests_in_rooms,
        side_breakdown,
        events: event_headcounts,
    }))
}

#[get("/weddings/{wedding_id}/catering")]
pub async fn get_catering_report(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<String>,
) -> Result<HttpResponse, ApiError> {
    let wedding_id = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &auth.id).await?;

    let events: Vec<WeddingEvent> = sqlx::query_as(
        "SELECT id, wedding_id, name, category, description, starts_at, ends_at,
                venue_name, venue_address, venue_map_url, dress_code, metadata_json, sort_order
         FROM wedding_events WHERE wedding_id = ? ORDER BY sort_order ASC, name ASC",
    )
    .bind(&wedding_id)
    .fetch_all(pool.get_ref())
    .await?;

    #[allow(clippy::type_complexity)]
    let rows: Vec<(
        String,         // event_id
        String,         // guest_id
        String,         // guest_name
        String,         // household_name
        i64,            // is_child
        String,         // dietary_pref
        Option<String>, // allergies
        Option<String>, // dietary_notes
        Option<String>, // rsvp status
    )> = sqlx::query_as(
        "SELECT ei.event_id, g.id, g.full_name, h.name, g.is_child,
                g.dietary_pref, g.allergies, g.dietary_notes, r.status
         FROM wedding_events e
         JOIN event_invites ei ON ei.event_id = e.id
         JOIN households h ON h.id = ei.household_id
         JOIN guests g ON g.household_id = h.id
         LEFT JOIN rsvps r ON r.event_id = ei.event_id AND r.guest_id = g.id
         WHERE e.wedding_id = ?
         ORDER BY h.name ASC, g.full_name ASC",
    )
    .bind(&wedding_id)
    .fetch_all(pool.get_ref())
    .await?;

    let mut by_event: HashMap<String, Vec<_>> = HashMap::new();
    for row in rows {
        by_event.entry(row.0.clone()).or_default().push(row);
    }

    let mut summaries = Vec::with_capacity(events.len());
    for ev in events {
        let ev_rows = by_event.remove(&ev.id).unwrap_or_default();
        let invited_guests = ev_rows.len() as i64;
        let mut attending = 0i64;
        let mut attending_adults = 0i64;
        let mut attending_kids = 0i64;
        let mut declined = 0i64;
        let mut dietary = DietaryCounts::default();
        let mut pending_dietary = DietaryCounts::default();
        let mut allergy_guest_count = 0i64;
        let mut allergen_map: BTreeMap<String, (String, Vec<String>)> = BTreeMap::new();
        let mut flagged_guests = Vec::new();

        for (
            _eid,
            guest_id,
            guest_name,
            household_name,
            is_child,
            dietary_pref,
            allergies,
            dietary_notes,
            status,
        ) in ev_rows
        {
            match status.as_deref() {
                Some("attending") => {
                    attending += 1;
                    if is_child == 1 {
                        attending_kids += 1;
                    } else {
                        attending_adults += 1;
                    }
                    increment_dietary_count(&mut dietary, &dietary_pref);

                    let parsed_allergies = parse_allergy_list(allergies.as_deref());
                    let has_allergies = !parsed_allergies.is_empty();
                    if has_allergies {
                        allergy_guest_count += 1;
                        for allergen in parsed_allergies {
                            let key = allergen.to_lowercase();
                            let entry = allergen_map
                                .entry(key)
                                .or_insert_with(|| (allergen, Vec::new()));
                            entry.1.push(guest_name.clone());
                        }
                    }

                    let has_notes = dietary_notes
                        .as_deref()
                        .map(str::trim)
                        .is_some_and(|s| !s.is_empty());
                    if has_allergies || has_notes || dietary_pref == "jain" {
                        flagged_guests.push(FlaggedCateringGuest {
                            guest_id,
                            guest_name,
                            household_name,
                            is_child,
                            dietary_pref,
                            allergies,
                            dietary_notes,
                        });
                    }
                }
                Some("declined") => {
                    declined += 1;
                }
                _ => {
                    increment_dietary_count(&mut pending_dietary, &dietary_pref);
                }
            }
        }

        let pending = (invited_guests - attending - declined).max(0);
        let mut allergy_breakdown: Vec<AllergyCount> = allergen_map
            .into_values()
            .map(|(allergen, guest_names)| AllergyCount {
                count: guest_names.len() as i64,
                allergen,
                guest_names,
            })
            .collect();
        allergy_breakdown.sort_by(|a, b| b.count.cmp(&a.count).then_with(|| a.allergen.cmp(&b.allergen)));

        summaries.push(EventCateringSummary {
            event_id: ev.id,
            event_name: ev.name,
            category: ev.category,
            starts_at: ev.starts_at,
            venue_name: ev.venue_name,
            invited_guests,
            attending,
            attending_adults,
            attending_kids,
            pending,
            declined,
            dietary,
            pending_dietary,
            allergy_guest_count,
            allergy_breakdown,
            flagged_guests,
        });
    }

    Ok(HttpResponse::Ok().json(WeddingCateringReport { events: summaries }))
}
