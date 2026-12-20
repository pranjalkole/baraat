# Shaadi Planning: Domain Problems & Product Opportunities

Organizing a **shaadi** (South Asian wedding) is fundamentally different from planning a typical one-day Western wedding. Generic wedding software (The Knot, Zola, Notion, Google Sheets) breaks down quickly because of multi-day schedules, household-based invitations, two-sided family coordination, and WhatsApp-first communication.

Below is a breakdown of the core problems software can solve in this domain, along with strong starting wedges for an MVP.

---

## Core Problems to Solve

### 1. Multi-Event & Household-Based Guest Management
* **The problem:** A shaadi typically spans 4–8+ events (Roka, Haldi, Mehendi, Sangeet, Baraat/Wedding, Reception, etc.), and **different subsets of guests are invited to different events**. Invitations are sent to **households/families** (*"Sharma Ji + family"*) rather than individuals, and expected headcounts fluctuate constantly.
* **Software opportunities:**
  * Household-first guest CRM with individual family member profiles.
  * Event-by-event invite and RSVP matrix (e.g., 400 at Reception, 150 at Sangeet, 50 at Haldi).
  * Side tagging (Bride, Groom, Mutual) and VIP/priority tiers.
  * Automatic per-event headcount rollups for caterers and seating/venue capacity planning.

### 2. WhatsApp-First Guest Logistics & Concierge
* **The problem:** Most guests—especially older relatives—will not download an app or check email; coordination happens on WhatsApp. Manually collecting RSVPs, arrival/departure details, and dietary preferences, and sending venue pins or schedule updates across dozens of chats is exhausting.
* **Software opportunities:**
  * Zero-login, mobile-first RSVP links shareable directly on WhatsApp.
  * Automated or templated WhatsApp broadcasts for save-the-dates, itinerary updates, and Google Maps venue pins.
  * Simple forms for guests to submit flight/train arrival times and hotel needs.

### 3. Hospitality, Rooming & Transport Allocation
* **The problem:** Out-of-town and destination shaadis require assigning hotel rooms to families (keeping elders, children, and VIPs grouped appropriately), tracking staggered check-in/check-out dates, and coordinating airport/station pickups and venue shuttles.
* **Software opportunities:**
  * Visual room-block and bed-allocation planner mapped to household groups.
  * Arrival/departure timeline showing who lands when and where.
  * Airport/station pickup batching and cab/shuttle dispatch lists.

### 4. Two-Family Budget, Vendor & Split-Payment Tracking
* **The problem:** Budgets are large, sometimes multi-currency (for NRI/destination weddings), split between two families (or shared 50/50 on joint events), and involve per-plate catering math across events. Payments to vendors (caterer, decorator, photographer, MUA, band/dhol, pandit/qazi) are milestone-based and often mix bank transfers and cash.
* **Software opportunities:**
  * Event-wise and side-wise budget tracker (Bride's side, Groom's side, Shared).
  * Side-by-side vendor quote comparison (e.g., per-plate catering calculators across events).
  * Payment milestone reminders, advance logs, and balance-due tracking.

### 5. Rituals, Gifting (Shagun / Bhaji / Trousseau) & Day-Of Duty Rosters
* **The problem:** Shaadis rely heavily on delegated family duties—who brings the *samagri*, who coordinates the *baraat* welcome, who distributes return gifts/*bhaji* boxes, and who logs *shagun* (cash/gifts) received for thank-yous and future reciprocity.
* **Software opportunities:**
  * Customizable ritual & *samagri* checklists by community/tradition.
  * Family duty/role roster assigning a clear point person to each task and event.
  * Return-gift/mithai box inventory and distribution tracking.
  * Digital *shagun* ledger to record gifts received by household and event.

### 6. Live Day-Of Run-of-Show (Timeline Sync)
* **The problem:** Baraats run late, hair and makeup run over, and caterers, photographers, DJs, and family coordinators fall out of sync.
* **Software opportunities:**
  * Live shared run-of-show timeline where shifting one milestone cascades updates to relevant vendors and family point-people.
  * Role-specific views (what the photographer needs to know vs. what the catering lead needs to know).

---

## Strongest Starting Wedges (MVP Ideas)

Trying to solve all six problems in v1 leads to bloated software. Stronger initial wedges include:

1. **Guest, Multi-Event RSVP & Hospitality Hub** — Replaces the messiest spreadsheet in shaadi planning (households, per-event RSVPs, rooming, and travel logistics).
2. **Two-Family Command Center** — Shared tasks, vendor quote comparisons, split-budget tracking, and family duty rosters for the couple and parents.
3. **B2B Wedding Planner OS** — A multi-wedding workspace built for professional South Asian wedding planners managing clients, hospitality, and vendor run-of-shows.
