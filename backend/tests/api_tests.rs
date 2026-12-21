use actix_web::{test, web, App};
use baraat_backend::{config::AppConfig, configure_api, init_pool};
use serde_json::{json, Value};

fn test_config() -> AppConfig {
    AppConfig {
        database_url: "sqlite::memory:".to_string(),
        jwt_secret: "test-secret".to_string(),
        port: 0,
        frontend_origin: "http://localhost:5173".to_string(),
        whatsapp_access_token: None,
        whatsapp_phone_number_id: None,
        whatsapp_graph_api_version: "v21.0".to_string(),
        whatsapp_invite_template_name: "wedding_invite".to_string(),
        whatsapp_invite_template_lang: "en_US".to_string(),
        public_rsvp_base_url: "http://localhost:5173".to_string(),
    }
}

#[actix_web::test]
async fn test_end_to_end_multi_culture_rsvp_and_hospitality() {
    let pool = init_pool("sqlite::memory:").await.unwrap();
    let config = test_config();

    let app = test::init_service(
        App::new()
            .app_data(web::Data::new(pool))
            .app_data(web::Data::new(config))
            .configure(configure_api),
    )
    .await;

    // 1. Health check
    let req = test::TestRequest::get().uri("/api/health").to_request();
    let resp = test::call_service(&app, req).await;
    assert!(resp.status().is_success());

    // 2. Templates include all regional traditions (Punjabi split into Sikh & Hindu) and Gujarati
    let req = test::TestRequest::get().uri("/api/templates").to_request();
    let templates: Vec<Value> = test::call_and_read_body_json(&app, req).await;
    assert!(templates.iter().any(|t| t["id"] == "punjabi_sikh"));
    assert!(templates.iter().any(|t| t["id"] == "punjabi_hindu"));
    assert!(templates.iter().any(|t| t["id"] == "gujarati"));
    assert!(templates.iter().any(|t| t["id"] == "bengali"));
    assert!(templates.iter().any(|t| t["id"] == "tamil"));
    assert!(templates.iter().any(|t| t["id"] == "marwari"));

    // 3. Protected endpoint rejects unauthenticated requests
    let req = test::TestRequest::get().uri("/api/weddings").to_request();
    let resp = test::call_service(&app, req).await;
    assert_eq!(resp.status(), 401);

    // 4. Register organizer
    let req = test::TestRequest::post()
        .uri("/api/auth/register")
        .set_json(json!({
            "email": "host@baraat.test",
            "password": "password123",
            "name": "Priya"
        }))
        .to_request();
    let auth: Value = test::call_and_read_body_json(&app, req).await;
    let token = auth["token"].as_str().unwrap().to_string();

    // 5. Create Gujarati wedding (seeds Gujarati events)
    let req = test::TestRequest::post()
        .uri("/api/weddings")
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "title": "Riya & Arjun",
            "culture_template": "gujarati",
            "city": "Ahmedabad",
            "start_date": "2027-02-12",
            "end_date": "2027-02-14",
            "seed_template_events": true
        }))
        .to_request();
    let wedding: Value = test::call_and_read_body_json(&app, req).await;
    let wedding_id = wedding["id"].as_str().unwrap().to_string();
    assert_eq!(wedding["start_date"], "2027-02-12");
    assert_eq!(wedding["end_date"], "2027-02-14");

    // 6. Apply Punjabi template for fusion wedding (adds Jaggo/Anand Karaj without crashing)
    let req = test::TestRequest::post()
        .uri(&format!("/api/weddings/{wedding_id}/events/apply-template"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({ "template_id": "punjabi" }))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert_eq!(resp.status(), 201);

    // List events
    let req = test::TestRequest::get()
        .uri(&format!("/api/weddings/{wedding_id}/events"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .to_request();
    let events: Vec<Value> = test::call_and_read_body_json(&app, req).await;
    assert!(events.len() >= 10);
    let event_1 = events[0]["id"].as_str().unwrap().to_string();
    let event_2 = events[1]["id"].as_str().unwrap().to_string();

    // 7. Create household invited to event_1 & event_2
    let req = test::TestRequest::post()
        .uri(&format!("/api/weddings/{wedding_id}/households"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "name": "Patel Family",
            "side": "bride",
            "vip_tier": "vip",
            "phone": "+919876543210",
            "needs_accommodation": true,
            "guests": [
                { "full_name": "Kiran Patel", "is_child": false },
                { "full_name": "Aarav Patel", "is_child": true }
            ],
            "invited_event_ids": [event_1, event_2]
        }))
        .to_request();
    let hh: Value = test::call_and_read_body_json(&app, req).await;
    let rsvp_token = hh["rsvp_token"].as_str().unwrap().to_string();
    let hh_id = hh["id"].as_str().unwrap().to_string();
    let guest_1 = hh["guests"][0]["id"].as_str().unwrap().to_string();
    let guest_2 = hh["guests"][1]["id"].as_str().unwrap().to_string();

    // 8. Public RSVP lookup (no auth header!)
    let req = test::TestRequest::get()
        .uri(&format!("/api/public/rsvp/{rsvp_token}"))
        .to_request();
    let public_view: Value = test::call_and_read_body_json(&app, req).await;
    assert_eq!(public_view["invited_events"].as_array().unwrap().len(), 2);

    // 9. Public RSVP submit: 1 attending + 1 attending kid for event_1, 1 declined for event_2
    let req = test::TestRequest::put()
        .uri(&format!("/api/public/rsvp/{rsvp_token}"))
        .set_json(json!({
            "rsvps": [
                { "event_id": event_1, "guest_id": guest_1, "status": "attending" },
                { "event_id": event_1, "guest_id": guest_2, "status": "attending" },
                { "event_id": event_2, "guest_id": guest_1, "status": "declined" }
            ],
            "arrival_at": "2027-02-12T10:30",
            "arrival_mode": "flight",
            "arrival_notes": "AI-102"
        }))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert!(resp.status().is_success());

    // 10. Create room & assign household
    let req = test::TestRequest::post()
        .uri(&format!("/api/weddings/{wedding_id}/rooms"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "hotel_name": "Taj Skyline",
            "room_number": "401",
            "room_type": "suite",
            "capacity": 3
        }))
        .to_request();
    let room: Value = test::call_and_read_body_json(&app, req).await;
    let room_id = room["id"].as_str().unwrap().to_string();

    let req = test::TestRequest::put()
        .uri(&format!("/api/weddings/{wedding_id}/rooms/{room_id}/assignments"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({ "household_ids": [hh_id] }))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert!(resp.status().is_success());

    // 11. Verify summary rollup math
    let req = test::TestRequest::get()
        .uri(&format!("/api/weddings/{wedding_id}/summary"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .to_request();
    let summary: Value = test::call_and_read_body_json(&app, req).await;
    assert_eq!(summary["total_households"], 1);
    assert_eq!(summary["total_guests"], 2);
    assert_eq!(summary["assigned_guests_in_rooms"], 2);
    let ev1_stats = summary["events"]
        .as_array()
        .unwrap()
        .iter()
        .find(|e| e["event_id"] == event_1)
        .unwrap();
    assert_eq!(ev1_stats["attending"], 2);
    assert_eq!(ev1_stats["attending_adults"], 1);
    assert_eq!(ev1_stats["attending_kids"], 1);
    assert_eq!(ev1_stats["pending"], 0);
}

#[actix_web::test]
async fn test_wedding_date_validation_and_derived_range() {
    let pool = init_pool("sqlite::memory:").await.unwrap();
    let config = test_config();

    let app = test::init_service(
        App::new()
            .app_data(web::Data::new(pool))
            .app_data(web::Data::new(config))
            .configure(configure_api),
    )
    .await;

    let req = test::TestRequest::post()
        .uri("/api/auth/register")
        .set_json(json!({
            "email": "dates@baraat.test",
            "password": "password123",
            "name": "Aarav"
        }))
        .to_request();
    let auth: Value = test::call_and_read_body_json(&app, req).await;
    let token = auth["token"].as_str().unwrap().to_string();

    // Past start_date is rejected
    let req = test::TestRequest::post()
        .uri("/api/weddings")
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "title": "Past Wedding",
            "start_date": "2020-01-01"
        }))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert_eq!(resp.status(), 400);

    // Malformed date is rejected
    let req = test::TestRequest::post()
        .uri("/api/weddings")
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "title": "Bad Date",
            "start_date": "14-02-2027"
        }))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert_eq!(resp.status(), 400);

    // end_date without start_date is rejected
    let req = test::TestRequest::post()
        .uri("/api/weddings")
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "title": "End Only",
            "end_date": "2027-02-14"
        }))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert_eq!(resp.status(), 400);

    // end_date before start_date is rejected
    let req = test::TestRequest::post()
        .uri("/api/weddings")
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "title": "Inverted Range",
            "start_date": "2027-02-14",
            "end_date": "2027-02-12"
        }))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert_eq!(resp.status(), 400);

    // Omitted / blank dates succeed (TBD wedding)
    let req = test::TestRequest::post()
        .uri("/api/weddings")
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "title": "TBD Wedding",
            "start_date": "",
            "end_date": "   ",
            "culture_template": "custom"
        }))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert_eq!(resp.status(), 201);
    let wedding: Value = test::read_body_json(resp).await;
    let wedding_id = wedding["id"].as_str().unwrap().to_string();
    assert!(wedding["start_date"].is_null());
    assert!(wedding["end_date"].is_null());

    // Once events are scheduled, wedding start_date/end_date derive from event min/max dates
    for (name, starts_at) in [("Mehendi", "2027-03-10T16:00"), ("Reception", "2027-03-13T19:00")] {
        let req = test::TestRequest::post()
            .uri(&format!("/api/weddings/{wedding_id}/events"))
            .insert_header(("Authorization", format!("Bearer {token}")))
            .set_json(json!({
                "name": name,
                "category": "ceremony",
                "starts_at": starts_at
            }))
            .to_request();
        let resp = test::call_service(&app, req).await;
        assert_eq!(resp.status(), 201);
    }

    let req = test::TestRequest::get()
        .uri(&format!("/api/weddings/{wedding_id}"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .to_request();
    let fetched: Value = test::call_and_read_body_json(&app, req).await;
    assert_eq!(fetched["start_date"], "2027-03-10");
    assert_eq!(fetched["end_date"], "2027-03-13");
}

#[actix_web::test]
async fn test_whatsapp_endpoints_unconfigured_and_ownership() {
    let pool = init_pool("sqlite::memory:").await.unwrap();
    let config = test_config();

    let app = test::init_service(
        App::new()
            .app_data(web::Data::new(pool))
            .app_data(web::Data::new(config))
            .configure(configure_api),
    )
    .await;

    // Register two users
    let req = test::TestRequest::post()
        .uri("/api/auth/register")
        .set_json(json!({
            "email": "owner@baraat.test",
            "password": "password123",
            "name": "Owner"
        }))
        .to_request();
    let auth1: Value = test::call_and_read_body_json(&app, req).await;
    let token1 = auth1["token"].as_str().unwrap().to_string();

    let req = test::TestRequest::post()
        .uri("/api/auth/register")
        .set_json(json!({
            "email": "other@baraat.test",
            "password": "password123",
            "name": "Other"
        }))
        .to_request();
    let auth2: Value = test::call_and_read_body_json(&app, req).await;
    let token2 = auth2["token"].as_str().unwrap().to_string();

    // Status reports unconfigured
    let req = test::TestRequest::get()
        .uri("/api/whatsapp/status")
        .insert_header(("Authorization", format!("Bearer {token1}")))
        .to_request();
    let status: Value = test::call_and_read_body_json(&app, req).await;
    assert_eq!(status["configured"], false);
    assert_eq!(status["template_name"], "wedding_invite");

    // Create wedding + household
    let req = test::TestRequest::post()
        .uri("/api/weddings")
        .insert_header(("Authorization", format!("Bearer {token1}")))
        .set_json(json!({
            "title": "WA Test Wedding",
            "culture_template": "custom"
        }))
        .to_request();
    let wedding: Value = test::call_and_read_body_json(&app, req).await;
    let wedding_id = wedding["id"].as_str().unwrap().to_string();

    let req = test::TestRequest::post()
        .uri(&format!("/api/weddings/{wedding_id}/households"))
        .insert_header(("Authorization", format!("Bearer {token1}")))
        .set_json(json!({
            "name": "Sharma Family",
            "phone": "+919876543210"
        }))
        .to_request();
    let hh: Value = test::call_and_read_body_json(&app, req).await;
    let household_id = hh["id"].as_str().unwrap().to_string();

    // Empty message log for owner
    let req = test::TestRequest::get()
        .uri(&format!("/api/weddings/{wedding_id}/whatsapp/messages"))
        .insert_header(("Authorization", format!("Bearer {token1}")))
        .to_request();
    let msgs: Vec<Value> = test::call_and_read_body_json(&app, req).await;
    assert!(msgs.is_empty());

    // Other user gets 404
    let req = test::TestRequest::get()
        .uri(&format!("/api/weddings/{wedding_id}/whatsapp/messages"))
        .insert_header(("Authorization", format!("Bearer {token2}")))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert_eq!(resp.status(), 404);

    // Send returns 503 when unconfigured
    let req = test::TestRequest::post()
        .uri(&format!(
            "/api/weddings/{wedding_id}/households/{household_id}/whatsapp/send"
        ))
        .insert_header(("Authorization", format!("Bearer {token1}")))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert_eq!(resp.status(), 503);
}

#[actix_web::test]
async fn test_household_and_guest_deduplication() {
    let pool = init_pool("sqlite::memory:").await.unwrap();
    let config = test_config();

    let app = test::init_service(
        App::new()
            .app_data(web::Data::new(pool))
            .app_data(web::Data::new(config))
            .configure(configure_api),
    )
    .await;

    // Register & create wedding with two events
    let req = test::TestRequest::post()
        .uri("/api/auth/register")
        .set_json(json!({
            "email": "dedupe@baraat.test",
            "password": "password123",
            "name": "Meera"
        }))
        .to_request();
    let auth: Value = test::call_and_read_body_json(&app, req).await;
    let token = auth["token"].as_str().unwrap().to_string();

    let req = test::TestRequest::post()
        .uri("/api/weddings")
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "title": "Dedupe Test Wedding",
            "culture_template": "custom",
            "seed_template_events": false
        }))
        .to_request();
    let wedding: Value = test::call_and_read_body_json(&app, req).await;
    let wedding_id = wedding["id"].as_str().unwrap().to_string();

    let mut event_ids = Vec::new();
    for name in ["Mehendi", "Reception"] {
        let req = test::TestRequest::post()
            .uri(&format!("/api/weddings/{wedding_id}/events"))
            .insert_header(("Authorization", format!("Bearer {token}")))
            .set_json(json!({ "name": name, "category": "ceremony" }))
            .to_request();
        let ev: Value = test::call_and_read_body_json(&app, req).await;
        event_ids.push(ev["id"].as_str().unwrap().to_string());
    }
    let event_1 = &event_ids[0];
    let event_2 = &event_ids[1];

    // 1. Create household with duplicate guest names & duplicate event IDs
    let req = test::TestRequest::post()
        .uri(&format!("/api/weddings/{wedding_id}/households"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "name": "Patel Family",
            "side": "bride",
            "guests": [
                { "full_name": "Kiran Patel" },
                { "full_name": "  kiran patel  " },
                { "full_name": "Aarav Patel", "is_child": true }
            ],
            "invited_event_ids": [event_1, event_1]
        }))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert_eq!(resp.status(), 201);
    let hh1: Value = test::read_body_json(resp).await;
    let hh1_id = hh1["id"].as_str().unwrap().to_string();
    assert_eq!(hh1["guests"].as_array().unwrap().len(), 2);
    assert_eq!(hh1["invited_event_ids"].as_array().unwrap().len(), 1);
    assert_eq!(hh1["rsvps"].as_array().unwrap().len(), 2);

    // 2. Duplicate household name (different case & whitespace) returns 409 Conflict
    let req = test::TestRequest::post()
        .uri(&format!("/api/weddings/{wedding_id}/households"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "name": "  patel family  ",
            "side": "groom"
        }))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert_eq!(resp.status(), 409);

    // 3. Create second distinct household
    let req = test::TestRequest::post()
        .uri(&format!("/api/weddings/{wedding_id}/households"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "name": "Sharma Family",
            "side": "groom"
        }))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert_eq!(resp.status(), 201);
    let hh2: Value = test::read_body_json(resp).await;
    let hh2_id = hh2["id"].as_str().unwrap().to_string();

    // 4. Updating household name to collide with another household returns 409 Conflict
    let req = test::TestRequest::put()
        .uri(&format!("/api/weddings/{wedding_id}/households/{hh2_id}"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({ "name": "patel family" }))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert_eq!(resp.status(), 409);

    // 5. Updating household name to change only its own casing succeeds (200 OK)
    let req = test::TestRequest::put()
        .uri(&format!("/api/weddings/{wedding_id}/households/{hh1_id}"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({ "name": "PATEL FAMILY" }))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert_eq!(resp.status(), 200);
    let updated: Value = test::read_body_json(resp).await;
    assert_eq!(updated["name"], "PATEL FAMILY");

    // 6. set_household_invites deduplicates repeated event IDs in response
    let req = test::TestRequest::post()
        .uri(&format!("/api/weddings/{wedding_id}/households/{hh1_id}/invites"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({ "event_ids": [event_1, event_1] }))
        .to_request();
    let inv_resp: Value = test::call_and_read_body_json(&app, req).await;
    assert_eq!(inv_resp["invited_event_ids"].as_array().unwrap().len(), 1);

    // 7. CSV import merges into existing household, skips duplicate guests, preserves invites
    let req = test::TestRequest::post()
        .uri(&format!("/api/weddings/{wedding_id}/guests/import"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "invite_event_ids": [event_1, event_2, event_2],
            "rows": [
                // Matches existing PATEL FAMILY; duplicate guest (skipped)
                { "household_name": "patel family", "guest_name": "kiran patel" },
                // Matches existing PATEL FAMILY; new guest (merged)
                { "household_name": "Patel Family", "guest_name": "Priya Patel" },
                // Duplicate within same CSV batch (skipped)
                { "household_name": "Patel Family", "guest_name": "priya patel" },
                // New household (created + invited to event_1 & event_2)
                { "household_name": "Desai Family", "guest_name": "Neha Desai" },
                { "household_name": "desai family", "guest_name": "neha desai" }
            ]
        }))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert_eq!(resp.status(), 201);
    let import_res: Value = test::read_body_json(resp).await;
    assert_eq!(import_res["households_created"], 1);
    assert_eq!(import_res["households_merged"], 1);
    assert_eq!(import_res["guests_created"], 2);
    assert_eq!(import_res["guests_skipped"], 3);

    // Verify PATEL FAMILY still only invited to event_1 (not re-invited to event_2)
    let req = test::TestRequest::get()
        .uri(&format!("/api/weddings/{wedding_id}/households"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .to_request();
    let list: Vec<Value> = test::call_and_read_body_json(&app, req).await;
    let patel = list.iter().find(|h| h["id"] == hh1_id).unwrap();
    assert_eq!(patel["guests"].as_array().unwrap().len(), 3);
    assert_eq!(patel["invited_event_ids"], json!([event_1]));

    let desai = list.iter().find(|h| h["name"] == "Desai Family").unwrap();
    assert_eq!(desai["guests"].as_array().unwrap().len(), 1);
    assert_eq!(desai["invited_event_ids"].as_array().unwrap().len(), 2);

    // 8. Summary reflects deduplicated counts
    let req = test::TestRequest::get()
        .uri(&format!("/api/weddings/{wedding_id}/summary"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .to_request();
    let summary: Value = test::call_and_read_body_json(&app, req).await;
    assert_eq!(summary["total_households"], 3);
    assert_eq!(summary["total_guests"], 4);

    // 9. Phone uniqueness checks (create, update, import rollback, empty phones allowed)
    let req = test::TestRequest::post()
        .uri(&format!("/api/weddings/{wedding_id}/households"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "name": "Mehta Family",
            "phone": "+919674092074"
        }))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert_eq!(resp.status(), 201);

    // Different name, same phone with different formatting -> 409 Conflict
    let req = test::TestRequest::post()
        .uri(&format!("/api/weddings/{wedding_id}/households"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "name": "Kapoor Family",
            "phone": "+91 96740-92074"
        }))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert_eq!(resp.status(), 409);

    // Updating another household's phone to collide -> 409 Conflict
    let req = test::TestRequest::put()
        .uri(&format!("/api/weddings/{wedding_id}/households/{hh2_id}"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({ "phone": "919674092074" }))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert_eq!(resp.status(), 409);

    // CSV import with new household name + existing phone -> 409 Conflict & rollback
    let req = test::TestRequest::post()
        .uri(&format!("/api/weddings/{wedding_id}/guests/import"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "invite_event_ids": [event_1],
            "rows": [
                { "household_name": "Should Rollback Family", "guest_name": "Ghost Guest", "phone": "+911111111111" },
                { "household_name": "Colliding Phone Family", "guest_name": "Dup Phone Guest", "phone": "+91 96740-92074" }
            ]
        }))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert_eq!(resp.status(), 409);

    // Verify rollback: neither new household was persisted
    let req = test::TestRequest::get()
        .uri(&format!("/api/weddings/{wedding_id}/households"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .to_request();
    let list_after: Vec<Value> = test::call_and_read_body_json(&app, req).await;
    assert_eq!(list_after.len(), 4);
    assert!(!list_after.iter().any(|h| h["name"] == "Should Rollback Family"));

    // Multiple households with blank/null phone still succeed
    for name in ["No Phone A", "No Phone B"] {
        let req = test::TestRequest::post()
            .uri(&format!("/api/weddings/{wedding_id}/households"))
            .insert_header(("Authorization", format!("Bearer {token}")))
            .set_json(json!({ "name": name, "phone": "   " }))
            .to_request();
        let resp = test::call_service(&app, req).await;
        assert_eq!(resp.status(), 201);
    }
}

#[actix_web::test]
async fn test_dietary_preferences_and_automatic_catering_counts() {
    let pool = init_pool("sqlite::memory:").await.unwrap();
    let config = test_config();

    let app = test::init_service(
        App::new()
            .app_data(web::Data::new(pool))
            .app_data(web::Data::new(config))
            .configure(configure_api),
    )
    .await;

    // Register owner and another user (for ownership isolation checks)
    let req = test::TestRequest::post()
        .uri("/api/auth/register")
        .set_json(json!({
            "email": "cater@baraat.test",
            "password": "password123",
            "name": "Chef"
        }))
        .to_request();
    let auth: Value = test::call_and_read_body_json(&app, req).await;
    let token = auth["token"].as_str().unwrap().to_string();

    let req = test::TestRequest::post()
        .uri("/api/auth/register")
        .set_json(json!({
            "email": "stranger@baraat.test",
            "password": "password123",
            "name": "Stranger"
        }))
        .to_request();
    let other_auth: Value = test::call_and_read_body_json(&app, req).await;
    let other_token = other_auth["token"].as_str().unwrap().to_string();

    // Create wedding with two events
    let req = test::TestRequest::post()
        .uri("/api/weddings")
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "title": "Catering Test Wedding",
            "culture_template": "custom",
            "seed_template_events": false
        }))
        .to_request();
    let wedding: Value = test::call_and_read_body_json(&app, req).await;
    let wedding_id = wedding["id"].as_str().unwrap().to_string();

    let mut event_ids = Vec::new();
    for name in ["Sangeet", "Reception"] {
        let req = test::TestRequest::post()
            .uri(&format!("/api/weddings/{wedding_id}/events"))
            .insert_header(("Authorization", format!("Bearer {token}")))
            .set_json(json!({ "name": name, "category": "ceremony" }))
            .to_request();
        let ev: Value = test::call_and_read_body_json(&app, req).await;
        event_ids.push(ev["id"].as_str().unwrap().to_string());
    }
    let sangeet_id = &event_ids[0];
    let reception_id = &event_ids[1];

    // 1. Create household with structured dietary prefs and allergies
    let req = test::TestRequest::post()
        .uri(&format!("/api/weddings/{wedding_id}/households"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "name": "Shah Family",
            "side": "bride",
            "guests": [
                { "full_name": "Neha Shah", "dietary_pref": "jain", "allergies": "Peanuts, peanuts, Dairy" },
                { "full_name": "Dev Shah", "dietary_pref": "vegetarian", "dietary_notes": "mild spice" },
                { "full_name": "Rohan Shah", "is_child": true, "dietary_pref": "non-veg" }
            ],
            "invited_event_ids": [sangeet_id, reception_id]
        }))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert_eq!(resp.status(), 201);
    let hh: Value = test::read_body_json(resp).await;
    let rsvp_token = hh["rsvp_token"].as_str().unwrap().to_string();
    let neha_id = hh["guests"][0]["id"].as_str().unwrap().to_string();
    let dev_id = hh["guests"][1]["id"].as_str().unwrap().to_string();
    let rohan_id = hh["guests"][2]["id"].as_str().unwrap().to_string();
    // Deduplicated allergies and normalized alias
    assert_eq!(hh["guests"][0]["allergies"], "Peanuts, Dairy");
    assert_eq!(hh["guests"][2]["dietary_pref"], "non_veg");

    // 2. Public RSVP marks Neha & Dev attending Sangeet, Rohan declined Sangeet; Neha attending Reception
    let req = test::TestRequest::put()
        .uri(&format!("/api/public/rsvp/{rsvp_token}"))
        .set_json(json!({
            "rsvps": [
                { "event_id": sangeet_id, "guest_id": neha_id, "status": "attending" },
                { "event_id": sangeet_id, "guest_id": dev_id, "status": "attending" },
                { "event_id": sangeet_id, "guest_id": rohan_id, "status": "declined" },
                { "event_id": reception_id, "guest_id": neha_id, "status": "attending" }
            ],
            "guest_dietary": [
                { "guest_id": dev_id, "dietary_pref": "jain", "allergies": "Gluten", "dietary_notes": "no root veg" }
            ]
        }))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert!(resp.status().is_success());

    // 3. Summary & catering automatically reflect updated RSVP and dietary preference
    let req = test::TestRequest::get()
        .uri(&format!("/api/weddings/{wedding_id}/summary"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .to_request();
    let summary: Value = test::call_and_read_body_json(&app, req).await;
    let sangeet_summary = summary["events"]
        .as_array()
        .unwrap()
        .iter()
        .find(|e| e["event_id"] == *sangeet_id)
        .unwrap();
    assert_eq!(sangeet_summary["attending"], 2);
    assert_eq!(sangeet_summary["dietary"]["jain"], 2);
    assert_eq!(sangeet_summary["dietary"]["vegetarian"], 0);
    assert_eq!(sangeet_summary["allergy_count"], 2);

    let req = test::TestRequest::get()
        .uri(&format!("/api/weddings/{wedding_id}/catering"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .to_request();
    let catering: Value = test::call_and_read_body_json(&app, req).await;
    let sangeet_cat = catering["events"]
        .as_array()
        .unwrap()
        .iter()
        .find(|e| e["event_id"] == *sangeet_id)
        .unwrap();
    assert_eq!(sangeet_cat["dietary"]["jain"], 2);
    assert_eq!(sangeet_cat["allergy_guest_count"], 2);
    assert_eq!(sangeet_cat["allergy_breakdown"].as_array().unwrap().len(), 3); // Dairy, Gluten, Peanuts
    assert_eq!(sangeet_cat["flagged_guests"].as_array().unwrap().len(), 2);

    // 4. Organizer updates Neha's dietary preference -> counts update immediately
    let req = test::TestRequest::put()
        .uri(&format!("/api/weddings/{wedding_id}/guests/{neha_id}/dietary"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "dietary_pref": "vegan",
            "allergies": "Dairy",
            "dietary_notes": "soy okay"
        }))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert_eq!(resp.status(), 200);
    let updated_neha: Value = test::read_body_json(resp).await;
    assert_eq!(updated_neha["dietary_pref"], "vegan");
    assert_eq!(updated_neha["allergies"], "Dairy");

    let req = test::TestRequest::get()
        .uri(&format!("/api/weddings/{wedding_id}/catering"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .to_request();
    let catering_after: Value = test::call_and_read_body_json(&app, req).await;
    let sangeet_after = catering_after["events"]
        .as_array()
        .unwrap()
        .iter()
        .find(|e| e["event_id"] == *sangeet_id)
        .unwrap();
    assert_eq!(sangeet_after["dietary"]["jain"], 1);
    assert_eq!(sangeet_after["dietary"]["vegan"], 1);

    // 5. Invalid dietary preference returns 400
    let req = test::TestRequest::put()
        .uri(&format!("/api/weddings/{wedding_id}/guests/{neha_id}/dietary"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({ "dietary_pref": "keto_invalid" }))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert_eq!(resp.status(), 400);

    // 6. Ownership isolation: stranger gets 404
    let req = test::TestRequest::get()
        .uri(&format!("/api/weddings/{wedding_id}/catering"))
        .insert_header(("Authorization", format!("Bearer {other_token}")))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert_eq!(resp.status(), 404);

    let req = test::TestRequest::put()
        .uri(&format!("/api/weddings/{wedding_id}/guests/{neha_id}/dietary"))
        .insert_header(("Authorization", format!("Bearer {other_token}")))
        .set_json(json!({ "dietary_pref": "jain" }))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert_eq!(resp.status(), 404);

    // 7. CSV import accepts dietary_pref (including lenient unknown value) & allergies
    let req = test::TestRequest::post()
        .uri(&format!("/api/weddings/{wedding_id}/guests/import"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "invite_event_ids": [reception_id],
            "rows": [
                { "household_name": "Joshi Family", "guest_name": "Asha Joshi", "dietary_pref": "Jain", "allergies": "Tree nuts" },
                { "household_name": "Joshi Family", "guest_name": "Vikram Joshi", "dietary_pref": "Swaminarayan" }
            ]
        }))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert_eq!(resp.status(), 201);

    let req = test::TestRequest::get()
        .uri(&format!("/api/weddings/{wedding_id}/households"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .to_request();
    let households: Vec<Value> = test::call_and_read_body_json(&app, req).await;
    let joshi = households.iter().find(|h| h["name"] == "Joshi Family").unwrap();
    let asha = joshi["guests"]
        .as_array()
        .unwrap()
        .iter()
        .find(|g| g["full_name"] == "Asha Joshi")
        .unwrap();
    let vikram = joshi["guests"]
        .as_array()
        .unwrap()
        .iter()
        .find(|g| g["full_name"] == "Vikram Joshi")
        .unwrap();
    assert_eq!(asha["dietary_pref"], "jain");
    assert_eq!(asha["allergies"], "Tree nuts");
    assert_eq!(vikram["dietary_pref"], "other");
    assert_eq!(vikram["dietary_notes"], "Swaminarayan");
}

#[actix_web::test]
async fn regional_templates_and_checklists_flow() {
    let pool = init_pool("sqlite::memory:").await.unwrap();
    let app = test::init_service(
        App::new()
            .app_data(web::Data::new(pool))
            .app_data(web::Data::new(test_config()))
            .configure(configure_api),
    )
    .await;

    // 1. Validate all 9 non-custom templates have events & checklists
    let req = test::TestRequest::get().uri("/api/templates").to_request();
    let templates: Vec<Value> = test::call_and_read_body_json(&app, req).await;
    for expected_id in [
        "punjabi_sikh",
        "punjabi_hindu",
        "gujarati",
        "bengali",
        "tamil",
        "marwari",
        "south_indian",
        "nikah",
        "hindu_classic",
    ] {
        let tpl = templates
            .iter()
            .find(|t| t["id"] == expected_id)
            .unwrap_or_else(|| panic!("Missing template: {expected_id}"));
        assert!(
            !tpl["events"].as_array().unwrap().is_empty(),
            "{expected_id} should have events"
        );
        assert!(
            !tpl["checklist"].as_array().unwrap().is_empty(),
            "{expected_id} should have checklist items"
        );
    }

    // Gujarati includes Mameru / Mosalu
    let guj = templates.iter().find(|t| t["id"] == "gujarati").unwrap();
    assert!(guj["events"]
        .as_array()
        .unwrap()
        .iter()
        .any(|e| e["name"] == "Mameru / Mosalu"));

    // Tamil does not mix Malayali terms (Sadya / Mundu)
    let tamil = templates.iter().find(|t| t["id"] == "tamil").unwrap();
    let tamil_json = tamil.to_string().to_lowercase();
    assert!(!tamil_json.contains("sadya"), "Tamil template must not mention Sadya");
    assert!(!tamil_json.contains("mundu"), "Tamil template must not mention Mundu");

    // 2. Register two organizers to test owner isolation
    let req = test::TestRequest::post()
        .uri("/api/auth/register")
        .set_json(json!({
            "email": "checklist-owner@baraat.test",
            "password": "password123",
            "name": "Ananya"
        }))
        .to_request();
    let auth1: Value = test::call_and_read_body_json(&app, req).await;
    let token1 = auth1["token"].as_str().unwrap().to_string();

    let req = test::TestRequest::post()
        .uri("/api/auth/register")
        .set_json(json!({
            "email": "checklist-other@baraat.test",
            "password": "password123",
            "name": "Rohan"
        }))
        .to_request();
    let auth2: Value = test::call_and_read_body_json(&app, req).await;
    let token2 = auth2["token"].as_str().unwrap().to_string();

    // 3. Create Bengali wedding (auto-seeds events & linked checklists)
    let req = test::TestRequest::post()
        .uri("/api/weddings")
        .insert_header(("Authorization", format!("Bearer {token1}")))
        .set_json(json!({
            "title": "Sen & Chatterjee",
            "culture_template": "bengali",
            "seed_template_events": true,
            "seed_template_checklists": true
        }))
        .to_request();
    let wedding: Value = test::call_and_read_body_json(&app, req).await;
    let wedding_id = wedding["id"].as_str().unwrap().to_string();

    let req = test::TestRequest::get()
        .uri(&format!("/api/weddings/{wedding_id}/checklists"))
        .insert_header(("Authorization", format!("Bearer {token1}")))
        .to_request();
    let items: Vec<Value> = test::call_and_read_body_json(&app, req).await;
    assert!(items.len() >= 10);
    assert!(items.iter().any(|i| !i["event_id"].is_null()));

    // Other user cannot access checklists
    let req = test::TestRequest::get()
        .uri(&format!("/api/weddings/{wedding_id}/checklists"))
        .insert_header(("Authorization", format!("Bearer {token2}")))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert_eq!(resp.status(), 404);

    // 4. Backward-compatible "punjabi" alias works on create with opt-out checklist flag
    let req = test::TestRequest::post()
        .uri("/api/weddings")
        .insert_header(("Authorization", format!("Bearer {token1}")))
        .set_json(json!({
            "title": "Legacy Punjabi Wedding",
            "culture_template": "punjabi",
            "seed_template_events": true,
            "seed_template_checklists": false
        }))
        .to_request();
    let legacy: Value = test::call_and_read_body_json(&app, req).await;
    assert_eq!(legacy["culture_template"], "punjabi_sikh");
    let legacy_id = legacy["id"].as_str().unwrap().to_string();

    let req = test::TestRequest::get()
        .uri(&format!("/api/weddings/{legacy_id}/checklists"))
        .insert_header(("Authorization", format!("Bearer {token1}")))
        .to_request();
    let empty_items: Vec<Value> = test::call_and_read_body_json(&app, req).await;
    assert!(empty_items.is_empty());

    // 5. Fusion flow: apply Marwari checklist to Bengali wedding, then re-apply skips duplicates
    let req = test::TestRequest::post()
        .uri(&format!("/api/weddings/{wedding_id}/checklists/apply-template"))
        .insert_header(("Authorization", format!("Bearer {token1}")))
        .set_json(json!({ "template_id": "marwari" }))
        .to_request();
    let added_1: Vec<Value> = test::call_and_read_body_json(&app, req).await;
    assert!(!added_1.is_empty());

    let req = test::TestRequest::post()
        .uri(&format!("/api/weddings/{wedding_id}/checklists/apply-template"))
        .insert_header(("Authorization", format!("Bearer {token1}")))
        .set_json(json!({ "template_id": "marwari" }))
        .to_request();
    let added_2: Vec<Value> = test::call_and_read_body_json(&app, req).await;
    assert!(added_2.is_empty());

    // 6. CRUD: create custom item, update (complete + assignee), delete
    let req = test::TestRequest::post()
        .uri(&format!("/api/weddings/{wedding_id}/checklists"))
        .insert_header(("Authorization", format!("Bearer {token1}")))
        .set_json(json!({
            "title": "Pack extra safety pins",
            "category": "logistics",
            "side": "shared"
        }))
        .to_request();
    let custom: Value = test::call_and_read_body_json(&app, req).await;
    let custom_id = custom["id"].as_str().unwrap().to_string();

    let req = test::TestRequest::put()
        .uri(&format!("/api/weddings/{wedding_id}/checklists/{custom_id}"))
        .insert_header(("Authorization", format!("Bearer {token1}")))
        .set_json(json!({
            "is_completed": true,
            "assigned_to": "Mashi"
        }))
        .to_request();
    let updated: Value = test::call_and_read_body_json(&app, req).await;
    assert_eq!(updated["is_completed"], 1);
    assert_eq!(updated["assigned_to"], "Mashi");

    let req = test::TestRequest::delete()
        .uri(&format!("/api/weddings/{wedding_id}/checklists/{custom_id}"))
        .insert_header(("Authorization", format!("Bearer {token1}")))
        .to_request();
    let resp = test::call_service(&app, req).await;
    assert_eq!(resp.status(), 204);
}

#[actix_web::test]
async fn test_batch_invites_and_save_household_transaction() {
    let pool = init_pool("sqlite::memory:").await.unwrap();
    let config = test_config();

    let app = test::init_service(
        App::new()
            .app_data(web::Data::new(pool))
            .app_data(web::Data::new(config))
            .configure(configure_api),
    )
    .await;

    // Register owner
    let req = test::TestRequest::post()
        .uri("/api/auth/register")
        .set_json(json!({
            "email": "batch@baraat.test",
            "password": "password123",
            "name": "Meera"
        }))
        .to_request();
    let auth: Value = test::call_and_read_body_json(&app, req).await;
    let token = auth["token"].as_str().unwrap().to_string();

    // Create wedding with events
    let req = test::TestRequest::post()
        .uri("/api/weddings")
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "title": "Batch Wedding",
            "culture_template": "gujarati",
            "seed_template_events": true
        }))
        .to_request();
    let wedding: Value = test::call_and_read_body_json(&app, req).await;
    let wedding_id = wedding["id"].as_str().unwrap().to_string();

    let req = test::TestRequest::get()
        .uri(&format!("/api/weddings/{wedding_id}/events"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .to_request();
    let events: Vec<Value> = test::call_and_read_body_json(&app, req).await;
    let ev1 = events[0]["id"].as_str().unwrap().to_string();
    let ev2 = events[1]["id"].as_str().unwrap().to_string();

    // Create two households
    let req = test::TestRequest::post()
        .uri(&format!("/api/weddings/{wedding_id}/households"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "name": "Sharma Family",
            "side": "bride",
            "guests": [
                { "full_name": "Rajesh Sharma", "is_child": false },
                { "full_name": "Rhea Sharma", "is_child": true }
            ],
            "invited_event_ids": [ev1]
        }))
        .to_request();
    let hh1: Value = test::call_and_read_body_json(&app, req).await;
    let hh1_id = hh1["id"].as_str().unwrap().to_string();
    let rhea_id = hh1["guests"]
        .as_array()
        .unwrap()
        .iter()
        .find(|g| g["full_name"] == "Rhea Sharma")
        .unwrap()["id"]
        .as_str()
        .unwrap()
        .to_string();
    let rajesh_id = hh1["guests"]
        .as_array()
        .unwrap()
        .iter()
        .find(|g| g["full_name"] == "Rajesh Sharma")
        .unwrap()["id"]
        .as_str()
        .unwrap()
        .to_string();

    let req = test::TestRequest::post()
        .uri(&format!("/api/weddings/{wedding_id}/households"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "name": "Verma Family",
            "side": "groom",
            "guests": [{ "full_name": "Anil Verma", "is_child": false }],
            "invited_event_ids": []
        }))
        .to_request();
    let hh2: Value = test::call_and_read_body_json(&app, req).await;
    let hh2_id = hh2["id"].as_str().unwrap().to_string();

    // 1. Batch invite update across both households in one call
    let req = test::TestRequest::put()
        .uri(&format!("/api/weddings/{wedding_id}/invites"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "updates": [
                { "household_id": hh1_id, "event_ids": [ev1, ev2, "nonexistent-ev"] },
                { "household_id": hh2_id, "event_ids": [ev2] },
                { "household_id": "nonexistent-hh", "event_ids": [ev1] }
            ]
        }))
        .to_request();
    let batch_res: Value = test::call_and_read_body_json(&app, req).await;
    assert_eq!(batch_res["updated_households"], 2);
    assert_eq!(batch_res["invites"][&hh1_id].as_array().unwrap().len(), 2);
    assert_eq!(batch_res["invites"][&hh2_id].as_array().unwrap().len(), 1);

    // 2. Atomic save_household: update name, remove Rhea, update Rajesh dietary, add Kabir
    let req = test::TestRequest::put()
        .uri(&format!("/api/weddings/{wedding_id}/households/{hh1_id}/save"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "name": "Sharma Household",
            "side": "bride",
            "vip_tier": "vip",
            "phone": "+919999988888",
            "needs_accommodation": true,
            "add_guests": [
                { "full_name": "Kabir Sharma", "is_child": true, "dietary_pref": "jain" }
            ],
            "remove_guest_ids": [rhea_id],
            "dietary_updates": [
                {
                    "guest_id": rajesh_id,
                    "dietary_pref": "vegetarian",
                    "allergies": "Peanuts",
                    "dietary_notes": "No spicy food"
                }
            ]
        }))
        .to_request();
    let saved: Value = test::call_and_read_body_json(&app, req).await;
    assert_eq!(saved["household"]["name"], "Sharma Household");
    assert_eq!(saved["household"]["vip_tier"], "vip");
    assert_eq!(saved["household"]["needs_accommodation"], 1);

    let guests = saved["guests"].as_array().unwrap();
    assert_eq!(guests.len(), 2);
    assert!(guests.iter().all(|g| g["full_name"] != "Rhea Sharma"));
    let rajesh = guests
        .iter()
        .find(|g| g["full_name"] == "Rajesh Sharma")
        .unwrap();
    assert_eq!(rajesh["dietary_pref"], "vegetarian");
    assert_eq!(rajesh["allergies"], "Peanuts");
    let kabir = guests
        .iter()
        .find(|g| g["full_name"] == "Kabir Sharma")
        .unwrap();
    assert_eq!(kabir["dietary_pref"], "jain");
    assert_eq!(kabir["is_child"], 1);

    // Kabir should have pending RSVPs seeded for both invited events (ev1 & ev2)
    let kabir_id = kabir["id"].as_str().unwrap();
    let kabir_rsvps: Vec<&Value> = saved["rsvps"]
        .as_array()
        .unwrap()
        .iter()
        .filter(|r| r["guest_id"] == kabir_id)
        .collect();
    assert_eq!(kabir_rsvps.len(), 2);

    // 3. Partial dietary update (dietary_pref omitted) preserves existing preference
    let req = test::TestRequest::put()
        .uri(&format!("/api/weddings/{wedding_id}/households/{hh1_id}/save"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "dietary_updates": [
                {
                    "guest_id": rajesh_id,
                    "allergies": "Tree nuts"
                }
            ]
        }))
        .to_request();
    let saved_partial: Value = test::call_and_read_body_json(&app, req).await;
    let rajesh_partial = saved_partial["guests"]
        .as_array()
        .unwrap()
        .iter()
        .find(|g| g["full_name"] == "Rajesh Sharma")
        .unwrap();
    assert_eq!(rajesh_partial["dietary_pref"], "vegetarian");
    assert_eq!(rajesh_partial["allergies"], "Tree nuts");
}

#[actix_web::test]
async fn household_check_in_and_undo() {
    let pool = init_pool("sqlite::memory:").await.unwrap();
    let config = test_config();
    let app = test::init_service(
        App::new()
            .app_data(web::Data::new(pool))
            .app_data(web::Data::new(config))
            .configure(configure_api),
    )
    .await;

    let req = test::TestRequest::post()
        .uri("/api/auth/register")
        .set_json(json!({
            "email": "desk@baraat.test",
            "password": "password123",
            "name": "Desk Host"
        }))
        .to_request();
    let auth: Value = test::call_and_read_body_json(&app, req).await;
    let token = auth["token"].as_str().unwrap().to_string();

    let req = test::TestRequest::post()
        .uri("/api/weddings")
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "title": "Check-In Test Wedding",
            "culture_template": "custom",
            "seed_template_events": false
        }))
        .to_request();
    let wedding: Value = test::call_and_read_body_json(&app, req).await;
    let wedding_id = wedding["id"].as_str().unwrap().to_string();

    let req = test::TestRequest::post()
        .uri(&format!("/api/weddings/{wedding_id}/households"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "name": "Mehta Family",
            "needs_accommodation": true,
            "guests": [{ "full_name": "Anil Mehta" }]
        }))
        .to_request();
    let hh: Value = test::call_and_read_body_json(&app, req).await;
    let hh_id = hh["id"].as_str().unwrap().to_string();
    assert!(hh["checked_in_at"].is_null());

    // Check in with note
    let req = test::TestRequest::patch()
        .uri(&format!("/api/weddings/{wedding_id}/households/{hh_id}/check-in"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "checked_in": true,
            "check_in_notes": "Welcome hamper handed over"
        }))
        .to_request();
    let res = test::call_service(&app, req).await;
    assert_eq!(res.status(), 200);
    let body: Value = test::read_body_json(res).await;
    assert!(body["checked_in_at"].as_str().is_some());
    assert_eq!(body["check_in_notes"], "Welcome hamper handed over");

    // Undo check-in
    let req = test::TestRequest::patch()
        .uri(&format!("/api/weddings/{wedding_id}/households/{hh_id}/check-in"))
        .insert_header(("Authorization", format!("Bearer {token}")))
        .set_json(json!({
            "checked_in": false
        }))
        .to_request();
    let res = test::call_service(&app, req).await;
    assert_eq!(res.status(), 200);
    let body: Value = test::read_body_json(res).await;
    assert!(body["checked_in_at"].is_null());
}
