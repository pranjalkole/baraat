pub mod auth;
pub mod checklists;
pub mod events;
pub mod hospitality;
pub mod households;
pub mod public_rsvp;
pub mod templates;
pub mod weddings;
pub mod whatsapp;

use sqlx::SqlitePool;

use crate::error::ApiError;

pub async fn ensure_wedding_owner(
    pool: &SqlitePool,
    wedding_id: &str,
    owner_id: &str,
) -> Result<(), ApiError> {
    let exists: Option<(String,)> =
        sqlx::query_as("SELECT id FROM weddings WHERE id = ? AND owner_id = ?")
            .bind(wedding_id)
            .bind(owner_id)
            .fetch_optional(pool)
            .await?;

    if exists.is_none() {
        return Err(ApiError::NotFound("Wedding not found".to_string()));
    }
    Ok(())
}
