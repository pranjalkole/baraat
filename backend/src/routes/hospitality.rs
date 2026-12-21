use std::collections::HashMap;

use actix_web::{delete, get, patch, post, put, web, HttpResponse};
use chrono::Utc;
use sqlx::SqlitePool;
use uuid::Uuid;

use crate::{
    auth::AuthenticatedUser,
    error::ApiError,
    models::{
        CreateRoomRequest, Household, Room, RoomDetail, SetRoomAssignmentsRequest,
        UpdateHouseholdCheckInRequest,
    },
    routes::ensure_wedding_owner,
};

#[get("/weddings/{wedding_id}/rooms")]
pub async fn list_rooms(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<String>,
) -> Result<HttpResponse, ApiError> {
    let wedding_id = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &auth.id).await?;

    let rooms: Vec<Room> = sqlx::query_as(
        "SELECT id, wedding_id, hotel_name, room_number, room_type, capacity, check_in, check_out, notes
         FROM rooms WHERE wedding_id = ? ORDER BY hotel_name ASC, room_number ASC",
    )
    .bind(&wedding_id)
    .fetch_all(pool.get_ref())
    .await?;

    let assignments: Vec<(String, String, i64)> = sqlx::query_as(
        "SELECT ra.room_id, ra.household_id,
                (SELECT COUNT(*) FROM guests g WHERE g.household_id = ra.household_id)
         FROM room_assignments ra
         JOIN rooms r ON r.id = ra.room_id
         WHERE r.wedding_id = ?",
    )
    .bind(&wedding_id)
    .fetch_all(pool.get_ref())
    .await?;

    let mut map: HashMap<String, (Vec<String>, i64)> = HashMap::new();
    for (rid, hid, count) in assignments {
        let entry = map.entry(rid).or_insert_with(|| (Vec::new(), 0));
        entry.0.push(hid);
        entry.1 += count;
    }

    let details: Vec<RoomDetail> = rooms
        .into_iter()
        .map(|r| {
            let (assigned_household_ids, assigned_guest_count) =
                map.remove(&r.id).unwrap_or_else(|| (Vec::new(), 0));
            RoomDetail {
                room: r,
                assigned_household_ids,
                assigned_guest_count,
            }
        })
        .collect();

    Ok(HttpResponse::Ok().json(details))
}

#[post("/weddings/{wedding_id}/rooms")]
pub async fn create_room(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<String>,
    body: web::Json<CreateRoomRequest>,
) -> Result<HttpResponse, ApiError> {
    let wedding_id = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &auth.id).await?;

    let hotel_name = body.hotel_name.trim().to_string();
    let room_number = body.room_number.trim().to_string();
    if hotel_name.is_empty() || room_number.is_empty() {
        return Err(ApiError::BadRequest(
            "Hotel name and room number are required".to_string(),
        ));
    }

    let id = Uuid::new_v4().to_string();
    let room_type = body.room_type.as_deref().unwrap_or("double").to_string();
    let capacity = body.capacity.unwrap_or(2).max(1);

    sqlx::query(
        "INSERT INTO rooms (id, wedding_id, hotel_name, room_number, room_type, capacity, check_in, check_out, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(&wedding_id)
    .bind(&hotel_name)
    .bind(&room_number)
    .bind(&room_type)
    .bind(capacity)
    .bind(&body.check_in)
    .bind(&body.check_out)
    .bind(&body.notes)
    .execute(pool.get_ref())
    .await?;

    Ok(HttpResponse::Created().json(RoomDetail {
        room: Room {
            id,
            wedding_id,
            hotel_name,
            room_number,
            room_type,
            capacity,
            check_in: body.check_in.clone(),
            check_out: body.check_out.clone(),
            notes: body.notes.clone(),
        },
        assigned_household_ids: vec![],
        assigned_guest_count: 0,
    }))
}

#[put("/weddings/{wedding_id}/rooms/{room_id}/assignments")]
pub async fn set_room_assignments(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<(String, String)>,
    body: web::Json<SetRoomAssignmentsRequest>,
) -> Result<HttpResponse, ApiError> {
    let (wedding_id, room_id) = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &auth.id).await?;

    let exists: Option<(String,)> =
        sqlx::query_as("SELECT id FROM rooms WHERE id = ? AND wedding_id = ?")
            .bind(&room_id)
            .bind(&wedding_id)
            .fetch_optional(pool.get_ref())
            .await?;
    if exists.is_none() {
        return Err(ApiError::NotFound("Room not found".to_string()));
    }

    let mut tx = pool.begin().await?;
    sqlx::query("DELETE FROM room_assignments WHERE room_id = ?")
        .bind(&room_id)
        .execute(&mut *tx)
        .await?;

    let mut assigned = Vec::new();
    for hid in &body.household_ids {
        let valid: Option<(String,)> =
            sqlx::query_as("SELECT id FROM households WHERE id = ? AND wedding_id = ?")
                .bind(hid)
                .bind(&wedding_id)
                .fetch_optional(&mut *tx)
                .await?;
        if valid.is_none() {
            continue;
        }
        sqlx::query("INSERT OR IGNORE INTO room_assignments (room_id, household_id) VALUES (?, ?)")
            .bind(&room_id)
            .bind(hid)
            .execute(&mut *tx)
            .await?;
        assigned.push(hid.clone());
    }
    tx.commit().await?;

    Ok(HttpResponse::Ok().json(serde_json::json!({ "assigned_household_ids": assigned })))
}

#[delete("/weddings/{wedding_id}/rooms/{room_id}")]
pub async fn delete_room(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<(String, String)>,
) -> Result<HttpResponse, ApiError> {
    let (wedding_id, room_id) = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &auth.id).await?;

    sqlx::query("DELETE FROM rooms WHERE id = ? AND wedding_id = ?")
        .bind(&room_id)
        .bind(&wedding_id)
        .execute(pool.get_ref())
        .await?;

    Ok(HttpResponse::NoContent().finish())
}

#[patch("/weddings/{wedding_id}/households/{household_id}/check-in")]
pub async fn check_in_household(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<(String, String)>,
    body: web::Json<UpdateHouseholdCheckInRequest>,
) -> Result<HttpResponse, ApiError> {
    let (wedding_id, household_id) = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &auth.id).await?;

    let current: Option<Household> = sqlx::query_as(
        "SELECT id, wedding_id, name, side, vip_tier, phone, rsvp_token,
                needs_accommodation, arrival_at, arrival_mode, arrival_notes,
                departure_at, notes, checked_in_at, check_in_notes, created_at
         FROM households WHERE id = ? AND wedding_id = ?",
    )
    .bind(&household_id)
    .bind(&wedding_id)
    .fetch_optional(pool.get_ref())
    .await?;

    let current =
        current.ok_or_else(|| ApiError::NotFound("Household not found".to_string()))?;

    let checked_in_at = if body.checked_in {
        Some(
            current
                .checked_in_at
                .unwrap_or_else(|| Utc::now().to_rfc3339()),
        )
    } else {
        None
    };

    let check_in_notes = match body.check_in_notes.as_deref() {
        Some(raw) => {
            let trimmed = raw.trim();
            if trimmed.is_empty() {
                None
            } else {
                Some(trimmed.to_string())
            }
        }
        None => current.check_in_notes,
    };

    sqlx::query(
        "UPDATE households SET checked_in_at = ?, check_in_notes = ?
         WHERE id = ? AND wedding_id = ?",
    )
    .bind(&checked_in_at)
    .bind(&check_in_notes)
    .bind(&household_id)
    .bind(&wedding_id)
    .execute(pool.get_ref())
    .await?;

    let updated: Household = sqlx::query_as(
        "SELECT id, wedding_id, name, side, vip_tier, phone, rsvp_token,
                needs_accommodation, arrival_at, arrival_mode, arrival_notes,
                departure_at, notes, checked_in_at, check_in_notes, created_at
         FROM households WHERE id = ? AND wedding_id = ?",
    )
    .bind(&household_id)
    .bind(&wedding_id)
    .fetch_one(pool.get_ref())
    .await?;

    Ok(HttpResponse::Ok().json(updated))
}
