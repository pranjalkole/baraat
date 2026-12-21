pub mod auth;
pub mod config;
pub mod dietary;
pub mod error;
pub mod models;
pub mod routes;
pub mod templates;
pub mod whatsapp;

use actix_web::{get, web, HttpResponse};
use sqlx::{sqlite::SqlitePoolOptions, SqlitePool};

#[get("/health")]
async fn health() -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({ "status": "ok" }))
}

pub async fn init_pool(database_url: &str) -> Result<SqlitePool, sqlx::Error> {
    let pool = SqlitePoolOptions::new()
        .max_connections(5)
        .connect(database_url)
        .await?;

    sqlx::query("PRAGMA foreign_keys = ON;")
        .execute(&pool)
        .await?;

    sqlx::migrate!("./migrations").run(&pool).await?;
    Ok(pool)
}

pub fn configure_api(cfg: &mut web::ServiceConfig) {
    cfg.service(
        web::scope("/api")
            .service(health)
            .service(routes::templates::list_templates)
            .service(routes::auth::register)
            .service(routes::auth::login)
            .service(routes::auth::me)
            .service(routes::weddings::list_weddings)
            .service(routes::weddings::create_wedding)
            .service(routes::weddings::get_wedding)
            .service(routes::weddings::update_wedding)
            .service(routes::weddings::delete_wedding)
            .service(routes::weddings::get_summary)
            .service(routes::weddings::get_catering_report)
            .service(routes::events::list_events)
            .service(routes::events::create_event)
            .service(routes::events::update_event)
            .service(routes::events::delete_event)
            .service(routes::events::apply_template)
            .service(routes::checklists::list_checklists)
            .service(routes::checklists::create_checklist_item)
            .service(routes::checklists::update_checklist_item)
            .service(routes::checklists::delete_checklist_item)
            .service(routes::checklists::apply_checklist_template)
            .service(routes::households::list_households)
            .service(routes::households::create_household)
            .service(routes::households::update_household)
            .service(routes::households::save_household)
            .service(routes::households::delete_household)
            .service(routes::households::set_household_invites)
            .service(routes::households::batch_set_household_invites)
            .service(routes::households::add_guest)
            .service(routes::households::delete_guest)
            .service(routes::households::update_guest_dietary)
            .service(routes::households::import_guests)
            .service(routes::hospitality::list_rooms)
            .service(routes::hospitality::create_room)
            .service(routes::hospitality::set_room_assignments)
            .service(routes::hospitality::delete_room)
            .service(routes::hospitality::check_in_household)
            .service(routes::public_rsvp::get_public_rsvp)
            .service(routes::public_rsvp::submit_public_rsvp)
            .service(routes::whatsapp::get_whatsapp_status)
            .service(routes::whatsapp::list_whatsapp_messages)
            .service(routes::whatsapp::send_household_invite)
            .service(routes::whatsapp::broadcast_invites),
    );
}
