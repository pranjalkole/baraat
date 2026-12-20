use actix_web::{delete, get, post, put, web, HttpResponse};
use sqlx::SqlitePool;
use uuid::Uuid;

use crate::{
    auth::AuthenticatedUser,
    error::ApiError,
    models::{ApplyTemplateRequest, CreateEventRequest, UpdateEventRequest, WeddingEvent},
    routes::ensure_wedding_owner,
    templates::find_template,
};

#[get("/weddings/{wedding_id}/events")]
pub async fn list_events(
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

    Ok(HttpResponse::Ok().json(events))
}

#[post("/weddings/{wedding_id}/events")]
pub async fn create_event(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<String>,
    body: web::Json<CreateEventRequest>,
) -> Result<HttpResponse, ApiError> {
    let wedding_id = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &auth.id).await?;

    let name = body.name.trim().to_string();
    if name.is_empty() {
        return Err(ApiError::BadRequest("Event name is required".to_string()));
    }

    let category = body.category.as_deref().unwrap_or("ceremony").to_string();
    let metadata_json = body
        .metadata_json
        .clone()
        .unwrap_or_else(|| "{}".to_string());
    let id = Uuid::new_v4().to_string();

    let sort_order = match body.sort_order {
        Some(v) => v,
        None => {
            let (max_order,): (i64,) = sqlx::query_as(
                "SELECT COALESCE(MAX(sort_order), 0) FROM wedding_events WHERE wedding_id = ?",
            )
            .bind(&wedding_id)
            .fetch_one(pool.get_ref())
            .await?;
            max_order + 10
        }
    };

    sqlx::query(
        "INSERT INTO wedding_events
         (id, wedding_id, name, category, description, starts_at, ends_at, venue_name, venue_address, venue_map_url, dress_code, metadata_json, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(&wedding_id)
    .bind(&name)
    .bind(&category)
    .bind(&body.description)
    .bind(&body.starts_at)
    .bind(&body.ends_at)
    .bind(&body.venue_name)
    .bind(&body.venue_address)
    .bind(&body.venue_map_url)
    .bind(&body.dress_code)
    .bind(&metadata_json)
    .bind(sort_order)
    .execute(pool.get_ref())
    .await?;

    Ok(HttpResponse::Created().json(WeddingEvent {
        id,
        wedding_id,
        name,
        category,
        description: body.description.clone(),
        starts_at: body.starts_at.clone(),
        ends_at: body.ends_at.clone(),
        venue_name: body.venue_name.clone(),
        venue_address: body.venue_address.clone(),
        venue_map_url: body.venue_map_url.clone(),
        dress_code: body.dress_code.clone(),
        metadata_json,
        sort_order,
    }))
}

#[put("/weddings/{wedding_id}/events/{event_id}")]
pub async fn update_event(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<(String, String)>,
    body: web::Json<UpdateEventRequest>,
) -> Result<HttpResponse, ApiError> {
    let (wedding_id, event_id) = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &auth.id).await?;

    let current: WeddingEvent = sqlx::query_as(
        "SELECT id, wedding_id, name, category, description, starts_at, ends_at,
                venue_name, venue_address, venue_map_url, dress_code, metadata_json, sort_order
         FROM wedding_events WHERE id = ? AND wedding_id = ?",
    )
    .bind(&event_id)
    .bind(&wedding_id)
    .fetch_one(pool.get_ref())
    .await?;

    let updated = WeddingEvent {
        id: current.id,
        wedding_id: current.wedding_id,
        name: body.name.clone().unwrap_or(current.name),
        category: body.category.clone().unwrap_or(current.category),
        description: body.description.clone().or(current.description),
        starts_at: body.starts_at.clone().or(current.starts_at),
        ends_at: body.ends_at.clone().or(current.ends_at),
        venue_name: body.venue_name.clone().or(current.venue_name),
        venue_address: body.venue_address.clone().or(current.venue_address),
        venue_map_url: body.venue_map_url.clone().or(current.venue_map_url),
        dress_code: body.dress_code.clone().or(current.dress_code),
        metadata_json: body.metadata_json.clone().unwrap_or(current.metadata_json),
        sort_order: body.sort_order.unwrap_or(current.sort_order),
    };

    sqlx::query(
        "UPDATE wedding_events
         SET name = ?, category = ?, description = ?, starts_at = ?, ends_at = ?,
             venue_name = ?, venue_address = ?, venue_map_url = ?, dress_code = ?,
             metadata_json = ?, sort_order = ?
         WHERE id = ? AND wedding_id = ?",
    )
    .bind(&updated.name)
    .bind(&updated.category)
    .bind(&updated.description)
    .bind(&updated.starts_at)
    .bind(&updated.ends_at)
    .bind(&updated.venue_name)
    .bind(&updated.venue_address)
    .bind(&updated.venue_map_url)
    .bind(&updated.dress_code)
    .bind(&updated.metadata_json)
    .bind(updated.sort_order)
    .bind(&updated.id)
    .bind(&updated.wedding_id)
    .execute(pool.get_ref())
    .await?;

    Ok(HttpResponse::Ok().json(updated))
}

#[delete("/weddings/{wedding_id}/events/{event_id}")]
pub async fn delete_event(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<(String, String)>,
) -> Result<HttpResponse, ApiError> {
    let (wedding_id, event_id) = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &auth.id).await?;

    sqlx::query("DELETE FROM wedding_events WHERE id = ? AND wedding_id = ?")
        .bind(&event_id)
        .bind(&wedding_id)
        .execute(pool.get_ref())
        .await?;

    Ok(HttpResponse::NoContent().finish())
}

/// Appends events from a cultural template (skips duplicate names) — supports fusion weddings!
#[post("/weddings/{wedding_id}/events/apply-template")]
pub async fn apply_template(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<String>,
    body: web::Json<ApplyTemplateRequest>,
) -> Result<HttpResponse, ApiError> {
    let wedding_id = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &auth.id).await?;

    let template = find_template(&body.template_id).ok_or_else(|| {
        ApiError::BadRequest(format!("Unknown culture template: {}", body.template_id))
    })?;

    let existing_names: Vec<(String,)> =
        sqlx::query_as("SELECT LOWER(name) FROM wedding_events WHERE wedding_id = ?")
            .bind(&wedding_id)
            .fetch_all(pool.get_ref())
            .await?;
    let existing_set: std::collections::HashSet<String> =
        existing_names.into_iter().map(|(n,)| n).collect();

    let (mut next_order,): (i64,) = sqlx::query_as(
        "SELECT COALESCE(MAX(sort_order), 0) + 10 FROM wedding_events WHERE wedding_id = ?",
    )
    .bind(&wedding_id)
    .fetch_one(pool.get_ref())
    .await?;

    let mut created = Vec::new();
    let mut tx = pool.begin().await?;
    for ev in &template.events {
        if existing_set.contains(&ev.name.to_lowercase()) {
            continue;
        }
        let id = Uuid::new_v4().to_string();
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
        .bind(&id)
        .bind(&wedding_id)
        .bind(&ev.name)
        .bind(&ev.category)
        .bind(&ev.description)
        .bind(&ev.typical_dress_code)
        .bind(&metadata_json)
        .bind(next_order)
        .execute(&mut *tx)
        .await?;

        created.push(WeddingEvent {
            id,
            wedding_id: wedding_id.clone(),
            name: ev.name.clone(),
            category: ev.category.clone(),
            description: Some(ev.description.clone()),
            starts_at: None,
            ends_at: None,
            venue_name: None,
            venue_address: None,
            venue_map_url: None,
            dress_code: Some(ev.typical_dress_code.clone()),
            metadata_json,
            sort_order: next_order,
        });
        next_order += 10;
    }
    tx.commit().await?;

    Ok(HttpResponse::Created().json(created))
}
