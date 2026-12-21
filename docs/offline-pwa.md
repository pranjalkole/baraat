# PWA Offline Support & Day-Of Check-In Guide

Baraat supports **Progressive Web App (PWA) installability** and **offline operation** for day-of hospitality check-in desks at low- or zero-connectivity venues (palace courtyards, basement ballrooms, resort grounds).

---

## Capabilities at a Glance

| Action | Offline | Online | Notes |
|---|:---:|:---:|---|
| Launch installed app & workspace shell | Yes | Yes | App shell & route chunks precached by Service Worker |
| View arrivals, households, and hotel rooms | Yes | Yes | Served from IndexedDB snapshot (`baraat-offline`) |
| Search by family, guest, phone, or room # | Yes | Yes | Client-side filtering over cached data |
| Check in / undo check-in for a household | Yes | Yes | Queued in IndexedDB outbox when offline; synced FIFO |
| Assign / unassign households to rooms | Yes | Yes | Queued as add/remove deltas so desks merge cleanly |
| Refresh latest snapshot (**Save for Offline**) | No | Yes | Disabled while offline |
| Add or delete hotel rooms | No | Yes | Structural changes require an active connection |

---

## How It Works

```mermaid
flowchart TB
    subgraph Client["Installed PWA / Browser"]
        SW["Service Worker (Workbox)\nPrecaches HTML, JS chunks, CSS, icons\nCaches Google Fonts (CacheFirst)"]
        UI["WeddingLayout & HospitalityPage"]
        Banner["OfflineStatusBanner & PwaPrompt"]
        Sync["offlineSync.ts\nFIFO Replay + Delta Merge"]
        IDB[("IndexedDB: baraat-offline\n• snapshots\n• outbox")]
    end

    subgraph Edge["Nginx (deploy/nginx.conf)"]
        Static["/var/www/baraat\nno-cache for sw.js & manifest"]
    end

    subgraph Server["Rust Backend + SQLite"]
        API["/api/weddings/{id}/*\nrooms, households, check-in"]
        DB[("SQLite (baraat.db)")]
    end

    UI --> Banner
    UI -- "Snapshot read / optimistic overlay" --> IDB
    UI -- "Queue mutation when offline" --> Sync --> IDB
    Sync -- "Replay when online (Bearer JWT)" --> API --> DB
    SW -- "App shell assets" --> Static
```

### Key Design Decisions

1. **No `/api/*` caching in the Service Worker:** Workbox precaches only static assets (HTML, TanStack Router code-split JS chunks, CSS, icons, and Google Fonts) and excludes `/api/` from `navigateFallback`. All authenticated API data lives exclusively in **IndexedDB** (`frontend/src/lib/offlineDb.ts`) to prevent split-brain caches and make sign-out cleanup deterministic.
2. **Delta-based room assignment sync:** Offline room assignment changes are stored as `{ addHouseholdId }` / `{ removeHouseholdId }` deltas (`room_assignment_delta`) rather than full array overwrites. When replaying, `offlineSync.ts` fetches the latest room state, applies the delta, and writes back the merged `household_ids` list so two check-in desks working offline on the same room do not clobber each other.
3. **Optimistic overlay:** Pending outbox items are applied on top of cached snapshots via `applyOutboxOverlay()` so staff immediately see updated check-in states, room assignments, guest counts, and `Pending sync` badges—even across page reloads while offline.
4. **Prompted SW updates (`registerType: 'prompt'`):** A new deployment displays a discreet *"Update ready — Reload"* toast (`PwaPrompt.tsx`) instead of force-reloading a tablet mid-check-in.
5. **Auth-expiry safety:** Background sync calls `apiFetch` with `skipAuthRedirect: true`. If a 7-day JWT expires (`401`), sync pauses (`authRequired = true`) and preserves all queued outbox mutations on-device until the organizer signs back in.

---

## Day-Of Sync & Error Handling

The `OfflineStatusBanner` appears automatically inside the wedding workspace when offline, syncing, re-authentication is needed, or queued updates exist (and stays hidden during normal online use).

- **Automatic sync triggers:** Browser `online` event, a 15-second retry timer when pending items remain online, and the manual **Sync now** button.
- **Failed / conflicted items (`4xx` / `404`):** For example, if a room was deleted remotely while a desk was offline, the outbox item is marked `Needs review` with the server error message. Expand **Details** in the banner to **Retry** or **Discard**.
- **Shared-tablet privacy:** Signing out always clears the IndexedDB `snapshots` store. If unsynced outbox items remain, a confirmation dialog warns the user before signing out while keeping the queued mutations intact until sign-in resumes.

---

## Venue Preparation Checklist

1. Open Baraat in a supported mobile/tablet browser over Wi-Fi/LTE and install it to the home screen (**Add to Home Screen** / browser install prompt).
2. Sign in and navigate to **Hospitality** for the wedding.
3. Tap **Save for Offline** and verify the chip updates to `Cached just now`.
4. Confirm the *"Ready for offline use"* toast has appeared (first visit) so the app shell is precached.
5. During the event, continue checking families in and assigning rooms even when signal drops; verify any queued edits show a **Pending sync** badge and sync automatically when connectivity returns.

---

## Key Files

| File | Responsibility |
|---|---|
| `backend/migrations/0008_household_checkin.sql` | Adds `checked_in_at` and `check_in_notes` to `households` |
| `backend/src/routes/hospitality.rs` | `PATCH /api/weddings/{wedding_id}/households/{household_id}/check-in` |
| `frontend/vite.config.ts` | `VitePWA` manifest, Workbox precache & font runtime caching |
| `frontend/public/` | Branded icons (`favicon.svg`, `apple-touch-icon.png`, `pwa-192x192.png`, `pwa-512x512.png`, `maskable-512x512.png`) |
| `frontend/src/lib/offlineDb.ts` | IndexedDB wrapper (`baraat-offline`) for `snapshots` and `outbox` |
| `frontend/src/lib/offlineSync.ts` | FIFO outbox replay, delta merging, optimistic overlay & relative timestamps |
| `frontend/src/lib/useOnlineStatus.ts` | React hook subscribing to online/offline & sync engine state |
| `frontend/src/components/OfflineStatusBanner.tsx` | Workspace connection, sync progress & queue details banner |
| `frontend/src/components/PwaPrompt.tsx` | *"Ready for offline use"* and *"Update ready"* toast |
| `deploy/nginx.conf` | `no-cache, no-store, must-revalidate` headers for SW & manifest files |

---

## Deployment & Local Testing

### Production (Nginx)
Service workers require **HTTPS** in production (or `http://localhost` for local testing). `deploy/nginx.conf` serves `sw.js`, `registerSW.js`, `manifest.webmanifest`, and `workbox-*.js` with `Cache-Control: no-cache, no-store, must-revalidate` so clients pick up updates promptly.

### Local Offline Smoke Test
```bash
cd frontend
npm run build
npm run preview
```
1. Open the preview URL in Chrome and check **DevTools → Application** for a valid manifest, icons, and active Service Worker.
2. Visit `/weddings/<weddingId>/hospitality` online so the snapshot is saved.
3. Switch **DevTools → Network** to **Offline**, hard-reload, and confirm the shell and cached data load.
4. Toggle a check-in and room assignment, reload again offline to verify persistence, then switch back to **Online** and confirm automatic sync clears the `Pending sync` badges.
