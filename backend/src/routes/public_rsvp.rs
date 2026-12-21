use actix_web::{get, put, web, HttpResponse};
use chrono::Utc;
use sqlx::SqlitePool;

use crate::{
    dietary::{clean_optional_text, normalize_allergies, normalize_dietary_pref},
    error::ApiError,
    models::{Guest, Household, PublicRsvpView, Rsvp, SubmitPublicRsvpRequest, Wedding, WeddingEvent},
};

#[get("/public/rsvp/{token}")]
pub async fn get_public_rsvp(
    pool: web::Data<SqlitePool>,
    path: web::Path<String>,
) -> Result<HttpResponse, ApiError> {
    let token = path.into_inner();

    let household: Household = sqlx::query_as(
        "SELECT id, wedding_id, name, side, vip_tier, phone, rsvp_token,
                needs_accommodation, arrival_at, arrival_mode, arrival_notes,
                departure_at, notes, checked_in_at, check_in_notes, created_at
         FROM households WHERE rsvp_token = ?",
    )
    .bind(&token)
    .fetch_optional(pool.get_ref())
    .await?
    .ok_or_else(|| ApiError::NotFound("Invalid RSVP link".to_string()))?;

    let wedding: Wedding = sqlx::query_as(
        "SELECT id, owner_id, title, slug, culture_template, start_date, end_date, city, created_at
         FROM weddings WHERE id = ?",
    )
    .bind(&household.wedding_id)
    .fetch_one(pool.get_ref())
    .await?;

    let guests: Vec<Guest> = sqlx::query_as(
        "SELECT id, household_id, full_name, is_child, dietary_pref, allergies, dietary_notes, phone
         FROM guests WHERE household_id = ? ORDER BY is_child ASC, full_name ASC",
    )
    .bind(&household.id)
    .fetch_all(pool.get_ref())
    .await?;

    let invited_events: Vec<WeddingEvent> = sqlx::query_as(
        "SELECT e.id, e.wedding_id, e.name, e.category, e.description, e.starts_at, e.ends_at,
                e.venue_name, e.venue_address, e.venue_map_url, e.dress_code, e.metadata_json, e.sort_order
         FROM wedding_events e
         JOIN event_invites ei ON ei.event_id = e.id
         WHERE ei.household_id = ?
         ORDER BY e.sort_order ASC, e.name ASC",
    )
    .bind(&household.id)
    .fetch_all(pool.get_ref())
    .await?;

    let rsvps: Vec<Rsvp> = sqlx::query_as(
        "SELECT r.event_id, r.guest_id, r.status, r.updated_at
         FROM rsvps r
         JOIN guests g ON g.id = r.guest_id
         WHERE g.household_id = ?",
    )
    .bind(&household.id)
    .fetch_all(pool.get_ref())
    .await?;

    let mut event_dates: Vec<&str> = invited_events
        .iter()
        .filter_map(|e| e.starts_at.as_deref())
        .map(str::trim)
        .filter(|s| s.len() >= 10)
        .map(|s| &s[..10])
        .collect();
    event_dates.sort_unstable();

    let (wedding_start_date, wedding_end_date) = match (event_dates.first(), event_dates.last()) {
        (Some(min_d), Some(max_d)) => (
            Some((*min_d).to_string()),
            if min_d == max_d {
                None
            } else {
                Some((*max_d).to_string())
            },
        ),
        _ => (wedding.start_date, wedding.end_date),
    };

    Ok(HttpResponse::Ok().json(PublicRsvpView {
        wedding_title: wedding.title,
        wedding_city: wedding.city,
        wedding_start_date,
        wedding_end_date,
        culture_template: wedding.culture_template,
        household,
        guests,
        invited_events,
        rsvps,
    }))
}

#[put("/public/rsvp/{token}")]
pub async fn submit_public_rsvp(
    pool: web::Data<SqlitePool>,
    path: web::Path<String>,
    body: web::Json<SubmitPublicRsvpRequest>,
) -> Result<HttpResponse, ApiError> {
    let token = path.into_inner();

    let household: Household = sqlx::query_as(
        "SELECT id, wedding_id, name, side, vip_tier, phone, rsvp_token,
                needs_accommodation, arrival_at, arrival_mode, arrival_notes,
                departure_at, notes, checked_in_at, check_in_notes, created_at
         FROM households WHERE rsvp_token = ?",
    )
    .bind(&token)
    .fetch_optional(pool.get_ref())
    .await?
    .ok_or_else(|| ApiError::NotFound("Invalid RSVP link".to_string()))?;

    let now = Utc::now().to_rfc3339();
    let mut tx = pool.begin().await?;

    for item in &body.rsvps {
        if !matches!(item.status.as_str(), "pending" | "attending" | "declined") {
            return Err(ApiError::BadRequest(format!(
                "Invalid RSVP status: {}",
                item.status
            )));
        }

        // Verify guest belongs to this household and household is invited to this event
        let allowed: Option<(i64,)> = sqlx::query_as(
            "SELECT 1 FROM guests g
             JOIN event_invites ei ON ei.household_id = g.household_id
             WHERE g.id = ? AND g.household_id = ? AND ei.event_id = ?",
        )
        .bind(&item.guest_id)
        .bind(&household.id)
        .bind(&item.event_id)
        .fetch_optional(&mut *tx)
        .await?;

        if allowed.is_none() {
            continue;
        }

        sqlx::query(
            "INSERT INTO rsvps (event_id, guest_id, status, updated_at)
             VALUES (?, ?, ?, ?)
             ON CONFLICT(event_id, guest_id) DO UPDATE SET status = excluded.status, updated_at = excluded.updated_at",
        )
        .bind(&item.event_id)
        .bind(&item.guest_id)
        .bind(&item.status)
        .bind(&now)
        .execute(&mut *tx)
        .await?;
    }

    for d in &body.guest_dietary {
        let dietary_notes = clean_optional_text(d.dietary_notes.as_deref());
        let allergies = normalize_allergies(d.allergies.as_deref());
        if d.dietary_pref.is_some() {
            let dietary_pref = normalize_dietary_pref(d.dietary_pref.as_deref())?;
            sqlx::query(
                "UPDATE guests
                 SET dietary_pref = ?, allergies = ?, dietary_notes = ?
                 WHERE id = ? AND household_id = ?",
            )
            .bind(&dietary_pref)
            .bind(&allergies)
            .bind(&dietary_notes)
            .bind(&d.guest_id)
            .bind(&household.id)
            .execute(&mut *tx)
            .await?;
        } else {
            sqlx::query(
                "UPDATE guests
                 SET allergies = ?, dietary_notes = ?
                 WHERE id = ? AND household_id = ?",
            )
            .bind(&allergies)
            .bind(&dietary_notes)
            .bind(&d.guest_id)
            .bind(&household.id)
            .execute(&mut *tx)
            .await?;
        }
    }

    let needs_acc = body
        .needs_accommodation
        .map(|b| if b { 1 } else { 0 })
        .unwrap_or(household.needs_accommodation);

    sqlx::query(
        "UPDATE households
         SET needs_accommodation = ?,
             arrival_at = COALESCE(?, arrival_at),
             arrival_mode = COALESCE(?, arrival_mode),
             arrival_notes = COALESCE(?, arrival_notes),
             departure_at = COALESCE(?, departure_at)
         WHERE id = ?",
    )
    .bind(needs_acc)
    .bind(&body.arrival_at)
    .bind(&body.arrival_mode)
    .bind(&body.arrival_notes)
    .bind(&body.departure_at)
    .bind(&household.id)
    .execute(&mut *tx)
    .await?;

    tx.commit().await?;

    Ok(HttpResponse::Ok().json(serde_json::json!({ "ok": true, "updated_at": now })))
}
