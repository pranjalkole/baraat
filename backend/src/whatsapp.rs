use serde_json::{json, Value};

use crate::{config::AppConfig, error::ApiError};

/// Strips all non-digit characters and validates length for Meta Cloud API (`to` field).
pub fn normalize_phone(raw: &str) -> Result<String, ApiError> {
    let digits: String = raw.chars().filter(|c| c.is_ascii_digit()).collect();
    if digits.len() < 8 || digits.len() > 15 {
        return Err(ApiError::BadRequest(format!(
            "Invalid phone number '{raw}': must include country code and contain 8–15 digits"
        )));
    }
    Ok(digits)
}

/// Builds the JSON payload expected by Meta's WhatsApp Cloud API `/messages` endpoint.
/// Omits `components` for `hello_world`, which takes no template parameters.
pub fn build_template_payload(
    to_e164: &str,
    template_name: &str,
    template_lang: &str,
    body_params: &[String],
) -> Value {
    let mut template = json!({
        "name": template_name,
        "language": { "code": template_lang }
    });

    if template_name != "hello_world" && !body_params.is_empty() {
        let parameters: Vec<Value> = body_params
            .iter()
            .map(|text| json!({ "type": "text", "text": text }))
            .collect();
        template["components"] = json!([
            {
                "type": "body",
                "parameters": parameters
            }
        ]);
    }

    json!({
        "messaging_product": "whatsapp",
        "to": to_e164,
        "type": "template",
        "template": template
    })
}

pub struct WhatsAppClient {
    http: reqwest::Client,
    access_token: String,
    phone_number_id: String,
    graph_api_version: String,
}

impl WhatsAppClient {
    pub fn from_config(config: &AppConfig) -> Result<Self, ApiError> {
        let access_token = config.whatsapp_access_token.clone().ok_or_else(|| {
            ApiError::ServiceUnavailable(
                "WhatsApp Cloud API is not configured: set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID".to_string(),
            )
        })?;
        let phone_number_id = config.whatsapp_phone_number_id.clone().ok_or_else(|| {
            ApiError::ServiceUnavailable(
                "WhatsApp Cloud API is not configured: set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID".to_string(),
            )
        })?;

        Ok(Self {
            http: reqwest::Client::new(),
            access_token,
            phone_number_id,
            graph_api_version: config.whatsapp_graph_api_version.clone(),
        })
    }

    pub async fn send_template_message(
        &self,
        to_e164: &str,
        template_name: &str,
        template_lang: &str,
        body_params: &[String],
    ) -> Result<String, String> {
        let url = format!(
            "https://graph.facebook.com/{}/{}/messages",
            self.graph_api_version, self.phone_number_id
        );
        let payload = build_template_payload(to_e164, template_name, template_lang, body_params);

        let resp = self
            .http
            .post(&url)
            .bearer_auth(&self.access_token)
            .json(&payload)
            .send()
            .await
            .map_err(|e| format!("Network error contacting Meta API: {e}"))?;

        let status = resp.status();
        let body_text = resp
            .text()
            .await
            .map_err(|e| format!("Failed reading Meta API response: {e}"))?;

        let parsed: Value = serde_json::from_str(&body_text).unwrap_or(Value::Null);

        if !status.is_success() {
            let err_msg = parsed["error"]["message"]
                .as_str()
                .map(|m| match parsed["error"]["code"].as_i64() {
                    Some(code) => format!("{m} (code {code})"),
                    None => m.to_string(),
                })
                .unwrap_or_else(|| format!("Meta API returned HTTP {status}"));
            return Err(err_msg);
        }

        let wa_message_id = parsed["messages"]
            .get(0)
            .and_then(|m| m["id"].as_str())
            .map(|s| s.to_string())
            .ok_or_else(|| "Meta API succeeded but did not return a message ID".to_string())?;

        Ok(wa_message_id)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalize_phone_strips_formatting() {
        assert_eq!(normalize_phone("+91 98765-43210").unwrap(), "919876543210");
        assert_eq!(normalize_phone("(415) 555-0199").unwrap(), "4155550199");
    }

    #[test]
    fn normalize_phone_rejects_invalid_lengths() {
        assert!(normalize_phone("").is_err());
        assert!(normalize_phone("12345").is_err());
        assert!(normalize_phone("1234567890123456").is_err());
    }

    #[test]
    fn build_payload_includes_params_for_wedding_invite() {
        let params = vec![
            "Sharma Family".to_string(),
            "Riya & Arjun".to_string(),
            "https://baraat.example.com/rsvp/tok123".to_string(),
        ];
        let payload = build_template_payload("919876543210", "wedding_invite", "en_US", &params);
        assert_eq!(payload["messaging_product"], "whatsapp");
        assert_eq!(payload["to"], "919876543210");
        assert_eq!(payload["template"]["name"], "wedding_invite");
        assert_eq!(
            payload["template"]["components"][0]["parameters"][0]["text"],
            "Sharma Family"
        );
        assert_eq!(
            payload["template"]["components"][0]["parameters"][2]["text"],
            "https://baraat.example.com/rsvp/tok123"
        );
    }

    #[test]
    fn build_payload_omits_components_for_hello_world() {
        let params = vec!["Ignored".to_string()];
        let payload = build_template_payload("919876543210", "hello_world", "en_US", &params);
        assert!(payload["template"].get("components").is_none());
    }
}
