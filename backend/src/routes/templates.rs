use actix_web::{get, HttpResponse};

use crate::templates::all_templates;

#[get("/templates")]
pub async fn list_templates() -> HttpResponse {
    HttpResponse::Ok().json(all_templates())
}
