use std::env;

#[derive(Clone, Debug)]
pub struct AppConfig {
    pub database_url: String,
    pub jwt_secret: String,
    pub port: u16,
    pub frontend_origin: String,
    pub whatsapp_access_token: Option<String>,
    pub whatsapp_phone_number_id: Option<String>,
    pub whatsapp_graph_api_version: String,
    pub whatsapp_invite_template_name: String,
    pub whatsapp_invite_template_lang: String,
    pub public_rsvp_base_url: String,
}

fn non_empty_env(name: &str) -> Option<String> {
    env::var(name).ok().and_then(|v| {
        let trimmed = v.trim();
        if trimmed.is_empty() {
            None
        } else {
            Some(trimmed.to_string())
        }
    })
}

impl AppConfig {
    pub fn from_env() -> Self {
        let database_url =
            env::var("DATABASE_URL").unwrap_or_else(|_| "sqlite:baraat.db?mode=rwc".to_string());

        let jwt_secret = match env::var("JWT_SECRET") {
            Ok(secret) if !secret.trim().is_empty() => secret,
            _ => {
                tracing::warn!(
                    "JWT_SECRET not set; using insecure development default. Set JWT_SECRET in production!"
                );
                "baraat-dev-secret-change-in-production".to_string()
            }
        };

        let port = env::var("PORT")
            .ok()
            .and_then(|v| v.parse::<u16>().ok())
            .unwrap_or(8080);

        let frontend_origin =
            env::var("FRONTEND_ORIGIN").unwrap_or_else(|_| "http://localhost:5173".to_string());

        let whatsapp_access_token = non_empty_env("WHATSAPP_ACCESS_TOKEN");
        let whatsapp_phone_number_id = non_empty_env("WHATSAPP_PHONE_NUMBER_ID");
        let whatsapp_graph_api_version =
            non_empty_env("WHATSAPP_GRAPH_API_VERSION").unwrap_or_else(|| "v21.0".to_string());
        let whatsapp_invite_template_name = non_empty_env("WHATSAPP_INVITE_TEMPLATE_NAME")
            .unwrap_or_else(|| "wedding_invite".to_string());
        let whatsapp_invite_template_lang =
            non_empty_env("WHATSAPP_INVITE_TEMPLATE_LANG").unwrap_or_else(|| "en_US".to_string());
        let public_rsvp_base_url = non_empty_env("PUBLIC_RSVP_BASE_URL")
            .unwrap_or_else(|| frontend_origin.clone())
            .trim_end_matches('/')
            .to_string();

        Self {
            database_url,
            jwt_secret,
            port,
            frontend_origin,
            whatsapp_access_token,
            whatsapp_phone_number_id,
            whatsapp_graph_api_version,
            whatsapp_invite_template_name,
            whatsapp_invite_template_lang,
            public_rsvp_base_url,
        }
    }

    pub fn whatsapp_configured(&self) -> bool {
        self.whatsapp_access_token.is_some() && self.whatsapp_phone_number_id.is_some()
    }
}
