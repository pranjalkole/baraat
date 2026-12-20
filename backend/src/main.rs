use actix_cors::Cors;
use actix_web::{middleware::Logger, web, App, HttpServer};
use baraat_backend::{config::AppConfig, configure_api, init_pool};
use tracing_subscriber::EnvFilter;

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    let _ = dotenvy::dotenv();
    tracing_subscriber::fmt()
        .with_env_filter(EnvFilter::from_default_env().add_directive("info".parse().unwrap()))
        .init();

    let config = AppConfig::from_env();
    let pool = init_pool(&config.database_url)
        .await
        .expect("Failed to initialize SQLite database");

    let port = config.port;
    let allowed_origin = config.frontend_origin.clone();
    tracing::info!("Starting Baraat API server on http://0.0.0.0:{port}");

    HttpServer::new(move || {
        let cors = Cors::default()
            .allowed_origin(&allowed_origin)
            .allowed_origin("http://127.0.0.1:5173")
            .allow_any_method()
            .allow_any_header()
            .max_age(3600);

        App::new()
            .wrap(Logger::default())
            .wrap(cors)
            .app_data(web::Data::new(pool.clone()))
            .app_data(web::Data::new(config.clone()))
            .configure(configure_api)
    })
    .bind(("0.0.0.0", port))?
    .run()
    .await
}
