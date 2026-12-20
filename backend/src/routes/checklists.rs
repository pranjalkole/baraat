use actix_web::{delete, get, post, put, web, HttpResponse};
use chrono::Utc;
use sqlx::SqlitePool;
use std::collections::{HashMap, HashSet};
use uuid::Uuid;

use crate::{
    auth::AuthenticatedUser,
    error::ApiError,
    models::{
        ApplyTemplateRequest, ChecklistItem, CreateChecklistItemRequest, UpdateChecklistItemRequest,
    },
    routes::ensure_wedding_owner,
    templates::find_template,
};

const VALID_CATEGORIES: &[&str] = &[
    "ritual",
    "samagri",
    "attire",
    "gifting",
    "logistics",
    "vendor",
    "other",
];

const VALID_SIDES: &[&str] = &["bride", "groom", "shared"];

fn validate_category(cat: &str) -> Result<String, ApiError> {
    let norm = cat.trim().to_lowercase();
    if VALID_CATEGORIES.contains(&norm.as_str()) {
        Ok(norm)
    } else {
        Err(ApiError::BadRequest(format!(
            "Invalid checklist category: {cat}"
        )))
    }
}

fn validate_side(side: &str) -> Result<String, ApiError> {
    let norm = side.trim().to_lowercase();
    if VALID_SIDES.contains(&norm.as_str()) {
        Ok(norm)
    } else {
        Err(ApiError::BadRequest(format!(
            "Invalid checklist side: {side}"
        )))
    }
}

async fn ensure_event_in_wedding(
    pool: &SqlitePool,
    wedding_id: &str,
    event_id: &str,
) -> Result<(), ApiError> {
    let exists: Option<(String,)> =
        sqlx::query_as("SELECT id FROM wedding_events WHERE id = ? AND wedding_id = ?")
            .bind(event_id)
            .bind(wedding_id)
            .fetch_optional(pool)
            .await?;
    if exists.is_none() {
        return Err(ApiError::BadRequest(
            "Selected event does not belong to this wedding".to_string(),
        ));
    }
    Ok(())
}

#[get("/weddings/{wedding_id}/checklists")]
pub async fn list_checklists(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<String>,
) -> Result<HttpResponse, ApiError> {
    let wedding_id = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &auth.id).await?;

    let items: Vec<ChecklistItem> = sqlx::query_as(
        "SELECT id, wedding_id, event_id, title, category, side, assigned_to, notes,
                is_completed, source_template, sort_order, created_at
         FROM checklist_items
         WHERE wedding_id = ?
         ORDER BY sort_order ASC, created_at ASC",
    )
    .bind(&wedding_id)
    .fetch_all(pool.get_ref())
    .await?;

    Ok(HttpResponse::Ok().json(items))
}

#[post("/weddings/{wedding_id}/checklists")]
pub async fn create_checklist_item(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<String>,
    body: web::Json<CreateChecklistItemRequest>,
) -> Result<HttpResponse, ApiError> {
    let wedding_id = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &auth.id).await?;

    let title = body.title.trim().to_string();
    if title.is_empty() {
        return Err(ApiError::BadRequest(
            "Checklist item title is required".to_string(),
        ));
    }

    let category = validate_category(body.category.as_deref().unwrap_or("ritual"))?;
    let side = validate_side(body.side.as_deref().unwrap_or("shared"))?;

    let event_id = body
        .event_id
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToString::to_string);
    if let Some(eid) = event_id.as_deref() {
        ensure_event_in_wedding(pool.get_ref(), &wedding_id, eid).await?;
    }

    let assigned_to = body
        .assigned_to
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToString::to_string);
    let notes = body
        .notes
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToString::to_string);

    let sort_order = match body.sort_order {
        Some(v) => v,
        None => {
            let (max_order,): (i64,) = sqlx::query_as(
                "SELECT COALESCE(MAX(sort_order), 0) FROM checklist_items WHERE wedding_id = ?",
            )
            .bind(&wedding_id)
            .fetch_one(pool.get_ref())
            .await?;
            max_order + 10
        }
    };

    let id = Uuid::new_v4().to_string();
    let is_completed = i64::from(body.is_completed);
    let created_at = Utc::now().to_rfc3339();

    sqlx::query(
        "INSERT INTO checklist_items
         (id, wedding_id, event_id, title, category, side, assigned_to, notes,
          is_completed, source_template, sort_order, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)",
    )
    .bind(&id)
    .bind(&wedding_id)
    .bind(&event_id)
    .bind(&title)
    .bind(&category)
    .bind(&side)
    .bind(&assigned_to)
    .bind(&notes)
    .bind(is_completed)
    .bind(sort_order)
    .bind(&created_at)
    .execute(pool.get_ref())
    .await?;

    Ok(HttpResponse::Created().json(ChecklistItem {
        id,
        wedding_id,
        event_id,
        title,
        category,
        side,
        assigned_to,
        notes,
        is_completed,
        source_template: None,
        sort_order,
        created_at,
    }))
}

#[put("/weddings/{wedding_id}/checklists/{item_id}")]
pub async fn update_checklist_item(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<(String, String)>,
    body: web::Json<UpdateChecklistItemRequest>,
) -> Result<HttpResponse, ApiError> {
    let (wedding_id, item_id) = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &auth.id).await?;

    let current: ChecklistItem = sqlx::query_as(
        "SELECT id, wedding_id, event_id, title, category, side, assigned_to, notes,
                is_completed, source_template, sort_order, created_at
         FROM checklist_items WHERE id = ? AND wedding_id = ?",
    )
    .bind(&item_id)
    .bind(&wedding_id)
    .fetch_one(pool.get_ref())
    .await?;

    let title = match body.title.as_deref() {
        Some(raw) => {
            let trimmed = raw.trim().to_string();
            if trimmed.is_empty() {
                return Err(ApiError::BadRequest(
                    "Checklist item title cannot be empty".to_string(),
                ));
            }
            trimmed
        }
        None => current.title,
    };

    let category = match body.category.as_deref() {
        Some(raw) => validate_category(raw)?,
        None => current.category,
    };
    let side = match body.side.as_deref() {
        Some(raw) => validate_side(raw)?,
        None => current.side,
    };

    let event_id = match body.event_id.as_deref() {
        Some(raw) => {
            let trimmed = raw.trim();
            if trimmed.is_empty() {
                None
            } else {
                ensure_event_in_wedding(pool.get_ref(), &wedding_id, trimmed).await?;
                Some(trimmed.to_string())
            }
        }
        None => current.event_id,
    };

    let assigned_to = match body.assigned_to.as_deref() {
        Some(raw) => {
            let trimmed = raw.trim();
            if trimmed.is_empty() {
                None
            } else {
                Some(trimmed.to_string())
            }
        }
        None => current.assigned_to,
    };

    let notes = match body.notes.as_deref() {
        Some(raw) => {
            let trimmed = raw.trim();
            if trimmed.is_empty() {
                None
            } else {
                Some(trimmed.to_string())
            }
        }
        None => current.notes,
    };

    let is_completed = body
        .is_completed
        .map(i64::from)
        .unwrap_or(current.is_completed);
    let sort_order = body.sort_order.unwrap_or(current.sort_order);

    let updated = ChecklistItem {
        id: current.id,
        wedding_id: current.wedding_id,
        event_id,
        title,
        category,
        side,
        assigned_to,
        notes,
        is_completed,
        source_template: current.source_template,
        sort_order,
        created_at: current.created_at,
    };

    sqlx::query(
        "UPDATE checklist_items
         SET event_id = ?, title = ?, category = ?, side = ?, assigned_to = ?,
             notes = ?, is_completed = ?, sort_order = ?
         WHERE id = ? AND wedding_id = ?",
    )
    .bind(&updated.event_id)
    .bind(&updated.title)
    .bind(&updated.category)
    .bind(&updated.side)
    .bind(&updated.assigned_to)
    .bind(&updated.notes)
    .bind(updated.is_completed)
    .bind(updated.sort_order)
    .bind(&updated.id)
    .bind(&updated.wedding_id)
    .execute(pool.get_ref())
    .await?;

    Ok(HttpResponse::Ok().json(updated))
}

#[delete("/weddings/{wedding_id}/checklists/{item_id}")]
pub async fn delete_checklist_item(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
    path: web::Path<(String, String)>,
) -> Result<HttpResponse, ApiError> {
    let (wedding_id, item_id) = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &auth.id).await?;

    sqlx::query("DELETE FROM checklist_items WHERE id = ? AND wedding_id = ?")
        .bind(&item_id)
        .bind(&wedding_id)
        .execute(pool.get_ref())
        .await?;

    Ok(HttpResponse::NoContent().finish())
}

/// Appends ritual checklist items from a cultural template (skips duplicate titles) — supports fusion weddings!
#[post("/weddings/{wedding_id}/checklists/apply-template")]
pub async fn apply_checklist_template(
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

    let existing_titles: Vec<(String,)> =
        sqlx::query_as("SELECT LOWER(title) FROM checklist_items WHERE wedding_id = ?")
            .bind(&wedding_id)
            .fetch_all(pool.get_ref())
            .await?;
    let existing_set: HashSet<String> = existing_titles.into_iter().map(|(t,)| t).collect();

    let events: Vec<(String, String)> =
        sqlx::query_as("SELECT id, LOWER(name) FROM wedding_events WHERE wedding_id = ?")
            .bind(&wedding_id)
            .fetch_all(pool.get_ref())
            .await?;
    let event_by_name: HashMap<String, String> =
        events.into_iter().map(|(id, name)| (name, id)).collect();

    let (mut next_order,): (i64,) = sqlx::query_as(
        "SELECT COALESCE(MAX(sort_order), 0) + 10 FROM checklist_items WHERE wedding_id = ?",
    )
    .bind(&wedding_id)
    .fetch_one(pool.get_ref())
    .await?;

    let mut created = Vec::new();
    let mut tx = pool.begin().await?;
    for item in &template.checklist {
        if existing_set.contains(&item.title.to_lowercase()) {
            continue;
        }
        let id = Uuid::new_v4().to_string();
        let created_at = Utc::now().to_rfc3339();
        let event_id = item
            .event_name
            .as_deref()
            .and_then(|n| event_by_name.get(&n.to_lowercase()))
            .cloned();

        sqlx::query(
            "INSERT INTO checklist_items
             (id, wedding_id, event_id, title, category, side, assigned_to, notes,
              is_completed, source_template, sort_order, created_at)
             VALUES (?, ?, ?, ?, ?, ?, NULL, ?, 0, ?, ?, ?)",
        )
        .bind(&id)
        .bind(&wedding_id)
        .bind(&event_id)
        .bind(&item.title)
        .bind(&item.category)
        .bind(&item.side)
        .bind(&item.notes)
        .bind(&template.id)
        .bind(next_order)
        .bind(&created_at)
        .execute(&mut *tx)
        .await?;

        created.push(ChecklistItem {
            id,
            wedding_id: wedding_id.clone(),
            event_id,
            title: item.title.clone(),
            category: item.category.clone(),
            side: item.side.clone(),
            assigned_to: None,
            notes: item.notes.clone(),
            is_completed: 0,
            source_template: Some(template.id.clone()),
            sort_order: next_order,
            created_at,
        });
        next_order += 10;
    }
    tx.commit().await?;

    Ok(HttpResponse::Created().json(created))
}
