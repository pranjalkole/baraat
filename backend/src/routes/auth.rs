use actix_web::{get, post, web, HttpResponse};
use chrono::Utc;
use sqlx::SqlitePool;
use uuid::Uuid;

use crate::{
    auth::{create_jwt, hash_password, verify_password, AuthenticatedUser},
    config::AppConfig,
    error::ApiError,
    models::{AuthResponse, LoginRequest, PublicUser, RegisterRequest, User},
};

#[post("/auth/register")]
pub async fn register(
    pool: web::Data<SqlitePool>,
    config: web::Data<AppConfig>,
    body: web::Json<RegisterRequest>,
) -> Result<HttpResponse, ApiError> {
    let email = body.email.trim().to_lowercase();
    let name = body.name.trim().to_string();
    if email.is_empty() || !email.contains('@') {
        return Err(ApiError::BadRequest("Valid email is required".to_string()));
    }
    if name.is_empty() {
        return Err(ApiError::BadRequest("Name is required".to_string()));
    }
    if body.password.len() < 6 {
        return Err(ApiError::BadRequest(
            "Password must be at least 6 characters".to_string(),
        ));
    }

    let id = Uuid::new_v4().to_string();
    let password_hash = hash_password(&body.password)?;
    let created_at = Utc::now().to_rfc3339();

    sqlx::query(
        "INSERT INTO users (id, email, password_hash, name, created_at) VALUES (?, ?, ?, ?, ?)",
    )
    .bind(&id)
    .bind(&email)
    .bind(&password_hash)
    .bind(&name)
    .bind(&created_at)
    .execute(pool.get_ref())
    .await?;

    let token = create_jwt(&id, &email, &name, &config.jwt_secret)?;
    Ok(HttpResponse::Created().json(AuthResponse {
        token,
        user: PublicUser {
            id,
            email,
            name,
            created_at,
        },
    }))
}

#[post("/auth/login")]
pub async fn login(
    pool: web::Data<SqlitePool>,
    config: web::Data<AppConfig>,
    body: web::Json<LoginRequest>,
) -> Result<HttpResponse, ApiError> {
    let email = body.email.trim().to_lowercase();
    let user: Option<User> =
        sqlx::query_as("SELECT id, email, password_hash, name, created_at FROM users WHERE email = ?")
            .bind(&email)
            .fetch_optional(pool.get_ref())
            .await?;

    let Some(user) = user else {
        return Err(ApiError::Unauthorized(
            "Invalid email or password".to_string(),
        ));
    };

    if !verify_password(&body.password, &user.password_hash)? {
        return Err(ApiError::Unauthorized(
            "Invalid email or password".to_string(),
        ));
    }

    let token = create_jwt(&user.id, &user.email, &user.name, &config.jwt_secret)?;
    Ok(HttpResponse::Ok().json(AuthResponse {
        token,
        user: user.into(),
    }))
}

#[get("/auth/me")]
pub async fn me(
    pool: web::Data<SqlitePool>,
    auth: AuthenticatedUser,
) -> Result<HttpResponse, ApiError> {
    let user: User =
        sqlx::query_as("SELECT id, email, password_hash, name, created_at FROM users WHERE id = ?")
            .bind(&auth.id)
            .fetch_one(pool.get_ref())
            .await?;

    Ok(HttpResponse::Ok().json(PublicUser::from(user)))
}
