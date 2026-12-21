# Baraat

Baraat is a web application for planning South Asian weddings (*shaadis*), built around multi-event schedules, household-first guest management, zero-login WhatsApp-friendly RSVPs, dietary & catering reports, ritual/*samagri* checklists, and hospitality room allocation.

## Why Winter *Shaadi* Season?

Peak South Asian wedding season runs through **winter (November–February)**. Families and planners have to juggle 4–8 multi-day events, hundreds of guests invited by household, winter fog/flight arrival delays, heated hotel room blocks, warm evening catering/dietary needs (Jain, Veg, Vegan, Eggetarian, Non-Veg, allergies), and older relatives who coordinate exclusively on WhatsApp. Baraat replaces chaotic spreadsheets with a single calm workspace and automatically highlights **Winter *Shaadi* Logistics** whenever a wedding's dates fall in Nov–Feb.

## Features

- **Modular Cultural Templates (10 packs):** Seed events and ritual/*samagri* checklists for `punjabi_sikh`, `punjabi_hindu`, `gujarati`, `bengali`, `tamil`, `marwari`, `south_indian`, `nikah`, `hindu_classic`, or `custom` — and compose multiple packs for fusion weddings.
- **Household-First Guest CRM:** Invite families per event (`event_invites`), collect RSVPs per individual guest (`rsvps`), track VIP tiers/sides/arrival details, and enforce automatic deduplication by household name, guest name, and normalized phone number.
- **Spreadsheet Guest Import:** Import CSV and `.xlsx` files client-side (parsed with `read-excel-file`). Sample fixtures covering standard, messy, headerless, and multi-sheet spreadsheets live in [`test-data/guest-import/`](test-data/guest-import/).
- **Zero-Login Guest RSVPs & WhatsApp:** Every household receives an unguessable `/rsvp/:token` link shareable via WhatsApp. Optionally configure Meta's WhatsApp Cloud API to send templated invites and broadcasts and track delivery logs.
- **Dietary Preferences & Catering Reports:** Structured per-guest dietary preferences (`vegetarian`, `jain`, `vegan`, `eggetarian`, `non_veg`, `other`, `unspecified`) and allergies, rolled up into per-event catering reports.
- **Ritual & *Samagri* Checklists:** Track tasks by event, category (`ritual`, `samagri`, `attire`, `gifting`, `logistics`, `vendor`, `other`), and side (`bride`, `groom`, `shared`).
- **Hospitality Room Allocation & Day-Of Check-In:** Manage hotel rooms, assign households to rooms, search arrivals quickly, and check families in at the hospitality desk.
- **Offline PWA Support:** Installable Progressive Web App with Workbox app-shell precaching, IndexedDB snapshots, and delta-based background sync so hospitality check-in desks keep working at low-connectivity venues (see [`docs/offline-pwa.md`](docs/offline-pwa.md)).

## Tech Stack

| Layer | Stack |
|---|---|
| Backend | Rust, Actix Web 4, SQLx 0.8 (SQLite), Argon2, JWT (`jsonwebtoken`), `reqwest` |
| Frontend | React 19, TypeScript, Vite 6, TanStack Router, Tailwind CSS v4, `vite-plugin-pwa` (Workbox), IndexedDB, `read-excel-file`, `lucide-react` |

## Prerequisites

- [Rust](https://rustup.rs/) toolchain (edition 2021)
- [Node.js](https://nodejs.org/) (`>= 20`) & `npm`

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

The Vite dev server proxies `/api` requests to `http://localhost:8080`. SQLite migrations (`backend/migrations/0001`–`0008`) run automatically on startup.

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

## AWS EC2 Deployment (Nginx + systemd)

Baraat is sized for a single **AWS EC2 `t3.micro` (Free Tier)** instance running **Amazon Linux** in **`ap-south-1` (Mumbai)** — keeping latency low for users in India while keeping memory footprint minimal (compiled Rust binary + SQLite + static React bundle).

Deployment artifacts live in [`deploy/`](deploy/):

- [`deploy/nginx.conf`](deploy/nginx.conf) — serves the built SPA from `/var/www/baraat` with `try_files` fallback, `no-cache` headers for Service Worker & manifest files, and reverse-proxies `/api/` to `http://127.0.0.1:8080`.
- [`deploy/baraat.service`](deploy/baraat.service) — `systemd` unit managing the compiled Rust release binary.

Build the frontend bundle locally and upload it to `/var/www/baraat` — Nginx serves the static files directly, so Node.js is not required on the EC2 instance (avoiding `@tailwindcss/oxide` native binding / `glibc` issues on Amazon Linux and keeping `t3.micro` memory usage minimal).

```bash
# On your local machine — build frontend static bundle
cd frontend && npm ci && npm run build

# Upload dist/ to EC2 (replace <key.pem> and <ec2-host>)
scp -i <key.pem> -r dist/* ec2-user@<ec2-host>:/tmp/baraat-dist/
# Or with rsync (recommended for repeat deploys):
# rsync -avz --delete -e "ssh -i <key.pem>" dist/ ec2-user@<ec2-host>:/tmp/baraat-dist/

# On EC2 — replace /var/www/baraat cleanly (removes stale hashed assets)
sudo mkdir -p /var/www/baraat
sudo rm -rf /var/www/baraat/*
sudo mv /tmp/baraat-dist/* /var/www/baraat/
sudo rmdir /tmp/baraat-dist

# On EC2 — build backend release binary
cd /opt/baraat/backend && cargo build --release

# Install systemd unit & Nginx config
sudo cp ../deploy/baraat.service /etc/systemd/system/baraat.service
sudo cp ../deploy/nginx.conf /etc/nginx/conf.d/baraat.conf
sudo systemctl enable --now baraat
sudo nginx -t && sudo systemctl reload nginx
```

Point your domain or demo tunnel (e.g., `ngrok http 80`) at Nginx on port `80` rather than the Vite dev server.

To run `ngrok` persistently in the background via `systemd`:

```bash
# Once, as ec2-user — save your ngrok authtoken
ngrok config add-authtoken <YOUR_AUTHTOKEN>

# Install and start the systemd unit
sudo cp deploy/ngrok.service /etc/systemd/system/ngrok.service
sudo systemctl daemon-reload
sudo systemctl enable --now ngrok

# Check status, logs, and active public URL
sudo systemctl status ngrok
sudo journalctl -u ngrok -f
curl -s http://127.0.0.1:4040/api/tunnels | grep -o '"public_url":"[^"]*"'
```

## Repository Structure

```text
baraat/
├── README.md
├── deploy/                      # AWS EC2 Nginx reverse-proxy & systemd units
│   ├── nginx.conf
│   ├── baraat.service
│   └── ngrok.service
├── docs/
│   ├── architecture.md          # System architecture, ER diagram, templates & API surface
│   ├── offline-pwa.md           # PWA offline support & day-of check-in guide
│   └── problem-space.md         # Domain exploration & MVP wedges
├── backend/                     # Rust + Actix Web + SQLx API
│   ├── migrations/              # Embedded SQLite migrations (0001–0008)
│   ├── src/                     # App modules, templates, dietary, WhatsApp & routes
│   └── tests/                   # End-to-end API integration tests
├── frontend/                    # React + Vite + TanStack Router + Tailwind v4 UI
│   └── src/                     # Components, lib helpers & file-based routes
└── test-data/
    └── guest-import/            # Sample CSV & XLSX guest import fixtures
```

## Documentation

- [System Architecture (`docs/architecture.md`)](docs/architecture.md) — architecture diagram, cultural templates, data model, API surface, and roadmap.
- [PWA Offline Support & Day-Of Check-In (`docs/offline-pwa.md`)](docs/offline-pwa.md) — offline architecture, delta-sync model, venue prep checklist, and deployment notes.
- [Domain & Problem Space (`docs/problem-space.md`)](docs/problem-space.md) — South Asian wedding planning challenges and product wedges.
