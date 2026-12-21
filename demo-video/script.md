# Baraat — Demo Video Narration Script (App-First Cut)

- **Target runtime:** `2:50` (hard cap: `3:00`)
- **Live working app screen time:** `1:35` (`0:25 – 2:00`)
- **Spoken pace:** ~135 words/minute (~385 spoken words)
- **Format:** Read the quoted narration naturally. Bracketed lines (`[LIVE APP]`, `[SLIDE]`, `[PAUSE]`) are visual cues — **do not read them aloud**.

---

### [SLIDE 1 & 2 — Winter *Shaadi* Hook] · `0:00 – 0:25` (25s)

Hi everyone. This is **Baraat** — built for peak winter South Asian weddings, or *shaadis*, from November to February. Generic one-day planners break down on a *shaadi*: there are four to eight events, whole families invited to different subsets, winter fog and flight delays to track, and older relatives who live on WhatsApp. Let me show you Baraat working live.

`[SWITCH TO BROWSER → LOGIN PAGE]`

---

### [LIVE APP 1 — Create Winter Wedding & Fusion Template] · `0:25 – 0:55` (30s)

I'll sign in as an organizer and create a new winter wedding. I pick **Punjabi Sikh** — and Baraat immediately seeds all eight events and ritual *samagri* checklists. For a fusion wedding, I hop into **Events** and apply **Gujarati** too — new events append cleanly with zero duplicates.

`[CLICK: Guests & RSVPs]`

---

### [LIVE APP 2 — Messy Spreadsheet Import & Zero-Login RSVP] · `0:55 – 1:30` (35s)

Next, I import a messy guest spreadsheet — Baraat parses CSV and Excel right in the browser, normalizes columns, and deduplicates families automatically. Each household gets a private, zero-login RSVP link I can send on WhatsApp. Opening it as a guest: no password, no app download. They tap **Attending** per event, mark Jain or allergy preferences, and enter flight arrival details for winter fog buffers.

`[SWITCH BACK TO ORGANIZER → Overview / Catering / Hospitality]`

---

### [LIVE APP 3 — Live Rollups & Offline PWA Check-In] · `1:30 – 2:00` (30s)

Back in the organizer dashboard, everything updates live. **Overview** and **Catering** roll up adult, kid, Jain, and allergy counts per event, and **Hospitality** lets us assign families to hotel rooms.

`[TOGGLE OFFLINE IN DEVTOOLS OR NOTE SAVED SNAPSHOT → CHECK IN A HOUSEHOLD]`

Even better for low-signal wedding venues: Baraat is an **installable offline PWA**. With a saved snapshot in IndexedDB, check-in desks keep marking arrivals offline with **Pending sync** badges — and automatically delta-sync when connectivity returns.

`[SWITCH TO SLIDES → SLIDE 5]`

---

### [SLIDE 5 & 6 — Architecture & AWS EC2 + Nginx] · `2:00 – 2:35` (35s)

Under the hood, Baraat uses **Rust** with **Actix Web 4**, **SQLite** via **SQLx** with eight embedded migrations, **Argon2** and **JWT** auth for organizers, and unguessable tokens for guests — paired with a **React 19**, **TypeScript**, and **Tailwind v4** frontend.

For deployment, it runs on a single **AWS EC2 `t3.micro` Free Tier** instance running **Amazon Linux** in **`ap-south-1`, Mumbai**. **Nginx** serves the static React PWA build and reverse-proxies `/api/` to the Rust binary managed by **`systemd`** — keeping latency low and memory usage tiny.

`[CLICK → SLIDE 7]`

---

### [SLIDE 7 — Wrap-Up] · `2:35 – 2:50` (15s)

Baraat makes winter *shaadi* season calmer for families and easier for every guest — built cleanly with Rust, React, offline PWA sync, and AWS EC2. Thanks for watching!

`[HOLD 2s → STOP RECORDING]`

---

## Pronunciation Notes

| Term | Pronunciation |
|---|---|
| *Baraat* | bah-RAHT |
| *Shaadi* | SHAH-dee |
| *Samagri* | sah-MAH-gree |
| *SQLx* | "sequel-ex" (or "S-Q-L-ex") |
| *ap-south-1* | "A-P south one" (Mumbai) |
| *Nginx* | "engine-ex" |
