use actix_web::{get, post, web, HttpResponse};
use chrono::Utc;
use sqlx::SqlitePool;
use uuid::Uuid;

use crate::{
    auth::AuthenticatedUser,
    config::AppConfig,
    error::ApiError,
    models::{
        BroadcastWhatsAppRequest, BroadcastWhatsAppResult, WhatsAppMessageRecord, WhatsAppStatus,
    },
    routes::ensure_wedding_owner,
    whatsapp::{normalize_phone, WhatsAppClient},
};

#[get("/whatsapp/status")]
pub async fn get_whatsapp_status(
    _user: AuthenticatedUser,
    config: web::Data<AppConfig>,
) -> HttpResponse {
    HttpResponse::Ok().json(WhatsAppStatus {
        configured: config.whatsapp_configured(),
        template_name: config.whatsapp_invite_template_name.clone(),
        template_lang: config.whatsapp_invite_template_lang.clone(),
        graph_api_version: config.whatsapp_graph_api_version.clone(),
        public_rsvp_base_url: config.public_rsvp_base_url.clone(),
    })
}

#[get("/weddings/{wedding_id}/whatsapp/messages")]
pub async fn list_whatsapp_messages(
    pool: web::Data<SqlitePool>,
    user: AuthenticatedUser,
    path: web::Path<String>,
) -> Result<HttpResponse, ApiError> {
    let wedding_id = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &user.id).await?;

    let rows: Vec<WhatsAppMessageRecord> = sqlx::query_as(
        "SELECT id, wedding_id, household_id, phone_e164, template_name, wa_message_id, status, error_message, sent_at
         FROM whatsapp_messages
         WHERE wedding_id = ?
         ORDER BY sent_at DESC",
    )
    .bind(&wedding_id)
    .fetch_all(pool.get_ref())
    .await?;

    Ok(HttpResponse::Ok().json(rows))
}

async fn send_and_log(
    pool: &SqlitePool,
    client: &WhatsAppClient,
    config: &AppConfig,
    wedding_id: &str,
    wedding_title: &str,
    household_id: &str,
    household_name: &str,
    phone_e164: &str,
    rsvp_token: &str,
) -> Result<WhatsAppMessageRecord, ApiError> {
    let rsvp_url = format!("{}/rsvp/{}", config.public_rsvp_base_url, rsvp_token);
    let body_params = vec![
        household_name.to_string(),
        wedding_title.to_string(),
        rsvp_url,
    ];

    let send_res = client
        .send_template_message(
            phone_e164,
            &config.whatsapp_invite_template_name,
            &config.whatsapp_invite_template_lang,
            &body_params,
        )
        .await;

    let (status, wa_message_id, error_message) = match send_res {
        Ok(id) => ("sent".to_string(), Some(id), None),
        Err(err) => ("failed".to_string(), None, Some(err)),
    };

    let record = WhatsAppMessageRecord {
        id: Uuid::new_v4().to_string(),
        wedding_id: wedding_id.to_string(),
        household_id: household_id.to_string(),
        phone_e164: phone_e164.to_string(),
        template_name: config.whatsapp_invite_template_name.clone(),
        wa_message_id,
        status,
        error_message,
        sent_at: Utc::now().to_rfc3339(),
    };

    sqlx::query(
        "INSERT INTO whatsapp_messages
         (id, wedding_id, household_id, phone_e164, template_name, wa_message_id, status, error_message, sent_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    )
    .bind(&record.id)
    .bind(&record.wedding_id)
    .bind(&record.household_id)
    .bind(&record.phone_e164)
    .bind(&record.template_name)
    .bind(&record.wa_message_id)
    .bind(&record.status)
    .bind(&record.error_message)
    .bind(&record.sent_at)
    .execute(pool)
    .await?;

    Ok(record)
}

#[post("/weddings/{wedding_id}/households/{household_id}/whatsapp/send")]
pub async fn send_household_invite(
    pool: web::Data<SqlitePool>,
    config: web::Data<AppConfig>,
    user: AuthenticatedUser,
    path: web::Path<(String, String)>,
) -> Result<HttpResponse, ApiError> {
    let (wedding_id, household_id) = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &user.id).await?;

    let client = WhatsAppClient::from_config(config.get_ref())?;

    let wedding_title: (String,) = sqlx::query_as("SELECT title FROM weddings WHERE id = ?")
        .bind(&wedding_id)
        .fetch_one(pool.get_ref())
        .await?;

    let hh: Option<(String, Option<String>, String)> = sqlx::query_as(
        "SELECT name, phone, rsvp_token FROM households WHERE id = ? AND wedding_id = ?",
    )
    .bind(&household_id)
    .bind(&wedding_id)
    .fetch_optional(pool.get_ref())
    .await?;

    let (household_name, raw_phone, rsvp_token) =
        hh.ok_or_else(|| ApiError::NotFound("Household not found".to_string()))?;

    let raw_phone = raw_phone.ok_or_else(|| {
        ApiError::BadRequest("Household does not have a phone number".to_string())
    })?;
    let phone_e164 = normalize_phone(&raw_phone)?;

    let record = send_and_log(
        pool.get_ref(),
        &client,
        config.get_ref(),
        &wedding_id,
        &wedding_title.0,
        &household_id,
        &household_name,
        &phone_e164,
        &rsvp_token,
    )
    .await?;

    if record.status == "failed" {
        return Err(ApiError::BadGateway(
            record
                .error_message
                .unwrap_or_else(|| "Failed to send WhatsApp message".to_string()),
        ));
    }

    Ok(HttpResponse::Ok().json(record))
}

#[post("/weddings/{wedding_id}/whatsapp/broadcast")]
pub async fn broadcast_invites(
    pool: web::Data<SqlitePool>,
    config: web::Data<AppConfig>,
    user: AuthenticatedUser,
    path: web::Path<String>,
    body: Option<web::Json<BroadcastWhatsAppRequest>>,
) -> Result<HttpResponse, ApiError> {
    let wedding_id = path.into_inner();
    ensure_wedding_owner(pool.get_ref(), &wedding_id, &user.id).await?;

    let client = WhatsAppClient::from_config(config.get_ref())?;

    let wedding_title: (String,) = sqlx::query_as("SELECT title FROM weddings WHERE id = ?")
        .bind(&wedding_id)
        .fetch_one(pool.get_ref())
        .await?;

    let households: Vec<(String, String, Option<String>, String)> = sqlx::query_as(
        "SELECT id, name, phone, rsvp_token FROM households WHERE wedding_id = ? ORDER BY created_at ASC",
    )
    .bind(&wedding_id)
    .fetch_all(pool.get_ref())
    .await?;

    let filter_ids: Option<std::collections::HashSet<String>> = body
        .and_then(|b| b.into_inner().household_ids)
        .map(|ids| ids.into_iter().collect());

    let mut sent = 0usize;
    let mut failed = 0usize;
    let mut skipped = 0usize;
    let mut results = Vec::new();

    for (household_id, household_name, raw_phone, rsvp_token) in households {
        if let Some(ref ids) = filter_ids {
            if !ids.contains(&household_id) {
                continue;
            }
        }

        let Some(raw_phone) = raw_phone else {
            skipped += 1;
            continue;
        };
        let Ok(phone_e164) = normalize_phone(&raw_phone) else {
            skipped += 1;
            continue;
        };

        let record = send_and_log(
            pool.get_ref(),
            &client,
            config.get_ref(),
            &wedding_id,
            &wedding_title.0,
            &household_id,
            &household_name,
            &phone_e164,
            &rsvp_token,
        )
        .await?;

        if record.status == "sent" {
            sent += 1;
        } else {
            failed += 1;
        }
        results.push(record);
    }

    Ok(HttpResponse::Ok().json(BroadcastWhatsAppResult {
        sent,
        failed,
        skipped,
        results,
    }))
}
