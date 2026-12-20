# Baraat

Baraat is a web application for planning South Asian weddings (*shaadis*), built around multi-event schedules, household-first guest management, zero-login WhatsApp-friendly RSVPs, dietary & catering reports, ritual/*samagri* checklists, and hospitality room allocation.

## Features

- **Modular Cultural Templates (10 packs):** Seed events and ritual/*samagri* checklists for `punjabi_sikh`, `punjabi_hindu`, `gujarati`, `bengali`, `tamil`, `marwari`, `south_indian`, `nikah`, `hindu_classic`, or `custom` — and compose multiple packs for fusion weddings.
- **Household-First Guest CRM:** Invite families per event (`event_invites`), collect RSVPs per individual guest (`rsvps`), track VIP tiers/sides/arrival details, and enforce automatic deduplication by household name, guest name, and normalized phone number.
- **Spreadsheet Guest Import:** Import CSV and `.xlsx` files client-side (parsed with `read-excel-file`). Sample fixtures covering standard, messy, headerless, and multi-sheet spreadsheets live in [`test-data/guest-import/`](test-data/guest-import/).
- **Zero-Login Guest RSVPs & WhatsApp:** Every household receives an unguessable `/rsvp/:token` link shareable via WhatsApp. Optionally configure Meta's WhatsApp Cloud API to send templated invites and broadcasts and track delivery logs.
- **Dietary Preferences & Catering Reports:** Structured per-guest dietary preferences (`vegetarian`, `jain`, `vegan`, `eggetarian`, `non_veg`, `other`, `unspecified`) and allergies, rolled up into per-event catering reports.
- **Ritual & *Samagri* Checklists:** Track tasks by event, category (`ritual`, `samagri`, `attire`, `gifting`, `logistics`, `vendor`, `other`), and side (`bride`, `groom`, `shared`).
- **Hospitality Room Allocation:** Manage hotel rooms and assign households to rooms.

## Tech Stack

| Layer | Stack |
|---|---|
| Backend | Rust, Actix Web 4, SQLx 0.8 (SQLite), Argon2, JWT (`jsonwebtoken`), `reqwest` |
| Frontend | React 19, TypeScript, Vite 6, TanStack Router, Tailwind CSS v4, `read-excel-file`, `lucide-react` |

## Prerequisites

- [Rust](https://rustup.rs/) toolchain (edition 2021)
- [Node.js](https://nodejs.org/) & `npm`

## Quick Start

Start the backend and frontend in separate terminals:

```bash
# Terminal 1 — Backend API (http://localhost:8080)
cd backend
cargo run

# Terminal 2 — Frontend (http://localhost:5173)
cd frontend
npm run dev
```

The Vite dev server proxies `/api` requests to `http://localhost:8080`. SQLite migrations (`backend/migrations/0001`–`0007`) run automatically on startup.

## Configuration

The backend loads environment variables from a `.env` file via `dotenvy` (see [`backend/src/config.rs`](backend/src/config.rs)).

| Variable | Default | Description |
|---|---|---|
| `DATABASE_URL` | `sqlite:baraat.db?mode=rwc` | SQLite connection URL |
| `JWT_SECRET` | dev fallback (warns in logs) | Secret used to sign organizer JWTs — **set this in production** |
| `PORT` | `8080` | Backend HTTP port |
| `FRONTEND_ORIGIN` | `http://localhost:5173` | Allowed CORS origin (also allows `http://127.0.0.1:5173`) |
| `WHATSAPP_ACCESS_TOKEN` | *(unset)* | Optional Meta WhatsApp Cloud API bearer token |
| `WHATSAPP_PHONE_NUMBER_ID` | *(unset)* | Optional Meta WhatsApp Business phone number ID |
| `WHATSAPP_GRAPH_API_VERSION` | `v21.0` | Meta Graph API version |
| `WHATSAPP_INVITE_TEMPLATE_NAME` | `wedding_invite` | Approved WhatsApp message template name |
| `WHATSAPP_INVITE_TEMPLATE_LANG` | `en_US` | WhatsApp template language code |
| `PUBLIC_RSVP_BASE_URL` | `FRONTEND_ORIGIN` | Base URL used when building guest `/rsvp/:token` links |

WhatsApp Cloud API features activate only when both `WHATSAPP_ACCESS_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` are set.

## Verification

```bash
# Backend integration tests (uses in-memory SQLite)
cd backend && cargo test

# Frontend type-check & production build
cd frontend && npm run build
```

## Sample Guest Import Data

Try out the spreadsheet importer in the **Guests & RSVPs** tab using the fixtures in [`test-data/guest-import/`](test-data/guest-import/):

- `guests-standard.csv` — clean headers
- `guests-messy-headers.csv` — alternate/messy column names
- `guests-no-headers.csv` — headerless CSV
- `guests-simple.xlsx` — single-sheet Excel workbook
- `guests-multi-sheet.xlsx` — multi-sheet Excel workbook

## Repository Structure

```text
baraat/
├── README.md
├── docs/
│   ├── architecture.md          # System architecture, ER diagram, templates & API surface
│   └── problem-space.md         # Domain exploration & MVP wedges
├── backend/                     # Rust + Actix Web + SQLx API
│   ├── migrations/              # Embedded SQLite migrations (0001–0007)
│   ├── src/                     # App modules, templates, dietary, WhatsApp & routes
│   └── tests/                   # End-to-end API integration tests
├── frontend/                    # React + Vite + TanStack Router + Tailwind v4 UI
│   └── src/                     # Components, lib helpers & file-based routes
└── test-data/
    └── guest-import/            # Sample CSV & XLSX guest import fixtures
```

## Documentation

- [System Architecture (`docs/architecture.md`)](docs/architecture.md) — architecture diagram, cultural templates, data model, API surface, and roadmap.
- [Domain & Problem Space (`docs/problem-space.md`)](docs/problem-space.md) — South Asian wedding planning challenges and product wedges.
