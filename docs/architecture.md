# Baraat — System Architecture

Baraat is a web application for organizing South Asian weddings (*shaadis*), built around multi-event, household-first guest management, zero-login WhatsApp-friendly RSVPs, optional Meta WhatsApp Cloud API broadcasts, dietary & catering reporting, ritual/*samagri* checklists, hospitality logistics, and a modular cultural event template system.

---

## High-Level Architecture

```mermaid
flowchart LR
    subgraph Client["Frontend (Vite + React 19 + TanStack Router + Tailwind v4)"]
        Org["Organizer Workspace\n/weddings/$weddingId/*\n(Overview, Events, Checklists,\nGuests & RSVPs, Catering, Hospitality)"]
        Guest["Public Guest RSVP\n/rsvp/$token"]
    end

    subgraph API["Backend (Rust + Actix Web 4)"]
        Router["REST Scope (/api/*)"]
        Auth["JWT Auth Extractor\n(argon2 + jsonwebtoken)"]
        Tpl["Cultural Template Registry\n(10 packs: events + checklists)"]
        Handlers["Domain Route Handlers"]
        WA["WhatsApp Client\n(reqwest → Graph API)"]
    end

    subgraph Storage["Database"]
        DB[("SQLite (sqlx)\nbaraat.db")]
    end

    Meta["Meta WhatsApp\nCloud API"]

    Org -- "Bearer JWT\n(Vite proxy /api -> :8080)" --> Router
    Guest -- "Unguessable Household Token" --> Router
    Router --> Auth --> Handlers
    Handlers --> Tpl
    Handlers --> DB
    Handlers --> WA --> Meta
```

### AWS EC2 Production Topology

In production on **AWS EC2 (`t3.micro`, Amazon Linux, `ap-south-1`)**, Nginx serves the compiled React SPA and reverse-proxies `/api/` to the Rust release binary managed by `systemd`:

```mermaid
flowchart LR
    Browser["Browser / Guest Mobile"]
    Tunnel["HTTPS / Optional ngrok\n(port 80)"]
    Nginx["Nginx\n(deploy/nginx.conf)"]
    Static["Static SPA\n/var/www/baraat\n(frontend/dist)"]
    API["baraat-backend\n(systemd · 127.0.0.1:8080)"]
    DB[("SQLite\nbaraat.db")]

    Browser --> Tunnel --> Nginx
    Nginx -- "/*" --> Static
    Nginx -- "/api/*" --> API --> DB
```

---

## Tech Stack

| Layer | Technology | Rationale |
|---|---|---|
| Backend | **Rust + Actix Web 4** | Fast, memory-safe, strongly typed REST API |
| Database | **SQLite via SQLx (`0.8`)** | Zero-setup local development with embedded migrations (`0001`–`0008`); standard SQL types (`TEXT` UUIDs, ISO-8601 timestamps) make future PostgreSQL migration straightforward |
| Auth | **Argon2 + JWT (`jsonwebtoken`)** | Multi-account organizer auth; public guest RSVP routes stay zero-login via per-household tokens |
| HTTP Client | **`reqwest` (`rustls-tls`)** | Sends templated WhatsApp invites and broadcasts via Meta's Graph API |
| Frontend | **Vite + TypeScript + React 19** | Fast dev server and type-safe UI |
| Routing | **TanStack Router** (file-based plugin) | Type-safe route params (`$weddingId`, `$token`) and auto code-splitting |
| Styling | **Tailwind CSS v4** (`@tailwindcss/vite`) | Zero-config Vite integration with custom saffron/maroon theme tokens |
| PWA & Offline | **`vite-plugin-pwa` (Workbox) + IndexedDB** | Installable app-shell precaching, snapshot storage, and delta-based offline sync for hospitality check-in desks |
| Spreadsheet Import | **`read-excel-file`** | Client-side `.xlsx` parsing alongside CSV import before posting to `POST /api/weddings/{id}/guests/import` |

---

## Modular Cultural Template System

Shaadi traditions vary widely across communities and fusion weddings. Rather than hardcoding event names or checklist items in the database schema, queries, or UI:

1. **Generic `wedding_events` table** stores any event with:
   - `category`: universal lifecycle bucket (`pre_wedding`, `ceremony`, `reception`, `other`).
   - `metadata_json`: extensible JSON object holding culture-specific tags (e.g., `source_template`, `ritual_tags`, `default_duration_hours`).
2. **Generic `checklist_items` table** stores ritual and *samagri* tasks linked to a wedding (and optionally a `wedding_events` row), categorized by `ritual`, `samagri`, `attire`, `gifting`, `logistics`, `vendor`, or `other`, and tagged by `side` (`bride`, `groom`, `shared`).
3. **Backend template registry** (`backend/src/templates.rs`) defines 10 reusable `CulturalTemplate` packs, each with `events: Vec<EventTemplate>` and `checklist: Vec<ChecklistItemTemplate>`:
   - `punjabi_sikh` — Punjabi Sikh Wedding (Anand Karaj) (Roka / Kurmai, Mehendi, Maiyan / Haldi, Sangeet / Jaggo, Chooda & Kalire, Baraat & Milni, Anand Karaj, Doli & Reception)
   - `punjabi_hindu` — Punjabi Hindu Wedding (Roka / Engagement, Mehendi, Haldi / Maiyan, Sangeet / Jaggo, Chooda & Kalire, Baraat & Milni, Jaimala & Pheras, Vidaai & Reception)
   - `gujarati` — Gujarati Wedding (Chandlo Matli & Gol Dhana, Griha Shanti, Mameru / Mosalu, Mehendi, Pithi, Garba & Raas / Sangeet, Jaan Aagman & Ponkvu, Hast Melap & Mangal Pheras, Reception & Vidaai)
   - `bengali` — Bengali Wedding (Ashirbaad, Aiburobhaat, Dodhi Mongol & Gaye Holud, Biye & Shubho Drishti, Bidaai & Bodhu Boron, Bou Bhaat / Reception)
   - `tamil` — Tamil Wedding (Nichayathartham, Sumangali Prarthanai & Panda Kaal, Vratham & Kashi Yatra, Oonjal & Maalai Maatral, Muhurtham (Thaali & Saptapadi), Kalyana Virundhu, Reception & Maruveedu)
   - `marwari` — Marwari Wedding (Vinayak Sthapana & Mudda Tikka, Bhaat / Mayra, Mehendi & Sangeet, Pithi Dastoor, Nikaasi & Toran Marna, Jaimala & Pheras, Vidaai & Pag Phera)
   - `south_indian` — South Indian Wedding (Nichayathartham, Mehendi & Sangeet, Vratham / Nalangu, Kashi Yatra & Oonjal, Muhurtham, Sadya Lunch, Reception)
   - `nikah` — Nikah & Walima (Dholki, Mayun / Haldi, Mehendi, Nikah & Khutbah, Rukhsati, Walima)
   - `hindu_classic` — Classic Hindu Wedding (Haldi, Mehendi, Sangeet, Baraat & Varmala, Pheras, Reception)
   - `custom` — Blank / Custom (empty schedule for fully custom/interfaith weddings)
4. **Composable / Fusion Support:**
   - When creating a wedding (`POST /api/weddings`), organizers choose a template to seed initial events and checklist items.
   - Organizers can also append another cultural pack later via `POST /api/weddings/{id}/events/apply-template` and `POST /api/weddings/{id}/checklists/apply-template` (duplicate entries are skipped).
   - Adding a new culture only requires adding a `CulturalTemplate` entry in `backend/src/templates.rs` — zero schema migrations or frontend changes needed.

---

## Data Model

```mermaid
erDiagram
    USERS ||--o{ WEDDINGS : owns
    WEDDINGS ||--o{ WEDDING_EVENTS : has
    WEDDINGS ||--o{ CHECKLIST_ITEMS : tracks
    WEDDINGS ||--o{ HOUSEHOLDS : invites
    WEDDINGS ||--o{ ROOMS : allocates
    WEDDINGS ||--o{ WHATSAPP_MESSAGES : logs
    WEDDING_EVENTS ||--o{ CHECKLIST_ITEMS : links_optional
    HOUSEHOLDS ||--o{ GUESTS : contains
    HOUSEHOLDS ||--o{ WHATSAPP_MESSAGES : receives
    WEDDING_EVENTS }o--o{ HOUSEHOLDS : event_invites
    WEDDING_EVENTS }o--o{ GUESTS : rsvps
    ROOMS }o--o{ HOUSEHOLDS : room_assignments
```

### Key Migrations & Design Decisions
- **Household-first CRM (`0001_init.sql`):** Invitations are sent per household (`event_invites`), matching how South Asian weddings actually work (*"Sharma Family"*), while RSVPs are tracked per individual guest (`rsvps`) so caterer headcounts and kids/adults splits stay accurate.
- **Wedding date ranges (`0002_wedding_date_range.sql`):** Replaces `weddings.primary_date` with nullable `start_date` and `end_date` columns for multi-day celebrations.
- **WhatsApp message log (`0003_whatsapp_messages.sql`):** Records outbound Meta Cloud API invite sends and failures per wedding and household (`whatsapp_messages`).
- **Deduplication & uniqueness (`0004_dedupe_households_guests.sql`, `0005_dedupe_households_phone.sql`):** Merges duplicate records and enforces unique indexes on case-insensitive household name per wedding, case-insensitive guest name per household, and normalized non-empty phone number per wedding.
- **Structured dietary tracking (`0006_guest_dietary_preferences.sql`):** Adds `guests.dietary_pref` (`unspecified`, `vegetarian`, `jain`, `vegan`, `eggetarian`, `non_veg`, `other`) and `guests.allergies`, with alias normalization in `backend/src/dietary.rs` (strict on API writes, lenient on spreadsheet import).
- **Ritual & *samagri* checklists (`0007_ritual_checklists.sql`):** Adds `checklist_items` with optional `event_id` FK (`ON DELETE SET NULL`), category/side checks, completion state, and `source_template` attribution.
- **Day-of household check-in (`0008_household_checkin.sql`):** Adds nullable `checked_in_at` and `check_in_notes` columns to `households` for check-in desk tracking online and offline (see [`docs/offline-pwa.md`](offline-pwa.md)).
- **Zero-login guest flow:** Every household gets an unguessable `rsvp_token` used in `/rsvp/:token` and shared directly through WhatsApp (`https://wa.me/...` or optional Cloud API templates).
- **Cascade integrity:** `PRAGMA foreign_keys = ON` is enabled on every SQLite connection pool startup.

---

## API Surface

| Area | Endpoints | Auth |
|---|---|---|
| Health & Templates | `GET /api/health`, `GET /api/templates` | Public |
| Auth | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me` | Public / JWT |
| Weddings & Reports | `GET/POST /api/weddings`, `GET/DELETE /api/weddings/{id}`, `GET /api/weddings/{id}/summary`, `GET /api/weddings/{id}/catering` | JWT (owner-scoped) |
| Events | `GET/POST /api/weddings/{id}/events`, `PUT/DELETE /api/weddings/{id}/events/{eid}`, `POST /api/weddings/{id}/events/apply-template` | JWT (owner-scoped) |
| Checklists | `GET/POST /api/weddings/{id}/checklists`, `PUT/DELETE /api/weddings/{id}/checklists/{item_id}`, `POST /api/weddings/{id}/checklists/apply-template` | JWT (owner-scoped) |
| Households & Guests | `GET/POST /api/weddings/{id}/households`, `PUT/DELETE /api/weddings/{id}/households/{hid}`, `POST .../invites`, `PUT /api/weddings/{id}/guests/{gid}/dietary`, `POST /api/weddings/{id}/guests/import` | JWT (owner-scoped) |
| Hospitality | `GET/POST /api/weddings/{id}/rooms`, `PUT .../assignments`, `DELETE .../rooms/{rid}`, `PATCH /api/weddings/{id}/households/{hid}/check-in` | JWT (owner-scoped) |
| WhatsApp | `GET /api/whatsapp/status`, `GET /api/weddings/{id}/whatsapp/messages`, `POST /api/weddings/{id}/households/{hid}/whatsapp/send`, `POST /api/weddings/{id}/whatsapp/broadcast` | JWT (owner-scoped) |
| Public RSVP | `GET/PUT /api/public/rsvp/{token}` | Household token |

---

## Directory Layout

```text
baraat/
├── README.md                    # Setup, env vars, and quick start
├── docs/
│   ├── problem-space.md         # Domain exploration & MVP wedges
│   ├── architecture.md          # This document
│   └── offline-pwa.md           # PWA offline support & day-of check-in guide
├── test-data/
│   └── guest-import/            # Sample CSV & XLSX fixtures for guest import
├── backend/                     # Rust + Actix Web + SQLx
│   ├── migrations/
│   │   ├── 0001_init.sql
│   │   ├── 0002_wedding_date_range.sql
│   │   ├── 0003_whatsapp_messages.sql
│   │   ├── 0004_dedupe_households_guests.sql
│   │   ├── 0005_dedupe_households_phone.sql
│   │   ├── 0006_guest_dietary_preferences.sql
│   │   ├── 0007_ritual_checklists.sql
│   │   └── 0008_household_checkin.sql
│   ├── src/
│   │   ├── lib.rs               # App factory & DB init (shared with tests)
│   │   ├── main.rs              # HTTP server bootstrap & CORS
│   │   ├── config.rs            # Env configuration (core + WhatsApp)
│   │   ├── error.rs             # Unified JSON error responses
│   │   ├── auth.rs              # Argon2 + JWT extractor
│   │   ├── dietary.rs           # Dietary & allergy normalization helpers
│   │   ├── templates.rs         # Modular cultural event & checklist templates
│   │   ├── whatsapp.rs          # Meta WhatsApp Cloud API client
│   │   ├── models.rs            # DTOs & DB row structs
│   │   └── routes/              # Feature route handlers (9 modules)
│   └── tests/api_tests.rs       # End-to-end integration tests (in-memory SQLite)
└── frontend/                    # Vite + TS + TanStack Router + React + Tailwind v4
    ├── public/                  # Branded PWA icons & favicon.svg
    └── src/
        ├── components/          # ConfirmDialog, EditHouseholdDialog, GuestDietaryEditor, GuestImportPanel, OfflineStatusBanner, PwaPrompt
        ├── lib/                 # api.ts, auth.ts, dates.ts, dietary.ts, offlineDb.ts, offlineSync.ts, spreadsheetImport.ts, types.ts, useOnlineStatus.ts
        └── routes/
            ├── __root.tsx
            ├── index.tsx
            ├── login.tsx
            ├── rsvp.$token.tsx
            └── weddings.$weddingId/
                ├── route.tsx        # Workspace layout, tab nav & offline banner
                ├── index.tsx        # Overview
                ├── events.tsx       # Events & template applicator
                ├── checklists.tsx   # Ritual & samagri checklists
                ├── guests.tsx       # Households, RSVPs, import & WhatsApp
                ├── catering.tsx     # Dietary & allergy catering report
                └── hospitality.tsx  # Rooms, assignments, day-of check-in & offline cache
```

---

## Configuration & Local Development

The backend loads `.env` via `dotenvy` (`backend/src/config.rs`). Core variables are `DATABASE_URL`, `JWT_SECRET`, `PORT`, and `FRONTEND_ORIGIN`. Optional Meta WhatsApp Cloud API variables are `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_GRAPH_API_VERSION`, `WHATSAPP_INVITE_TEMPLATE_NAME`, `WHATSAPP_INVITE_TEMPLATE_LANG`, and `PUBLIC_RSVP_BASE_URL`. See [README.md](../README.md#configuration) for defaults and descriptions.

```bash
# Terminal 1 — Backend API (http://localhost:8080)
cd backend
cargo run

# Terminal 2 — Frontend (http://localhost:5173)
cd frontend
npm run dev
```

### Verification Commands

```bash
# Backend integration tests
cd backend && cargo test

# Frontend type-check & production build
cd frontend && npm run build
```

---

## Phase 2 Roadmap

- **Two-family budget & vendor management** (event-wise & side-wise splits, per-plate catering calculators, milestone payment logs).
- **Household-linked duty rosters** (linking checklist `assigned_to` assignments directly to `households` — ritual & *samagri* checklists are already implemented).
- **Digital *shagun* / gifting ledger** mapped by household and event.

*(Implemented: **PWA offline support & day-of hospitality check-in** — see [`docs/offline-pwa.md`](offline-pwa.md).)*
