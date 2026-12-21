use std::collections::{HashMap, HashSet};

use actix_web::{delete, get, post, put, web, HttpResponse};
use chrono::Utc;
use sqlx::SqlitePool;
use uuid::Uuid;

use crate::{
    auth::AuthenticatedUser,
    dietary::{
        clean_optional_text, normalize_allergies, normalize_dietary_pref,
        normalize_dietary_pref_lenient,
    },
    error::ApiError,
    models::{
        BatchSetInvitesRequest, BatchSetInvitesResponse, CreateHouseholdRequest, Guest, GuestInput,
        Household, HouseholdDetail, ImportGuestsRequest, ImportGuestsResponse, Rsvp,
        SaveHouseholdRequest, SaveHouseholdResponse, SetInvitesRequest, UpdateGuestDietaryRequest,
        UpdateHouseholdRequest,
    },
    routes::ensure_wedding_owner,
};

fn generate_rsvp_token() -> String {
    format!(
        "{}{}",
        &Uuid::new_v4().simple().to_string()[..10],
        &Uuid::new_v4().simple().to_string()[..6]
    )
}

fn clean_optional_phone(raw: Option<&str>) -> Option<String> {
    raw.map(str::trim)
        .filter(|s| !s.is_empty())
        .map(str::to_string)
}

fn normalize_phone_key(raw: Option<&str>) -> Option<String> {
    let key: String = raw?
        .trim()
        .chars()
        .filter(|c| !matches!(c, '+' | ' ' | '-' | '(' | ')'))
        .collect();
    if key.is_empty() {
        None
    } else {
        Some(key)
    }
}

#[get("/weddings/{wedding_id}/households")]
pub async fn list_households(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<String>,
) -> Result<HttpResponse, ApiError> {
    let wedding_id = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &auth.id).await?;

    let households: Vec<Household> = sqlx::query_as(
        "SELECT id, wedding_id, name, side, vip_tier, phone, rsvp_token,
                needs_accommodation, arrival_at, arrival_mode, arrival_notes,
                departure_at, notes, checked_in_at, check_in_notes, created_at
         FROM households WHERE wedding_id = ? ORDER BY created_at DESC",
    )
    .bind(&wedding_id)
    .fetch_all(pool.get_ref())
    .await?;

    let guests: Vec<Guest> = sqlx::query_as(
        "SELECT g.id, g.household_id, g.full_name, g.is_child, g.dietary_pref, g.allergies, g.dietary_notes, g.phone
         FROM guests g
         JOIN households h ON h.id = g.household_id
         WHERE h.wedding_id = ?
         ORDER BY g.full_name ASC",
    )
    .bind(&wedding_id)
    .fetch_all(pool.get_ref())
    .await?;

    let invites: Vec<(String, String)> = sqlx::query_as(
        "SELECT ei.household_id, ei.event_id
         FROM event_invites ei
         JOIN households h ON h.id = ei.household_id
         WHERE h.wedding_id = ?",
    )
    .bind(&wedding_id)
    .fetch_all(pool.get_ref())
    .await?;

    let rsvps: Vec<Rsvp> = sqlx::query_as(
        "SELECT r.event_id, r.guest_id, r.status, r.updated_at
         FROM rsvps r
         JOIN guests g ON g.id = r.guest_id
         JOIN households h ON h.id = g.household_id
         WHERE h.wedding_id = ?",
    )
    .bind(&wedding_id)
    .fetch_all(pool.get_ref())
    .await?;

    let mut guest_map: HashMap<String, Vec<Guest>> = HashMap::new();
    let mut guest_to_household: HashMap<String, String> = HashMap::new();
    for g in guests {
        guest_to_household.insert(g.id.clone(), g.household_id.clone());
        guest_map.entry(g.household_id.clone()).or_default().push(g);
    }

    let mut invite_map: HashMap<String, Vec<String>> = HashMap::new();
    for (hid, eid) in invites {
        invite_map.entry(hid).or_default().push(eid);
    }

    let mut rsvp_map: HashMap<String, Vec<Rsvp>> = HashMap::new();
    for r in rsvps {
        if let Some(hid) = guest_to_household.get(&r.guest_id) {
            rsvp_map.entry(hid.clone()).or_default().push(r);
        }
    }

    let details: Vec<HouseholdDetail> = households
        .into_iter()
        .map(|h| {
            let hid = h.id.clone();
            HouseholdDetail {
                household: h,
                guests: guest_map.remove(&hid).unwrap_or_default(),
                invited_event_ids: invite_map.remove(&hid).unwrap_or_default(),
                rsvps: rsvp_map.remove(&hid).unwrap_or_default(),
            }
        })
        .collect();

    Ok(HttpResponse::Ok().json(details))
}

#[post("/weddings/{wedding_id}/households")]
pub async fn create_household(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<String>,
    body: web::Json<CreateHouseholdRequest>,
) -> Result<HttpResponse, ApiError> {
    let wedding_id = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &auth.id).await?;

    let name = body.name.trim().to_string();
    if name.is_empty() {
        return Err(ApiError::BadRequest(
            "Household name is required".to_string(),
        ));
    }

    let duplicate: Option<(String,)> = sqlx::query_as(
        "SELECT id FROM households WHERE wedding_id = ? AND LOWER(TRIM(name)) = LOWER(?)",
    )
    .bind(&wedding_id)
    .bind(&name)
    .fetch_optional(pool.get_ref())
    .await?;
    if duplicate.is_some() {
        return Err(ApiError::Conflict(format!(
            "Household '{name}' already exists"
        )));
    }

    let phone = clean_optional_phone(body.phone.as_deref());
    if let Some(phone_key) = normalize_phone_key(phone.as_deref()) {
        let dup_phone: Option<(String,)> = sqlx::query_as(
            "SELECT id FROM households
             WHERE wedding_id = ?
               AND phone IS NOT NULL
               AND TRIM(phone) != ''
               AND REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(TRIM(phone), '+', ''), ' ', ''), '-', ''), '(', ''), ')', '') = ?",
        )
        .bind(&wedding_id)
        .bind(&phone_key)
        .fetch_optional(pool.get_ref())
        .await?;
        if dup_phone.is_some() {
            return Err(ApiError::Conflict(format!(
                "A household with phone '{}' already exists",
                phone.as_deref().unwrap_or_default()
            )));
        }
    }

    let id = Uuid::new_v4().to_string();
    let side = body.side.as_deref().unwrap_or("mutual").to_string();
    let vip_tier = body.vip_tier.as_deref().unwrap_or("standard").to_string();
    let rsvp_token = generate_rsvp_token();
    let needs_accommodation = if body.needs_accommodation { 1 } else { 0 };
    let created_at = Utc::now().to_rfc3339();

    let mut tx = pool.begin().await?;
    sqlx::query(
        "INSERT INTO households
         (id, wedding_id, name, side, vip_tier, phone, rsvp_token, needs_accommodation, notes, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(&wedding_id)
    .bind(&name)
    .bind(&side)
    .bind(&vip_tier)
    .bind(&phone)
    .bind(&rsvp_token)
    .bind(needs_accommodation)
    .bind(&body.notes)
    .bind(&created_at)
    .execute(&mut *tx)
    .await?;

    let mut guests = Vec::new();
    let mut seen_guests: HashSet<String> = HashSet::new();
    for g in &body.guests {
        let gname = g.full_name.trim().to_string();
        if gname.is_empty() || !seen_guests.insert(gname.to_lowercase()) {
            continue;
        }
        let gid = Uuid::new_v4().to_string();
        let is_child = if g.is_child { 1 } else { 0 };
        let dietary_pref = normalize_dietary_pref(g.dietary_pref.as_deref())?;
        let allergies = normalize_allergies(g.allergies.as_deref());
        let dietary_notes = clean_optional_text(g.dietary_notes.as_deref());
        sqlx::query(
            "INSERT INTO guests (id, household_id, full_name, is_child, dietary_pref, allergies, dietary_notes, phone)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&gid)
        .bind(&id)
        .bind(&gname)
        .bind(is_child)
        .bind(&dietary_pref)
        .bind(&allergies)
        .bind(&dietary_notes)
        .bind(&g.phone)
        .execute(&mut *tx)
        .await?;

        guests.push(Guest {
            id: gid,
            household_id: id.clone(),
            full_name: gname,
            is_child,
            dietary_pref,
            allergies,
            dietary_notes,
            phone: g.phone.clone(),
        });
    }

    let mut rsvps = Vec::new();
    let mut invited_event_ids = Vec::new();
    let mut seen_events: HashSet<String> = HashSet::new();
    for eid in &body.invited_event_ids {
        if !seen_events.insert(eid.clone()) {
            continue;
        }
        let valid: Option<(String,)> =
            sqlx::query_as("SELECT id FROM wedding_events WHERE id = ? AND wedding_id = ?")
                .bind(eid)
                .bind(&wedding_id)
                .fetch_optional(&mut *tx)
                .await?;
        if valid.is_none() {
            continue;
        }
        sqlx::query(
            "INSERT OR IGNORE INTO event_invites (event_id, household_id) VALUES (?, ?)",
        )
        .bind(eid)
        .bind(&id)
        .execute(&mut *tx)
        .await?;
        invited_event_ids.push(eid.clone());

        for g in &guests {
            sqlx::query(
                "INSERT OR IGNORE INTO rsvps (event_id, guest_id, status, updated_at)
                 VALUES (?, ?, 'pending', ?)",
            )
            .bind(eid)
            .bind(&g.id)
            .bind(&created_at)
            .execute(&mut *tx)
            .await?;
            rsvps.push(Rsvp {
                event_id: eid.clone(),
                guest_id: g.id.clone(),
                status: "pending".to_string(),
                updated_at: created_at.clone(),
            });
        }
    }

    tx.commit().await?;

    Ok(HttpResponse::Created().json(HouseholdDetail {
        household: Household {
            id,
            wedding_id,
            name,
            side,
            vip_tier,
            phone,
            rsvp_token,
            needs_accommodation,
            arrival_at: None,
            arrival_mode: None,
            arrival_notes: None,
            departure_at: None,
            notes: body.notes.clone(),
            checked_in_at: None,
            check_in_notes: None,
            created_at,
        },
        guests,
        invited_event_ids,
        rsvps,
    }))
}

#[put("/weddings/{wedding_id}/households/{household_id}")]
pub async fn update_household(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<(String, String)>,
    body: web::Json<UpdateHouseholdRequest>,
) -> Result<HttpResponse, ApiError> {
    let (wedding_id, household_id) = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &auth.id).await?;

    let current: Household = sqlx::query_as(
        "SELECT id, wedding_id, name, side, vip_tier, phone, rsvp_token,
                needs_accommodation, arrival_at, arrival_mode, arrival_notes,
                departure_at, notes, checked_in_at, check_in_notes, created_at
         FROM households WHERE id = ? AND wedding_id = ?",
    )
    .bind(&household_id)
    .bind(&wedding_id)
    .fetch_one(pool.get_ref())
    .await?;

    let new_name = match body.name.as_deref() {
        Some(raw) => {
            let trimmed = raw.trim().to_string();
            if trimmed.is_empty() {
                return Err(ApiError::BadRequest(
                    "Household name is required".to_string(),
                ));
            }
            let duplicate: Option<(String,)> = sqlx::query_as(
                "SELECT id FROM households
                 WHERE wedding_id = ? AND id != ? AND LOWER(TRIM(name)) = LOWER(?)",
            )
            .bind(&wedding_id)
            .bind(&household_id)
            .bind(&trimmed)
            .fetch_optional(pool.get_ref())
            .await?;
            if duplicate.is_some() {
                return Err(ApiError::Conflict(format!(
                    "Household '{trimmed}' already exists"
                )));
            }
            trimmed
        }
        None => current.name,
    };

    let new_phone = match body.phone.as_deref() {
        Some(raw) => {
            let cleaned = clean_optional_phone(Some(raw));
            if let Some(phone_key) = normalize_phone_key(cleaned.as_deref()) {
                let dup_phone: Option<(String,)> = sqlx::query_as(
                    "SELECT id FROM households
                     WHERE wedding_id = ?
                       AND id != ?
                       AND phone IS NOT NULL
                       AND TRIM(phone) != ''
                       AND REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(TRIM(phone), '+', ''), ' ', ''), '-', ''), '(', ''), ')', '') = ?",
                )
                .bind(&wedding_id)
                .bind(&household_id)
                .bind(&phone_key)
                .fetch_optional(pool.get_ref())
                .await?;
                if dup_phone.is_some() {
                    return Err(ApiError::Conflict(format!(
                        "A household with phone '{}' already exists",
                        cleaned.as_deref().unwrap_or_default()
                    )));
                }
            }
            cleaned
        }
        None => current.phone,
    };

    let updated = Household {
        id: current.id,
        wedding_id: current.wedding_id,
        name: new_name,
        side: body.side.clone().unwrap_or(current.side),
        vip_tier: body.vip_tier.clone().unwrap_or(current.vip_tier),
        phone: new_phone,
        rsvp_token: current.rsvp_token,
        needs_accommodation: body
            .needs_accommodation
            .map(|b| if b { 1 } else { 0 })
            .unwrap_or(current.needs_accommodation),
        arrival_at: body.arrival_at.clone().or(current.arrival_at),
        arrival_mode: body.arrival_mode.clone().or(current.arrival_mode),
        arrival_notes: body.arrival_notes.clone().or(current.arrival_notes),
        departure_at: body.departure_at.clone().or(current.departure_at),
        notes: body.notes.clone().or(current.notes),
        checked_in_at: current.checked_in_at,
        check_in_notes: current.check_in_notes,
        created_at: current.created_at,
    };

    sqlx::query(
        "UPDATE households
         SET name = ?, side = ?, vip_tier = ?, phone = ?, needs_accommodation = ?,
             arrival_at = ?, arrival_mode = ?, arrival_notes = ?, departure_at = ?, notes = ?
         WHERE id = ? AND wedding_id = ?",
    )
    .bind(&updated.name)
    .bind(&updated.side)
    .bind(&updated.vip_tier)
    .bind(&updated.phone)
    .bind(updated.needs_accommodation)
    .bind(&updated.arrival_at)
    .bind(&updated.arrival_mode)
    .bind(&updated.arrival_notes)
    .bind(&updated.departure_at)
    .bind(&updated.notes)
    .bind(&updated.id)
    .bind(&updated.wedding_id)
    .execute(pool.get_ref())
    .await?;

    Ok(HttpResponse::Ok().json(updated))
}

#[delete("/weddings/{wedding_id}/households/{household_id}")]
pub async fn delete_household(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<(String, String)>,
) -> Result<HttpResponse, ApiError> {
    let (wedding_id, household_id) = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &auth.id).await?;

    sqlx::query("DELETE FROM households WHERE id = ? AND wedding_id = ?")
        .bind(&household_id)
        .bind(&wedding_id)
        .execute(pool.get_ref())
        .await?;

    Ok(HttpResponse::NoContent().finish())
}

#[post("/weddings/{wedding_id}/households/{household_id}/invites")]
pub async fn set_household_invites(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<(String, String)>,
    body: web::Json<SetInvitesRequest>,
) -> Result<HttpResponse, ApiError> {
    let (wedding_id, household_id) = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &auth.id).await?;

    let exists: Option<(String,)> =
        sqlx::query_as("SELECT id FROM households WHERE id = ? AND wedding_id = ?")
            .bind(&household_id)
            .bind(&wedding_id)
            .fetch_optional(pool.get_ref())
            .await?;
    if exists.is_none() {
        return Err(ApiError::NotFound("Household not found".to_string()));
    }

    let guest_ids: Vec<(String,)> =
        sqlx::query_as("SELECT id FROM guests WHERE household_id = ?")
            .bind(&household_id)
            .fetch_all(pool.get_ref())
            .await?;

    let now = Utc::now().to_rfc3339();
    let mut tx = pool.begin().await?;

    sqlx::query("DELETE FROM event_invites WHERE household_id = ?")
        .bind(&household_id)
        .execute(&mut *tx)
        .await?;

    let mut applied = Vec::new();
    let mut seen_events: HashSet<String> = HashSet::new();
    for eid in &body.event_ids {
        if !seen_events.insert(eid.clone()) {
            continue;
        }
        let valid: Option<(String,)> =
            sqlx::query_as("SELECT id FROM wedding_events WHERE id = ? AND wedding_id = ?")
                .bind(eid)
                .bind(&wedding_id)
                .fetch_optional(&mut *tx)
                .await?;
        if valid.is_none() {
            continue;
        }
        sqlx::query(
            "INSERT OR IGNORE INTO event_invites (event_id, household_id) VALUES (?, ?)",
        )
        .bind(eid)
        .bind(&household_id)
        .execute(&mut *tx)
        .await?;
        applied.push(eid.clone());

        for (gid,) in &guest_ids {
            sqlx::query(
                "INSERT OR IGNORE INTO rsvps (event_id, guest_id, status, updated_at)
                 VALUES (?, ?, 'pending', ?)",
            )
            .bind(eid)
            .bind(gid)
            .bind(&now)
            .execute(&mut *tx)
            .await?;
        }
    }

    tx.commit().await?;
    Ok(HttpResponse::Ok().json(serde_json::json!({ "invited_event_ids": applied })))
}

#[put("/weddings/{wedding_id}/invites")]
pub async fn batch_set_household_invites(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<String>,
    body: web::Json<BatchSetInvitesRequest>,
) -> Result<HttpResponse, ApiError> {
    let wedding_id = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &auth.id).await?;

    // Deduplicate updates by household_id (last entry wins if repeated).
    let mut latest_by_household: HashMap<String, Vec<String>> = HashMap::new();
    for update in &body.updates {
        latest_by_household.insert(update.household_id.clone(), update.event_ids.clone());
    }

    if latest_by_household.is_empty() {
        return Ok(HttpResponse::Ok().json(BatchSetInvitesResponse {
            updated_households: 0,
            invites: HashMap::new(),
        }));
    }

    let now = Utc::now().to_rfc3339();
    let mut tx = pool.begin().await?;

    let valid_households: HashSet<String> =
        sqlx::query_as::<_, (String,)>("SELECT id FROM households WHERE wedding_id = ?")
            .bind(&wedding_id)
            .fetch_all(&mut *tx)
            .await?
            .into_iter()
            .map(|(id,)| id)
            .collect();

    let valid_events: HashSet<String> =
        sqlx::query_as::<_, (String,)>("SELECT id FROM wedding_events WHERE wedding_id = ?")
            .bind(&wedding_id)
            .fetch_all(&mut *tx)
            .await?
            .into_iter()
            .map(|(id,)| id)
            .collect();

    let guest_rows: Vec<(String, String)> = sqlx::query_as(
        "SELECT g.household_id, g.id
         FROM guests g
         JOIN households h ON h.id = g.household_id
         WHERE h.wedding_id = ?",
    )
    .bind(&wedding_id)
    .fetch_all(&mut *tx)
    .await?;

    let mut guests_by_household: HashMap<String, Vec<String>> = HashMap::new();
    for (hid, gid) in guest_rows {
        guests_by_household.entry(hid).or_default().push(gid);
    }

    let mut applied_invites: HashMap<String, Vec<String>> = HashMap::new();

    for (household_id, event_ids) in latest_by_household {
        if !valid_households.contains(&household_id) {
            continue;
        }

        sqlx::query("DELETE FROM event_invites WHERE household_id = ?")
            .bind(&household_id)
            .execute(&mut *tx)
            .await?;

        let guest_ids = guests_by_household.get(&household_id);
        let mut applied = Vec::new();
        let mut seen_events: HashSet<String> = HashSet::new();

        for eid in event_ids {
            if !seen_events.insert(eid.clone()) || !valid_events.contains(&eid) {
                continue;
            }
            sqlx::query(
                "INSERT OR IGNORE INTO event_invites (event_id, household_id) VALUES (?, ?)",
            )
            .bind(&eid)
            .bind(&household_id)
            .execute(&mut *tx)
            .await?;

            if let Some(gids) = guest_ids {
                for gid in gids {
                    sqlx::query(
                        "INSERT OR IGNORE INTO rsvps (event_id, guest_id, status, updated_at)
                         VALUES (?, ?, 'pending', ?)",
                    )
                    .bind(&eid)
                    .bind(gid)
                    .bind(&now)
                    .execute(&mut *tx)
                    .await?;
                }
            }

            applied.push(eid);
        }

        applied_invites.insert(household_id, applied);
    }

    tx.commit().await?;

    Ok(HttpResponse::Ok().json(BatchSetInvitesResponse {
        updated_households: applied_invites.len(),
        invites: applied_invites,
    }))
}

#[put("/weddings/{wedding_id}/households/{household_id}/save")]
pub async fn save_household(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<(String, String)>,
    body: web::Json<SaveHouseholdRequest>,
) -> Result<HttpResponse, ApiError> {
    let (wedding_id, household_id) = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &auth.id).await?;

    let now = Utc::now().to_rfc3339();
    let mut tx = pool.begin().await?;

    let current: Household = sqlx::query_as(
        "SELECT id, wedding_id, name, side, vip_tier, phone, rsvp_token,
                needs_accommodation, arrival_at, arrival_mode, arrival_notes,
                departure_at, notes, checked_in_at, check_in_notes, created_at
         FROM households WHERE id = ? AND wedding_id = ?",
    )
    .bind(&household_id)
    .bind(&wedding_id)
    .fetch_optional(&mut *tx)
    .await?
    .ok_or_else(|| ApiError::NotFound("Household not found".to_string()))?;

    let new_name = match body.name.as_deref() {
        Some(raw) => {
            let trimmed = raw.trim().to_string();
            if trimmed.is_empty() {
                return Err(ApiError::BadRequest(
                    "Household name is required".to_string(),
                ));
            }
            let duplicate: Option<(String,)> = sqlx::query_as(
                "SELECT id FROM households
                 WHERE wedding_id = ? AND id != ? AND LOWER(TRIM(name)) = LOWER(?)",
            )
            .bind(&wedding_id)
            .bind(&household_id)
            .bind(&trimmed)
            .fetch_optional(&mut *tx)
            .await?;
            if duplicate.is_some() {
                return Err(ApiError::Conflict(format!(
                    "Household '{trimmed}' already exists"
                )));
            }
            trimmed
        }
        None => current.name,
    };

    let new_phone = match body.phone.as_deref() {
        Some(raw) => {
            let cleaned = clean_optional_phone(Some(raw));
            if let Some(phone_key) = normalize_phone_key(cleaned.as_deref()) {
                let dup_phone: Option<(String,)> = sqlx::query_as(
                    "SELECT id FROM households
                     WHERE wedding_id = ?
                       AND id != ?
                       AND phone IS NOT NULL
                       AND TRIM(phone) != ''
                       AND REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(TRIM(phone), '+', ''), ' ', ''), '-', ''), '(', ''), ')', '') = ?",
                )
                .bind(&wedding_id)
                .bind(&household_id)
                .bind(&phone_key)
                .fetch_optional(&mut *tx)
                .await?;
                if dup_phone.is_some() {
                    return Err(ApiError::Conflict(format!(
                        "A household with phone '{}' already exists",
                        cleaned.as_deref().unwrap_or_default()
                    )));
                }
            }
            cleaned
        }
        None => current.phone,
    };

    let updated = Household {
        id: current.id,
        wedding_id: current.wedding_id,
        name: new_name,
        side: body.side.clone().unwrap_or(current.side),
        vip_tier: body.vip_tier.clone().unwrap_or(current.vip_tier),
        phone: new_phone,
        rsvp_token: current.rsvp_token,
        needs_accommodation: body
            .needs_accommodation
            .map(|b| if b { 1 } else { 0 })
            .unwrap_or(current.needs_accommodation),
        arrival_at: current.arrival_at,
        arrival_mode: current.arrival_mode,
        arrival_notes: current.arrival_notes,
        departure_at: current.departure_at,
        notes: current.notes,
        checked_in_at: current.checked_in_at,
        check_in_notes: current.check_in_notes,
        created_at: current.created_at,
    };

    sqlx::query(
        "UPDATE households
         SET name = ?, side = ?, vip_tier = ?, phone = ?, needs_accommodation = ?
         WHERE id = ? AND wedding_id = ?",
    )
    .bind(&updated.name)
    .bind(&updated.side)
    .bind(&updated.vip_tier)
    .bind(&updated.phone)
    .bind(updated.needs_accommodation)
    .bind(&updated.id)
    .bind(&updated.wedding_id)
    .execute(&mut *tx)
    .await?;

    // 1. Delete removed guests (scoped to this household).
    let removed_set: HashSet<&str> = body.remove_guest_ids.iter().map(String::as_str).collect();
    for guest_id in &removed_set {
        sqlx::query("DELETE FROM guests WHERE id = ? AND household_id = ?")
            .bind(*guest_id)
            .bind(&household_id)
            .execute(&mut *tx)
            .await?;
    }

    // 2. Apply dietary updates for remaining existing guests.
    for d in &body.dietary_updates {
        if removed_set.contains(d.guest_id.as_str()) {
            continue;
        }
        let allergies = normalize_allergies(d.allergies.as_deref());
        let dietary_notes = clean_optional_text(d.dietary_notes.as_deref());
        match d.dietary_pref.as_deref() {
            Some(raw) => {
                let dietary_pref = normalize_dietary_pref(Some(raw))?;
                sqlx::query(
                    "UPDATE guests
                     SET dietary_pref = ?, allergies = ?, dietary_notes = ?
                     WHERE id = ? AND household_id = ?",
                )
                .bind(&dietary_pref)
                .bind(&allergies)
                .bind(&dietary_notes)
                .bind(&d.guest_id)
                .bind(&household_id)
                .execute(&mut *tx)
                .await?;
            }
            None => {
                sqlx::query(
                    "UPDATE guests
                     SET allergies = ?, dietary_notes = ?
                     WHERE id = ? AND household_id = ?",
                )
                .bind(&allergies)
                .bind(&dietary_notes)
                .bind(&d.guest_id)
                .bind(&household_id)
                .execute(&mut *tx)
                .await?;
            }
        }
    }

    // 3. Insert newly added guests and seed pending RSVPs for invited events.
    if !body.add_guests.is_empty() {
        let invited_events: Vec<(String,)> =
            sqlx::query_as("SELECT event_id FROM event_invites WHERE household_id = ?")
                .bind(&household_id)
                .fetch_all(&mut *tx)
                .await?;

        for g in &body.add_guests {
            let full_name = g.full_name.trim().to_string();
            if full_name.is_empty() {
                continue;
            }
            let guest_id = Uuid::new_v4().to_string();
            let is_child = if g.is_child { 1 } else { 0 };
            let dietary_pref = normalize_dietary_pref(g.dietary_pref.as_deref())?;
            let allergies = normalize_allergies(g.allergies.as_deref());
            let dietary_notes = clean_optional_text(g.dietary_notes.as_deref());
            let phone = clean_optional_phone(g.phone.as_deref());

            sqlx::query(
                "INSERT INTO guests (id, household_id, full_name, is_child, dietary_pref, allergies, dietary_notes, phone)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            )
            .bind(&guest_id)
            .bind(&household_id)
            .bind(&full_name)
            .bind(is_child)
            .bind(&dietary_pref)
            .bind(&allergies)
            .bind(&dietary_notes)
            .bind(&phone)
            .execute(&mut *tx)
            .await?;

            for (event_id,) in &invited_events {
                sqlx::query(
                    "INSERT OR IGNORE INTO rsvps (event_id, guest_id, status, updated_at)
                     VALUES (?, ?, 'pending', ?)",
                )
                .bind(event_id)
                .bind(&guest_id)
                .bind(&now)
                .execute(&mut *tx)
                .await?;
            }
        }
    }

    let guests: Vec<Guest> = sqlx::query_as(
        "SELECT id, household_id, full_name, is_child, dietary_pref, allergies, dietary_notes, phone
         FROM guests
         WHERE household_id = ?
         ORDER BY full_name ASC",
    )
    .bind(&household_id)
    .fetch_all(&mut *tx)
    .await?;

    let rsvps: Vec<Rsvp> = sqlx::query_as(
        "SELECT r.event_id, r.guest_id, r.status, r.updated_at
         FROM rsvps r
         JOIN guests g ON g.id = r.guest_id
         WHERE g.household_id = ?",
    )
    .bind(&household_id)
    .fetch_all(&mut *tx)
    .await?;

    tx.commit().await?;

    Ok(HttpResponse::Ok().json(SaveHouseholdResponse {
        household: updated,
        guests,
        rsvps,
    }))
}

#[post("/weddings/{wedding_id}/households/{household_id}/guests")]
pub async fn add_guest(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<(String, String)>,
    body: web::Json<GuestInput>,
) -> Result<HttpResponse, ApiError> {
    let (wedding_id, household_id) = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &auth.id).await?;

    let exists: Option<(String,)> =
        sqlx::query_as("SELECT id FROM households WHERE id = ? AND wedding_id = ?")
            .bind(&household_id)
            .bind(&wedding_id)
            .fetch_optional(pool.get_ref())
            .await?;
    if exists.is_none() {
        return Err(ApiError::NotFound("Household not found".to_string()));
    }

    let full_name = body.full_name.trim().to_string();
    if full_name.is_empty() {
        return Err(ApiError::BadRequest("Guest name is required".to_string()));
    }

    let guest_id = Uuid::new_v4().to_string();
    let is_child = if body.is_child { 1 } else { 0 };
    let dietary_pref = normalize_dietary_pref(body.dietary_pref.as_deref())?;
    let allergies = normalize_allergies(body.allergies.as_deref());
    let dietary_notes = clean_optional_text(body.dietary_notes.as_deref());
    let phone = clean_optional_phone(body.phone.as_deref());
    let now = Utc::now().to_rfc3339();

    let mut tx = pool.begin().await?;
    sqlx::query(
        "INSERT INTO guests (id, household_id, full_name, is_child, dietary_pref, allergies, dietary_notes, phone)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&guest_id)
    .bind(&household_id)
    .bind(&full_name)
    .bind(is_child)
    .bind(&dietary_pref)
    .bind(&allergies)
    .bind(&dietary_notes)
    .bind(&phone)
    .execute(&mut *tx)
    .await?;

    let invited_events: Vec<(String,)> =
        sqlx::query_as("SELECT event_id FROM event_invites WHERE household_id = ?")
            .bind(&household_id)
            .fetch_all(&mut *tx)
            .await?;
    for (event_id,) in invited_events {
        sqlx::query(
            "INSERT OR IGNORE INTO rsvps (event_id, guest_id, status, updated_at)
             VALUES (?, ?, 'pending', ?)",
        )
        .bind(&event_id)
        .bind(&guest_id)
        .bind(&now)
        .execute(&mut *tx)
        .await?;
    }

    tx.commit().await?;

    Ok(HttpResponse::Created().json(Guest {
        id: guest_id,
        household_id,
        full_name,
        is_child,
        dietary_pref,
        allergies,
        dietary_notes,
        phone,
    }))
}

#[delete("/weddings/{wedding_id}/guests/{guest_id}")]
pub async fn delete_guest(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<(String, String)>,
) -> Result<HttpResponse, ApiError> {
    let (wedding_id, guest_id) = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &auth.id).await?;

    let exists: Option<(String,)> = sqlx::query_as(
        "SELECT g.id FROM guests g
         JOIN households h ON h.id = g.household_id
         WHERE g.id = ? AND h.wedding_id = ?",
    )
    .bind(&guest_id)
    .bind(&wedding_id)
    .fetch_optional(pool.get_ref())
    .await?;
    if exists.is_none() {
        return Err(ApiError::NotFound("Guest not found".to_string()));
    }

    sqlx::query("DELETE FROM guests WHERE id = ?")
        .bind(&guest_id)
        .execute(pool.get_ref())
        .await?;

    Ok(HttpResponse::NoContent().finish())
}

#[put("/weddings/{wedding_id}/guests/{guest_id}/dietary")]
pub async fn update_guest_dietary(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<(String, String)>,
    body: web::Json<UpdateGuestDietaryRequest>,
) -> Result<HttpResponse, ApiError> {
    let (wedding_id, guest_id) = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &auth.id).await?;

    let exists: Option<Guest> = sqlx::query_as(
        "SELECT g.id, g.household_id, g.full_name, g.is_child, g.dietary_pref, g.allergies, g.dietary_notes, g.phone
         FROM guests g
         JOIN households h ON h.id = g.household_id
         WHERE g.id = ? AND h.wedding_id = ?",
    )
    .bind(&guest_id)
    .bind(&wedding_id)
    .fetch_optional(pool.get_ref())
    .await?;

    let current = exists.ok_or_else(|| ApiError::NotFound("Guest not found".to_string()))?;

    let dietary_pref = match body.dietary_pref.as_deref() {
        Some(raw) => normalize_dietary_pref(Some(raw))?,
        None => current.dietary_pref,
    };
    let allergies = normalize_allergies(body.allergies.as_deref());
    let dietary_notes = clean_optional_text(body.dietary_notes.as_deref());

    sqlx::query(
        "UPDATE guests
         SET dietary_pref = ?, allergies = ?, dietary_notes = ?
         WHERE id = ?",
    )
    .bind(&dietary_pref)
    .bind(&allergies)
    .bind(&dietary_notes)
    .bind(&guest_id)
    .execute(pool.get_ref())
    .await?;

    Ok(HttpResponse::Ok().json(Guest {
        dietary_pref,
        allergies,
        dietary_notes,
        ..current
    }))
}

#[post("/weddings/{wedding_id}/guests/import")]
pub async fn import_guests(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<String>,
    body: web::Json<ImportGuestsRequest>,
) -> Result<HttpResponse, ApiError> {
    let wedding_id = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &auth.id).await?;

    let now = Utc::now().to_rfc3339();
    let mut households_created = 0usize;
    let mut households_merged = 0usize;
    let mut guests_created = 0usize;
    let mut guests_skipped = 0usize;

    let mut tx = pool.begin().await?;

    // Pre-load existing households for this wedding so CSV rows merge by normalized name
    let existing_households: Vec<(String, String)> =
        sqlx::query_as("SELECT id, name FROM households WHERE wedding_id = ?")
            .bind(&wedding_id)
            .fetch_all(&mut *tx)
            .await?;
    let mut household_ids: HashMap<String, String> = HashMap::new();
    let mut existing_household_set: HashSet<String> = HashSet::new();
    for (hid, name) in existing_households {
        existing_household_set.insert(hid.clone());
        household_ids.insert(name.trim().to_lowercase(), hid);
    }

    // Pre-load existing guests for deduplication by (household_id, lower(trim(full_name)))
    let existing_guest_rows: Vec<(String, String)> = sqlx::query_as(
        "SELECT g.household_id, g.full_name
         FROM guests g
         JOIN households h ON h.id = g.household_id
         WHERE h.wedding_id = ?",
    )
    .bind(&wedding_id)
    .fetch_all(&mut *tx)
    .await?;
    let mut existing_guests: HashSet<(String, String)> = existing_guest_rows
        .into_iter()
        .map(|(hid, name)| (hid, name.trim().to_lowercase()))
        .collect();

    // Pre-load existing event invites per household so merged guests preserve current invites
    let existing_invite_rows: Vec<(String, String)> = sqlx::query_as(
        "SELECT ei.household_id, ei.event_id
         FROM event_invites ei
         JOIN households h ON h.id = ei.household_id
         WHERE h.wedding_id = ?",
    )
    .bind(&wedding_id)
    .fetch_all(&mut *tx)
    .await?;
    let mut household_events: HashMap<String, Vec<String>> = HashMap::new();
    for (hid, eid) in existing_invite_rows {
        household_events.entry(hid).or_default().push(eid);
    }

    let mut merged_in_batch: HashSet<String> = HashSet::new();

    // Validate & deduplicate event IDs once (applied to newly created households only)
    let mut valid_events = Vec::new();
    let mut seen_events: HashSet<String> = HashSet::new();
    for eid in &body.invite_event_ids {
        if !seen_events.insert(eid.clone()) {
            continue;
        }
        let valid: Option<(String,)> =
            sqlx::query_as("SELECT id FROM wedding_events WHERE id = ? AND wedding_id = ?")
                .bind(eid)
                .bind(&wedding_id)
                .fetch_optional(&mut *tx)
                .await?;
        if valid.is_some() {
            valid_events.push(eid.clone());
        }
    }

    for row in &body.rows {
        let hname = row.household_name.trim().to_string();
        let gname = row.guest_name.trim().to_string();
        if hname.is_empty() || gname.is_empty() {
            continue;
        }
        let key = hname.to_lowercase();
        let hid = if let Some(existing) = household_ids.get(&key) {
            if existing_household_set.contains(existing) && merged_in_batch.insert(existing.clone())
            {
                households_merged += 1;
            }
            existing.clone()
        } else {
            let new_id = Uuid::new_v4().to_string();
            let side = row.side.as_deref().unwrap_or("mutual");
            let side = match side {
                "bride" | "groom" | "mutual" => side,
                _ => "mutual",
            };
            let vip_tier = row.vip_tier.as_deref().unwrap_or("standard");
            let vip_tier = match vip_tier {
                "vip" | "family" | "standard" => vip_tier,
                _ => "standard",
            };
            let token = generate_rsvp_token();
            let row_phone = clean_optional_phone(row.phone.as_deref());
            sqlx::query(
                "INSERT INTO households
                 (id, wedding_id, name, side, vip_tier, phone, rsvp_token, needs_accommodation, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)",
            )
            .bind(&new_id)
            .bind(&wedding_id)
            .bind(&hname)
            .bind(side)
            .bind(vip_tier)
            .bind(&row_phone)
            .bind(&token)
            .bind(&now)
            .execute(&mut *tx)
            .await?;

            for eid in &valid_events {
                sqlx::query(
                    "INSERT OR IGNORE INTO event_invites (event_id, household_id) VALUES (?, ?)",
                )
                .bind(eid)
                .bind(&new_id)
                .execute(&mut *tx)
                .await?;
            }

            household_events.insert(new_id.clone(), valid_events.clone());
            household_ids.insert(key, new_id.clone());
            households_created += 1;
            new_id
        };

        if !existing_guests.insert((hid.clone(), gname.to_lowercase())) {
            guests_skipped += 1;
            continue;
        }

        let gid = Uuid::new_v4().to_string();
        let is_child = if row.is_child { 1 } else { 0 };
        let (dietary_pref, fallback_note) =
            normalize_dietary_pref_lenient(row.dietary_pref.as_deref());
        let allergies = normalize_allergies(row.allergies.as_deref());
        let dietary_notes = match (
            clean_optional_text(row.dietary_notes.as_deref()),
            fallback_note,
        ) {
            (Some(note), Some(extra)) => Some(format!("{extra}; {note}")),
            (Some(note), None) => Some(note),
            (None, Some(extra)) => Some(extra),
            (None, None) => None,
        };
        sqlx::query(
            "INSERT INTO guests (id, household_id, full_name, is_child, dietary_pref, allergies, dietary_notes, phone)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(&gid)
        .bind(&hid)
        .bind(&gname)
        .bind(is_child)
        .bind(&dietary_pref)
        .bind(&allergies)
        .bind(&dietary_notes)
        .bind(&row.phone)
        .execute(&mut *tx)
        .await?;

        if let Some(ev_ids) = household_events.get(&hid) {
            for eid in ev_ids {
                sqlx::query(
                    "INSERT OR IGNORE INTO rsvps (event_id, guest_id, status, updated_at)
                     VALUES (?, ?, 'pending', ?)",
                )
                .bind(eid)
                .bind(&gid)
                .bind(&now)
                .execute(&mut *tx)
                .await?;
            }
        }
        guests_created += 1;
    }

    tx.commit().await?;

    Ok(HttpResponse::Created().json(ImportGuestsResponse {
        households_created,
        households_merged,
        guests_created,
        guests_skipped,
    }))
}
