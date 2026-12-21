use serde::{Deserialize, Serialize};
use sqlx::FromRow;

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct User {
    pub id: String,
    pub email: String,
    #[serde(skip_serializing)]
    pub password_hash: String,
    pub name: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PublicUser {
    pub id: String,
    pub email: String,
    pub name: String,
    pub created_at: String,
}

impl From<User> for PublicUser {
    fn from(u: User) -> Self {
        Self {
            id: u.id,
            email: u.email,
            name: u.name,
            created_at: u.created_at,
        }
    }
}

#[derive(Debug, Deserialize)]
pub struct RegisterRequest {
    pub email: String,
    pub password: String,
    pub name: String,
}

#[derive(Debug, Deserialize)]
pub struct LoginRequest {
    pub email: String,
    pub password: String,
}

#[derive(Debug, Serialize)]
pub struct AuthResponse {
    pub token: String,
    pub user: PublicUser,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Wedding {
    pub id: String,
    pub owner_id: String,
    pub title: String,
    pub slug: String,
    pub culture_template: String,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub city: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Deserialize)]
pub struct CreateWeddingRequest {
    pub title: String,
    pub slug: Option<String>,
    pub culture_template: Option<String>,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
    pub city: Option<String>,
    #[serde(default = "default_true")]
    pub seed_template_events: bool,
    #[serde(default = "default_true")]
    pub seed_template_checklists: bool,
}

#[derive(Debug, Deserialize)]
pub struct UpdateWeddingRequest {
    pub title: Option<String>,
    pub city: Option<String>,
    pub start_date: Option<String>,
    pub end_date: Option<String>,
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct WeddingEvent {
    pub id: String,
    pub wedding_id: String,
    pub name: String,
    pub category: String,
    pub description: Option<String>,
    pub starts_at: Option<String>,
    pub ends_at: Option<String>,
    pub venue_name: Option<String>,
    pub venue_address: Option<String>,
    pub venue_map_url: Option<String>,
    pub dress_code: Option<String>,
    pub metadata_json: String,
    pub sort_order: i64,
}

#[derive(Debug, Deserialize)]
pub struct CreateEventRequest {
    pub name: String,
    pub category: Option<String>,
    pub description: Option<String>,
    pub starts_at: Option<String>,
    pub ends_at: Option<String>,
    pub venue_name: Option<String>,
    pub venue_address: Option<String>,
    pub venue_map_url: Option<String>,
    pub dress_code: Option<String>,
    pub metadata_json: Option<String>,
    pub sort_order: Option<i64>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateEventRequest {
    pub name: Option<String>,
    pub category: Option<String>,
    pub description: Option<String>,
    pub starts_at: Option<String>,
    pub ends_at: Option<String>,
    pub venue_name: Option<String>,
    pub venue_address: Option<String>,
    pub venue_map_url: Option<String>,
    pub dress_code: Option<String>,
    pub metadata_json: Option<String>,
    pub sort_order: Option<i64>,
}

#[derive(Debug, Deserialize)]
pub struct ApplyTemplateRequest {
    pub template_id: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct ChecklistItem {
    pub id: String,
    pub wedding_id: String,
    pub event_id: Option<String>,
    pub title: String,
    pub category: String,
    pub side: String,
    pub assigned_to: Option<String>,
    pub notes: Option<String>,
    pub is_completed: i64,
    pub source_template: Option<String>,
    pub sort_order: i64,
    pub created_at: String,
}

#[derive(Debug, Deserialize)]
pub struct CreateChecklistItemRequest {
    pub title: String,
    pub event_id: Option<String>,
    pub category: Option<String>,
    pub side: Option<String>,
    pub assigned_to: Option<String>,
    pub notes: Option<String>,
    #[serde(default)]
    pub is_completed: bool,
    pub sort_order: Option<i64>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateChecklistItemRequest {
    pub title: Option<String>,
    pub event_id: Option<String>,
    pub category: Option<String>,
    pub side: Option<String>,
    pub assigned_to: Option<String>,
    pub notes: Option<String>,
    pub is_completed: Option<bool>,
    pub sort_order: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Household {
    pub id: String,
    pub wedding_id: String,
    pub name: String,
    pub side: String,
    pub vip_tier: String,
    pub phone: Option<String>,
    pub rsvp_token: String,
    pub needs_accommodation: i64,
    pub arrival_at: Option<String>,
    pub arrival_mode: Option<String>,
    pub arrival_notes: Option<String>,
    pub departure_at: Option<String>,
    pub notes: Option<String>,
    pub checked_in_at: Option<String>,
    pub check_in_notes: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Guest {
    pub id: String,
    pub household_id: String,
    pub full_name: String,
    pub is_child: i64,
    pub dietary_pref: String,
    pub allergies: Option<String>,
    pub dietary_notes: Option<String>,
    pub phone: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Rsvp {
    pub event_id: String,
    pub guest_id: String,
    pub status: String,
    pub updated_at: String,
}

#[derive(Debug, Serialize)]
pub struct HouseholdDetail {
    #[serde(flatten)]
    pub household: Household,
    pub guests: Vec<Guest>,
    pub invited_event_ids: Vec<String>,
    pub rsvps: Vec<Rsvp>,
}

#[derive(Debug, Deserialize)]
pub struct GuestInput {
    pub full_name: String,
    #[serde(default)]
    pub is_child: bool,
    pub dietary_pref: Option<String>,
    pub allergies: Option<String>,
    pub dietary_notes: Option<String>,
    pub phone: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateGuestDietaryRequest {
    pub dietary_pref: Option<String>,
    pub allergies: Option<String>,
    pub dietary_notes: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct CreateHouseholdRequest {
    pub name: String,
    pub side: Option<String>,
    pub vip_tier: Option<String>,
    pub phone: Option<String>,
    #[serde(default)]
    pub needs_accommodation: bool,
    pub notes: Option<String>,
    #[serde(default)]
    pub guests: Vec<GuestInput>,
    #[serde(default)]
    pub invited_event_ids: Vec<String>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateHouseholdRequest {
    pub name: Option<String>,
    pub side: Option<String>,
    pub vip_tier: Option<String>,
    pub phone: Option<String>,
    pub needs_accommodation: Option<bool>,
    pub arrival_at: Option<String>,
    pub arrival_mode: Option<String>,
    pub arrival_notes: Option<String>,
    pub departure_at: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct SetInvitesRequest {
    pub event_ids: Vec<String>,
}

#[derive(Debug, Deserialize)]
pub struct HouseholdInvitesUpdate {
    pub household_id: String,
    pub event_ids: Vec<String>,
}

#[derive(Debug, Deserialize)]
pub struct BatchSetInvitesRequest {
    pub updates: Vec<HouseholdInvitesUpdate>,
}

#[derive(Debug, Serialize)]
pub struct BatchSetInvitesResponse {
    pub updated_households: usize,
    pub invites: std::collections::HashMap<String, Vec<String>>,
}

#[derive(Debug, Deserialize)]
pub struct GuestDietaryUpdate {
    pub guest_id: String,
    pub dietary_pref: Option<String>,
    pub allergies: Option<String>,
    pub dietary_notes: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct SaveHouseholdRequest {
    pub name: Option<String>,
    pub side: Option<String>,
    pub vip_tier: Option<String>,
    pub phone: Option<String>,
    pub needs_accommodation: Option<bool>,
    #[serde(default)]
    pub add_guests: Vec<GuestInput>,
    #[serde(default)]
    pub remove_guest_ids: Vec<String>,
    #[serde(default)]
    pub dietary_updates: Vec<GuestDietaryUpdate>,
}

#[derive(Debug, Serialize)]
pub struct SaveHouseholdResponse {
    pub household: Household,
    pub guests: Vec<Guest>,
    pub rsvps: Vec<Rsvp>,
}

#[derive(Debug, Deserialize)]
pub struct ImportHouseholdRow {
    pub household_name: String,
    pub guest_name: String,
    pub side: Option<String>,
    pub vip_tier: Option<String>,
    pub phone: Option<String>,
    #[serde(default)]
    pub is_child: bool,
    pub dietary_pref: Option<String>,
    pub allergies: Option<String>,
    pub dietary_notes: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct ImportGuestsRequest {
    pub rows: Vec<ImportHouseholdRow>,
    #[serde(default)]
    pub invite_event_ids: Vec<String>,
}

#[derive(Debug, Serialize)]
pub struct ImportGuestsResponse {
    pub households_created: usize,
    pub households_merged: usize,
    pub guests_created: usize,
    pub guests_skipped: usize,
}

#[derive(Debug, Clone, Serialize, Deserialize, FromRow)]
pub struct Room {
    pub id: String,
    pub wedding_id: String,
    pub hotel_name: String,
    pub room_number: String,
    pub room_type: String,
    pub capacity: i64,
    pub check_in: Option<String>,
    pub check_out: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct RoomDetail {
    #[serde(flatten)]
    pub room: Room,
    pub assigned_household_ids: Vec<String>,
    pub assigned_guest_count: i64,
}

#[derive(Debug, Deserialize)]
pub struct CreateRoomRequest {
    pub hotel_name: String,
    pub room_number: String,
    pub room_type: Option<String>,
    pub capacity: Option<i64>,
    pub check_in: Option<String>,
    pub check_out: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct SetRoomAssignmentsRequest {
    pub household_ids: Vec<String>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateHouseholdCheckInRequest {
    pub checked_in: bool,
    pub check_in_notes: Option<String>,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct DietaryCounts {
    pub vegetarian: i64,
    pub jain: i64,
    pub vegan: i64,
    pub eggetarian: i64,
    pub non_veg: i64,
    pub other: i64,
    pub unspecified: i64,
}

#[derive(Debug, Serialize)]
pub struct AllergyCount {
    pub allergen: String,
    pub count: i64,
    pub guest_names: Vec<String>,
}

#[derive(Debug, Serialize)]
pub struct FlaggedCateringGuest {
    pub guest_id: String,
    pub guest_name: String,
    pub household_name: String,
    pub is_child: i64,
    pub dietary_pref: String,
    pub allergies: Option<String>,
    pub dietary_notes: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct EventCateringSummary {
    pub event_id: String,
    pub event_name: String,
    pub category: String,
    pub starts_at: Option<String>,
    pub venue_name: Option<String>,
    pub invited_guests: i64,
    pub attending: i64,
    pub attending_adults: i64,
    pub attending_kids: i64,
    pub pending: i64,
    pub declined: i64,
    pub dietary: DietaryCounts,
    pub pending_dietary: DietaryCounts,
    pub allergy_guest_count: i64,
    pub allergy_breakdown: Vec<AllergyCount>,
    pub flagged_guests: Vec<FlaggedCateringGuest>,
}

#[derive(Debug, Serialize)]
pub struct WeddingCateringReport {
    pub events: Vec<EventCateringSummary>,
}

#[derive(Debug, Serialize)]
pub struct EventHeadcount {
    pub event_id: String,
    pub event_name: String,
    pub category: String,
    pub starts_at: Option<String>,
    pub invited_households: i64,
    pub invited_guests: i64,
    pub attending: i64,
    pub attending_adults: i64,
    pub attending_kids: i64,
    pub declined: i64,
    pub pending: i64,
    pub dietary: DietaryCounts,
    pub allergy_count: i64,
}

#[derive(Debug, Serialize)]
pub struct SideBreakdown {
    pub side: String,
    pub households: i64,
    pub guests: i64,
}

#[derive(Debug, Serialize)]
pub struct WeddingSummary {
    pub total_households: i64,
    pub total_guests: i64,
    pub accommodation_needed_households: i64,
    pub total_rooms: i64,
    pub total_room_capacity: i64,
    pub assigned_guests_in_rooms: i64,
    pub side_breakdown: Vec<SideBreakdown>,
    pub events: Vec<EventHeadcount>,
}

#[derive(Debug, Serialize)]
pub struct PublicRsvpView {
    pub wedding_title: String,
    pub wedding_city: Option<String>,
    pub wedding_start_date: Option<String>,
    pub wedding_end_date: Option<String>,
    pub culture_template: String,
    pub household: Household,
    pub guests: Vec<Guest>,
    pub invited_events: Vec<WeddingEvent>,
    pub rsvps: Vec<Rsvp>,
}

#[derive(Debug, Deserialize)]
pub struct PublicRsvpItem {
    pub event_id: String,
    pub guest_id: String,
    pub status: String,
}

#[derive(Debug, Deserialize)]
pub struct PublicGuestDietary {
    pub guest_id: String,
    pub dietary_pref: Option<String>,
    pub allergies: Option<String>,
    pub dietary_notes: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct SubmitPublicRsvpRequest {
    pub rsvps: Vec<PublicRsvpItem>,
    #[serde(default)]
    pub guest_dietary: Vec<PublicGuestDietary>,
    pub needs_accommodation: Option<bool>,
    pub arrival_at: Option<String>,
    pub arrival_mode: Option<String>,
    pub arrival_notes: Option<String>,
    pub departure_at: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct WhatsAppStatus {
    pub configured: bool,
    pub template_name: String,
    pub template_lang: String,
    pub graph_api_version: String,
    pub public_rsvp_base_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, sqlx::FromRow)]
pub struct WhatsAppMessageRecord {
    pub id: String,
    pub wedding_id: String,
    pub household_id: String,
    pub phone_e164: String,
    pub template_name: String,
    pub wa_message_id: Option<String>,
    pub status: String,
    pub error_message: Option<String>,
    pub sent_at: String,
}

#[derive(Debug, Default, Deserialize)]
pub struct BroadcastWhatsAppRequest {
    pub household_ids: Option<Vec<String>>,
}

#[derive(Debug, Serialize)]
pub struct BroadcastWhatsAppResult {
    pub sent: usize,
    pub failed: usize,
    pub skipped: usize,
    pub results: Vec<WhatsAppMessageRecord>,
}
