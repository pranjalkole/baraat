export interface PublicUser {
  id: string
  email: string
  name: string
  created_at: string
}

export interface AuthResponse {
  token: string
  user: PublicUser
}

export interface EventTemplate {
  name: string
  category: string
  description: string
  typical_dress_code: string
  default_duration_hours: number
  ritual_tags: string[]
  sort_order: number
}

export type ChecklistCategory =
  | 'ritual'
  | 'samagri'
  | 'attire'
  | 'gifting'
  | 'logistics'
  | 'vendor'
  | 'other'

export type ChecklistSide = 'bride' | 'groom' | 'shared'

export interface ChecklistItemTemplate {
  title: string
  category: ChecklistCategory
  side: ChecklistSide
  event_name: string | null
  notes: string | null
  sort_order: number
}

export interface ChecklistItem {
  id: string
  wedding_id: string
  event_id: string | null
  title: string
  category: ChecklistCategory
  side: ChecklistSide
  assigned_to: string | null
  notes: string | null
  is_completed: number
  source_template: string | null
  sort_order: number
  created_at: string
}

export interface CulturalTemplate {
  id: string
  name: string
  region_or_tradition: string
  description: string
  events: EventTemplate[]
  checklist: ChecklistItemTemplate[]
}

export interface Wedding {
  id: string
  owner_id: string
  title: string
  slug: string
  culture_template: string
  start_date: string | null
  end_date: string | null
  city: string | null
  created_at: string
}

export interface WeddingEvent {
  id: string
  wedding_id: string
  name: string
  category: 'pre_wedding' | 'ceremony' | 'reception' | 'other'
  description: string | null
  starts_at: string | null
  ends_at: string | null
  venue_name: string | null
  venue_address: string | null
  venue_map_url: string | null
  dress_code: string | null
  metadata_json: string
  sort_order: number
}

export type DietaryPref =
  | 'unspecified'
  | 'vegetarian'
  | 'jain'
  | 'vegan'
  | 'eggetarian'
  | 'non_veg'
  | 'other'

export interface DietaryCounts {
  vegetarian: number
  jain: number
  vegan: number
  eggetarian: number
  non_veg: number
  other: number
  unspecified: number
}

export interface AllergyCount {
  allergen: string
  count: number
  guest_names: string[]
}

export interface FlaggedCateringGuest {
  guest_id: string
  guest_name: string
  household_name: string
  is_child: number
  dietary_pref: DietaryPref
  allergies: string | null
  dietary_notes: string | null
}

export interface EventCateringSummary {
  event_id: string
  event_name: string
  category: string
  starts_at: string | null
  venue_name: string | null
  invited_guests: number
  attending: number
  attending_adults: number
  attending_kids: number
  pending: number
  declined: number
  dietary: DietaryCounts
  pending_dietary: DietaryCounts
  allergy_guest_count: number
  allergy_breakdown: AllergyCount[]
  flagged_guests: FlaggedCateringGuest[]
}

export interface WeddingCateringReport {
  events: EventCateringSummary[]
}

export interface Guest {
  id: string
  household_id: string
  full_name: string
  is_child: number
  dietary_pref: DietaryPref
  allergies: string | null
  dietary_notes: string | null
  phone: string | null
}

export interface Rsvp {
  event_id: string
  guest_id: string
  status: 'pending' | 'attending' | 'declined'
  updated_at: string
}

export interface Household {
  id: string
  wedding_id: string
  name: string
  side: 'bride' | 'groom' | 'mutual'
  vip_tier: 'vip' | 'family' | 'standard'
  phone: string | null
  rsvp_token: string
  needs_accommodation: number
  arrival_at: string | null
  arrival_mode: string | null
  arrival_notes: string | null
  departure_at: string | null
  notes: string | null
  checked_in_at: string | null
  check_in_notes: string | null
  created_at: string
}

export interface HouseholdDetail extends Household {
  guests: Guest[]
  invited_event_ids: string[]
  rsvps: Rsvp[]
}

export interface RoomDetail {
  id: string
  wedding_id: string
  hotel_name: string
  room_number: string
  room_type: string
  capacity: number
  check_in: string | null
  check_out: string | null
  notes: string | null
  assigned_household_ids: string[]
  assigned_guest_count: number
}

export interface EventHeadcount {
  event_id: string
  event_name: string
  category: string
  starts_at: string | null
  invited_households: number
  invited_guests: number
  attending: number
  attending_adults: number
  attending_kids: number
  declined: number
  pending: number
  dietary: DietaryCounts
  allergy_count: number
}

export interface SideBreakdown {
  side: string
  households: number
  guests: number
}

export interface WeddingSummary {
  total_households: number
  total_guests: number
  accommodation_needed_households: number
  total_rooms: number
  total_room_capacity: number
  assigned_guests_in_rooms: number
  side_breakdown: SideBreakdown[]
  events: EventHeadcount[]
}

export interface PublicRsvpView {
  wedding_title: string
  wedding_city: string | null
  wedding_start_date: string | null
  wedding_end_date: string | null
  culture_template: string
  household: Household
  guests: Guest[]
  invited_events: WeddingEvent[]
  rsvps: Rsvp[]
}

export interface WhatsAppStatus {
  configured: boolean
  template_name: string
  template_lang: string
  graph_api_version: string
  public_rsvp_base_url: string
}

export interface WhatsAppMessageRecord {
  id: string
  wedding_id: string
  household_id: string
  phone_e164: string
  template_name: string
  wa_message_id: string | null
  status: 'sent' | 'failed'
  error_message: string | null
  sent_at: string
}

export interface WhatsAppBroadcastResult {
  sent: number
  failed: number
  skipped: number
  results: WhatsAppMessageRecord[]
}

export interface ImportGuestsResponse {
  households_created: number
  households_merged: number
  guests_created: number
  guests_skipped: number
}

export interface HouseholdInvitesUpdate {
  household_id: string
  event_ids: string[]
}

export interface BatchSetInvitesResponse {
  updated_households: number
  invites: Record<string, string[]>
}

export interface SaveHouseholdResponse {
  household: Household
  guests: Guest[]
  rsvps: Rsvp[]
}
