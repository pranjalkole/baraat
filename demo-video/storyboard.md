# Baraat — Demo Video Storyboard & Recording Checklist (App-First Cut)

Target duration: **2:50** (strictly under **3:00**) · Live app time: **1:35** (`0:25 – 2:00`) · Format: **1920×1080 (16:9), 30 fps**

---

## Shot-by-Shot Storyboard

| Shot | Time | Duration | Source | On-Screen Visual / Actions | Narration Focus |
|---|---|---|---|---|---|
| 1 | `0:00 – 0:25` | 25s | **Slide 1 → Slide 2** (`slides.html`) | Branded *Baraat* title card → 3 problem cards (*Multi-Day Schedules*, *Household-First Invites*, *WhatsApp-First Guests*) | Who it's for & why peak winter *shaadi* season (Nov–Feb) breaks generic planners |
| 2 | `0:25 – 0:55` | 30s | **Live App** (tab 2) | Login → Click **New Wedding** → Pick a Dec winter date → Pick **Punjabi Sikh** → Create → Open **Events** → Apply **Gujarati** template | Seeded events & checklists, fusion template composition |
| 3 | `0:55 – 1:30` | 35s | **Live App** (tab 2 → tab 3) | **Guests & RSVPs** → Import `test-data/guest-import/guests-messy-headers.csv` → Copy personal `/rsvp/:token` link → Open in tab 3 → Mark Attending, select Jain/allergy, fill flight arrival → Save | Client-side CSV/XLSX import + dedupe, zero-login WhatsApp-friendly guest RSVP |
| 4 | `1:30 – 2:00` | 30s | **Live App** (tab 2) | **Overview** (live headcounts) → flash **Catering** → open **Hospitality** → show **Save for Offline** chip, toggle Offline, check in a family (**Pending sync** badge), toggle back Online to auto-sync | Real-time rollups, room allocation & offline PWA day-of check-in |
| 5 | `2:00 – 2:35` | 35s | **Slide 5 → Slide 6** (`slides.html`) | Architecture diagram (8 migrations, JWT vs. `/rsvp/:token`, template registry, SQLite) → AWS EC2 `t3.micro` (`ap-south-1`, Mumbai) with **Nginx** reverse proxy + `systemd` + HTTPS via `ngrok` | Stack rationale & reproducible AWS deployment (`deploy/nginx.conf`, `deploy/baraat.service`) |
| 6 | `2:35 – 2:50` | 15s | **Slide 7** (`slides.html`) | Summary strip + closing line | Quick recap & thank you |

---

## Pre-Recording Setup Checklist

- [ ] Pre-open **3 browser tabs**:
  - Tab 1: `demo-video/slides.html` (on Slide 1, fullscreen `F`, speaker notes `N` OFF)
  - Tab 2: Live Baraat app (logged out on `/login`, ready to sign in cleanly)
  - Tab 3: Blank tab (ready to paste the household `/rsvp/:token` link)
- [ ] Have `test-data/guest-import/guests-messy-headers.csv` easy to pick in the file dialog.
- [ ] Set browser zoom to **100%** and hide the bookmarks bar (`Ctrl+Shift+B` / `Cmd+Shift+B`).
- [ ] Turn on **Do Not Disturb** / mute OS notifications.
- [ ] Set screen recorder (OBS / Loom / QuickTime) to **1920×1080**, **30 fps**, microphone noise suppression on.
- [ ] Do one quick dry run with a timer. If you pass `2:55`, trim pauses rather than rushing your voice.

---

## Security Redaction Checklist

- [ ] Do **not** show your `ngrok` authtoken or `ngrok config`.
- [ ] Do **not** display `.env` contents (`JWT_SECRET`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`).
- [ ] Do **not** show SSH private key paths or full AWS account IDs.
- [ ] Use sample guest import fixtures from `test-data/guest-import/` instead of real phone numbers or emails.

---

## Quick Controls Reference (`demo-video/slides.html`)

| Key | Action |
|---|---|
| `→` / `Space` / `PageDown` | Next slide |
| `←` / `PageUp` | Previous slide |
| `F` | Toggle fullscreen |
| `N` | Toggle speaker notes drawer (rehearsal) |
| `T` | Start / pause 3:00 countdown timer (rehearsal) |
| `R` | Reset countdown timer |
| `Home` / `End` | Jump to first / last slide |
