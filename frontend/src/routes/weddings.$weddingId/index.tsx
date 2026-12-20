import { createFileRoute, Link } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import {
  ArrowRight,
  BedDouble,
  Calendar,
  CheckCircle2,
  Circle,
  Snowflake,
  Users,
  X,
} from 'lucide-react'
import { CountdownClock, DressCodeSwatches, OrnamentDivider } from '../../components/editorial'
import { EmptyState, LoadingSkeleton } from '../../components/ui'
import { apiFetch } from '../../lib/api'
import { isWinterShaadiSeason } from '../../lib/dates'
import { formatEventCategory } from '../../lib/labels'
import type { Wedding, WeddingSummary } from '../../lib/types'

export const Route = createFileRoute('/weddings/$weddingId/')({
  component: WeddingOverviewPage,
})

function WeddingOverviewPage() {
  const { weddingId } = Route.useParams()
  const [wedding, setWedding] = useState<Wedding | null>(null)
  const [summary, setSummary] = useState<WeddingSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [checklistDismissed, setChecklistDismissed] = useState(false)

  const load = useCallback(() => {
    setLoading(true)
    setError(null)
    Promise.all([
      apiFetch<Wedding>(`/weddings/${weddingId}`),
      apiFetch<WeddingSummary>(`/weddings/${weddingId}/summary`),
    ])
      .then(([w, s]) => {
        setWedding(w)
        setSummary(s)
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load dashboard.'))
      .finally(() => setLoading(false))
  }, [weddingId])

  useEffect(() => {
    load()
  }, [load])

  if (loading) {
    return <LoadingSkeleton variant="dashboard" count={4} label="Loading dashboard…" />
  }

  if (error || !summary) {
    return (
      <div className="rounded-[4px] border border-rose-300 bg-ivory-light p-8 text-center">
        <p className="text-sm font-medium text-rose-900">{error || 'Could not load dashboard.'}</p>
        <button
          type="button"
          onClick={load}
          className="mt-4 min-h-[44px] rounded-[3px] bg-burgundy-900 px-5 py-2 text-xs font-medium uppercase tracking-[0.16em] text-ivory hover:bg-burgundy-800"
        >
          Try Again
        </button>
      </div>
    )
  }

  const hasEvents = summary.events.length > 0
  const hasHouseholds = summary.total_households > 0
  const hasRsvps = summary.events.some((ev) => ev.attending > 0 || ev.declined > 0)
  const hasRooms = summary.total_rooms > 0

  const checklist = [
    {
      done: hasEvents,
      title: 'Confirm your events',
      desc: hasEvents
        ? `${summary.events.length} ceremony${summary.events.length === 1 ? '' : 'ies'} scheduled — refine venues, times, and attire notes.`
        : 'Add events manually or apply a tradition blueprint.',
      to: '/weddings/$weddingId/events' as const,
      cta: hasEvents ? 'Review itinerary' : 'Add events',
    },
    {
      done: hasHouseholds,
      title: 'Add guest households',
      desc: hasHouseholds
        ? `${summary.total_households} household${summary.total_households === 1 ? '' : 's'} (${summary.total_guests} guests) registered.`
        : 'Add families individually or import an Excel or CSV ledger.',
      to: '/weddings/$weddingId/guests' as const,
      cta: hasHouseholds ? 'Manage registry' : 'Import or add',
    },
    {
      done: hasRsvps,
      title: 'Share personal RSVP links',
      desc: hasRsvps
        ? 'Responses are arriving — review event headcounts below.'
        : 'Preview, copy, or share each family’s private RSVP link.',
      to: '/weddings/$weddingId/guests' as const,
      cta: 'Go to Guests & RSVPs',
    },
    {
      done: hasRooms,
      title: 'Coordinate hotel rooms',
      desc: hasRooms
        ? `${summary.assigned_guests_in_rooms}/${summary.total_room_capacity} spots assigned across ${summary.total_rooms} room${summary.total_rooms === 1 ? '' : 's'}.`
        : summary.accommodation_needed_households > 0
          ? `${summary.accommodation_needed_households} household${summary.accommodation_needed_households === 1 ? '' : 's'} requested stay.`
          : 'Set up your room block as travel itineraries arrive.',
      to: '/weddings/$weddingId/hospitality' as const,
      cta: hasRooms ? 'Manage rooms' : 'Open Hospitality',
    },
  ]
  const completedCount = checklist.filter((item) => item.done).length
  const showChecklist = completedCount < checklist.length && !checklistDismissed
  const showWinterLogistics = isWinterShaadiSeason(wedding?.start_date ?? null, wedding?.end_date ?? null)

  return (
    <div className="space-y-8">
      {/* Live Countdown & RSVP Hero Module */}
      <section className="bg-royal-gradient rounded-[4px] border border-gold/45 px-6 py-9 text-ivory sm:px-10 sm:py-11">
        {wedding?.start_date ? (
          <CountdownClock
            targetDate={wedding.start_date}
            variant="dark"
            label={`Countdown · ${wedding.title}`}
          />
        ) : (
          <div className="text-center">
            <p className="editorial-kicker text-gold">{wedding?.title}</p>
            <h2 className="font-display mt-2 text-3xl font-medium sm:text-4xl">
              Dates <span className="italic text-gold-light">to be announced</span>
            </h2>
            <p className="mt-2 text-xs text-ivory/75">
              Set a wedding start date via Edit to enable your live countdown clock.
            </p>
          </div>
        )}
        <OrnamentDivider tone="gold" width="w-36" className="mx-auto my-6" />
        <div className="mx-auto grid max-w-2xl grid-cols-3 gap-4 text-center">
          <div>
            <p className="font-display text-2xl font-medium tabular-nums text-ivory sm:text-3xl">
              {summary.total_households}
            </p>
            <p className="editorial-kicker mt-1 text-[9px] text-gold/85 sm:text-[10px]">
              Households
            </p>
          </div>
          <div className="border-x border-gold/25">
            <p className="font-display text-2xl font-medium tabular-nums text-ivory sm:text-3xl">
              {summary.total_guests}
            </p>
            <p className="editorial-kicker mt-1 text-[9px] text-gold/85 sm:text-[10px]">
              Guests
            </p>
          </div>
          <div>
            <p className="font-display text-2xl font-medium tabular-nums text-ivory sm:text-3xl">
              {summary.events.length}
            </p>
            <p className="editorial-kicker mt-1 text-[9px] text-gold/85 sm:text-[10px]">
              Ceremonies
            </p>
          </div>
        </div>
      </section>

      {showWinterLogistics && (
        <section className="flex flex-col items-start justify-between gap-4 rounded-[4px] border border-gold/50 bg-ivory-light px-6 py-4 md:flex-row md:items-center">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[3px] border border-gold/45 bg-ivory text-gold-dark">
              <Snowflake className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-xl font-medium text-ink">
                Winter Season <span className="italic">Logistics</span>
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-ink-soft">
                Your dates fall in peak Nov–Feb wedding season. Monitor fog-affected arrivals in
                Hospitality, confirm heated rooms for elders, and finalize evening catering counts.
              </p>
            </div>
          </div>
          <Link
            to="/weddings/$weddingId/hospitality"
            params={{ weddingId }}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-[3px] border border-burgundy-900/50 px-4 py-2 text-[11px] font-medium uppercase tracking-[0.14em] text-burgundy-900 transition hover:bg-burgundy-900 hover:text-ivory"
          >
            Check Arrivals
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </section>
      )}

      {showChecklist && (
        <section className="rounded-[4px] border border-gold/45 bg-ivory-light p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-gold/25 pb-3">
            <div>
              <p className="editorial-kicker text-[10px] text-gold-dark">Host Preparation</p>
              <h2 className="font-display mt-0.5 text-2xl font-medium text-ink">
                Getting <span className="italic">Started</span>
              </h2>
            </div>
            <div className="flex items-center gap-3">
              <span className="rounded-[2px] border border-gold/50 bg-ivory px-2.5 py-1 text-[11px] font-medium uppercase tracking-[0.12em] text-gold-dark">
                {completedCount} of {checklist.length} done
              </span>
              <button
                type="button"
                onClick={() => setChecklistDismissed(true)}
                aria-label="Dismiss getting started checklist"
                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-[3px] text-ink-subtle hover:bg-ivory-warm hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {checklist.map((item) => (
              <Link
                key={item.title}
                to={item.to}
                params={{ weddingId }}
                className={`group flex items-start gap-3 rounded-[3px] border p-4 transition ${
                  item.done
                    ? 'border-emerald-300/70 bg-emerald-50/40'
                    : 'border-gold/35 bg-white hover:border-burgundy-800/60'
                }`}
              >
                {item.done ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                ) : (
                  <Circle className="mt-0.5 h-4 w-4 shrink-0 text-gold-dim group-hover:text-burgundy-800" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium text-ink">{item.title}</div>
                  <p className="mt-0.5 text-xs text-ink-muted">{item.desc}</p>
                  <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium uppercase tracking-[0.12em] text-burgundy-800 group-hover:underline">
                    {item.cta}
                    <ArrowRight className="h-3 w-3" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Structured RSVP Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Households"
          value={summary.total_households}
          to="/weddings/$weddingId/guests"
          weddingId={weddingId}
          icon={<Users className="h-4 w-4" />}
        />
        <StatCard
          label="Total Guests"
          value={summary.total_guests}
          to="/weddings/$weddingId/guests"
          weddingId={weddingId}
          icon={<Users className="h-4 w-4" />}
        />
        <StatCard
          label="Need Rooms"
          value={summary.accommodation_needed_households}
          sub="households"
          to="/weddings/$weddingId/hospitality"
          weddingId={weddingId}
          icon={<BedDouble className="h-4 w-4" />}
        />
        <StatCard
          label="Room Capacity"
          value={`${summary.assigned_guests_in_rooms}/${summary.total_room_capacity}`}
          sub={`${summary.total_rooms} room${summary.total_rooms === 1 ? '' : 's'}`}
          to="/weddings/$weddingId/hospitality"
          weddingId={weddingId}
          icon={<BedDouble className="h-4 w-4" />}
        />
      </div>

      {/* Side breakdown */}
      {summary.side_breakdown.length > 0 && (
        <div className="rounded-[4px] border border-gold/40 bg-ivory-light p-5">
          <p className="editorial-kicker mb-3 text-[10px] text-gold-dark">Guest Side Breakdown</p>
          <div className="flex flex-wrap gap-3">
            {summary.side_breakdown.map((s) => (
              <div
                key={s.side}
                className="rounded-[3px] border border-gold/35 bg-ivory px-4 py-2.5 text-sm"
              >
                <span className="font-display text-lg font-medium capitalize text-burgundy-900">
                  {s.side}:
                </span>{' '}
                <span className="tabular-nums text-ink-soft">
                  {s.households} household{s.households === 1 ? '' : 's'} ({s.guests} guest
                  {s.guests === 1 ? '' : 's'})
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Per-event headcount rollups */}
      <div>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-2 border-b border-gold/30 pb-3">
          <div>
            <p className="editorial-kicker text-[10px] text-gold-dark">Attendance Overview</p>
            <h2 className="font-display mt-0.5 text-3xl font-medium text-ink">
              Headcounts by <span className="italic">Event</span>
            </h2>
          </div>
          <div className="flex items-center gap-5">
            <Link
              to="/weddings/$weddingId/catering"
              params={{ weddingId }}
              className="text-[11px] font-medium uppercase tracking-[0.14em] text-burgundy-800 hover:underline"
            >
              Catering →
            </Link>
            <Link
              to="/weddings/$weddingId/events"
              params={{ weddingId }}
              className="text-[11px] font-medium uppercase tracking-[0.14em] text-ink-muted hover:text-burgundy-900 hover:underline"
            >
              Manage Events →
            </Link>
          </div>
        </div>

        {summary.events.length === 0 ? (
          <EmptyState
            icon={<Calendar className="h-5 w-5" />}
            title="No events yet"
            description="Add ceremonies manually or apply a tradition blueprint to start tracking RSVPs."
            actions={
              <Link
                to="/weddings/$weddingId/events"
                params={{ weddingId }}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[3px] bg-burgundy-900 px-5 py-2.5 text-xs font-medium uppercase tracking-[0.16em] text-ivory hover:bg-burgundy-800"
              >
                Go to Events
                <ArrowRight className="h-3.5 w-3.5 text-gold" />
              </Link>
            }
          />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {summary.events.map((ev) => {
              const pct =
                ev.invited_guests > 0 ? Math.round((ev.attending / ev.invited_guests) * 100) : 0
              return (
                <article
                  key={ev.event_id}
                  className="flex flex-col justify-between rounded-[4px] border border-gold/45 bg-burgundy-900 p-6 text-ivory transition hover:border-gold/80"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="editorial-kicker text-[10px] text-gold">
                          {formatEventCategory(ev.category)}
                        </p>
                        <h3 className="font-display mt-1 text-2xl font-medium tracking-tight text-ivory">
                          {ev.event_name}
                        </h3>
                      </div>
                      <DressCodeSwatches category={ev.category} dressCode={ev.event_name} tone="dark" />
                    </div>

                    <div className="mt-5 flex items-baseline justify-between">
                      <div>
                        <span className="font-display text-4xl font-medium tabular-nums text-ivory">
                          {ev.attending}
                        </span>
                        <span className="ml-2 text-xs tabular-nums text-ivory/70">
                          attending / {ev.invited_guests} invited
                        </span>
                      </div>
                      <span className="text-xs font-medium tabular-nums text-gold-light">
                        {pct}%
                      </span>
                    </div>

                    <div className="mt-3 h-1 overflow-hidden rounded-[1px] bg-ivory/15">
                      <div
                        className="h-full bg-gold transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ivory/75">
                      <span>Adults: {ev.attending_adults}</span>
                      <span>Kids: {ev.attending_kids}</span>
                      <span>Declined: {ev.declined}</span>
                      <span className="text-gold-light">Pending: {ev.pending}</span>
                    </div>

                    {ev.attending > 0 &&
                      (ev.dietary.jain > 0 ||
                        ev.dietary.vegetarian > 0 ||
                        ev.dietary.vegan > 0 ||
                        ev.dietary.eggetarian > 0 ||
                        ev.dietary.non_veg > 0 ||
                        ev.allergy_count > 0) && (
                        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-gold/20 pt-3">
                          {ev.dietary.jain > 0 && (
                            <span className="rounded-[2px] border border-gold/35 bg-burgundy-950/40 px-1.5 py-0.5 text-[10px] text-gold-light">
                              Jain: {ev.dietary.jain}
                            </span>
                          )}
                          {ev.dietary.vegetarian > 0 && (
                            <span className="rounded-[2px] border border-gold/35 bg-burgundy-950/40 px-1.5 py-0.5 text-[10px] text-ivory/85">
                              Veg: {ev.dietary.vegetarian}
                            </span>
                          )}
                          {ev.dietary.vegan > 0 && (
                            <span className="rounded-[2px] border border-gold/35 bg-burgundy-950/40 px-1.5 py-0.5 text-[10px] text-ivory/85">
                              Vegan: {ev.dietary.vegan}
                            </span>
                          )}
                          {ev.dietary.eggetarian > 0 && (
                            <span className="rounded-[2px] border border-gold/35 bg-burgundy-950/40 px-1.5 py-0.5 text-[10px] text-ivory/85">
                              Egg: {ev.dietary.eggetarian}
                            </span>
                          )}
                          {ev.dietary.non_veg > 0 && (
                            <span className="rounded-[2px] border border-gold/35 bg-burgundy-950/40 px-1.5 py-0.5 text-[10px] text-ivory/85">
                              Non-Veg: {ev.dietary.non_veg}
                            </span>
                          )}
                          {ev.allergy_count > 0 && (
                            <span className="rounded-[2px] border border-rose-400/50 bg-rose-950/50 px-1.5 py-0.5 text-[10px] text-rose-200">
                              Allergies: {ev.allergy_count}
                            </span>
                          )}
                        </div>
                      )}
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-2 border-t border-gold/20 pt-4">
                    <Link
                      to="/weddings/$weddingId/guests"
                      params={{ weddingId }}
                      className="flex min-h-[38px] items-center justify-center rounded-[2px] border border-gold/55 px-2 text-[10px] font-medium uppercase tracking-[0.14em] text-ivory transition hover:border-gold hover:bg-gold/15"
                    >
                      Manage Guests
                    </Link>
                    <Link
                      to="/weddings/$weddingId/catering"
                      params={{ weddingId }}
                      className="flex min-h-[38px] items-center justify-center rounded-[2px] border border-gold/30 px-2 text-[10px] font-medium uppercase tracking-[0.14em] text-gold-light transition hover:border-gold/70 hover:text-ivory"
                    >
                      Catering
                    </Link>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

function StatCard({
  label,
  value,
  sub,
  icon,
  to,
  weddingId,
}: {
  label: string
  value: number | string
  sub?: string
  icon: React.ReactNode
  to: '/weddings/$weddingId/guests' | '/weddings/$weddingId/hospitality'
  weddingId: string
}) {
  return (
    <Link
      to={to}
      params={{ weddingId }}
      className="group rounded-[4px] border border-gold/45 bg-ivory-light p-5 transition hover:border-burgundy-800/70 hover:bg-white"
    >
      <div className="flex items-center justify-between">
        <span className="editorial-kicker text-[10px] text-gold-dark">{label}</span>
        <span className="text-gold-dark transition group-hover:text-burgundy-800">{icon}</span>
      </div>
      <div className="font-display mt-3 text-4xl font-medium leading-none tabular-nums text-burgundy-900">
        {value}
      </div>
      {sub && <div className="mt-1.5 text-xs text-ink-muted">{sub}</div>}
    </Link>
  )
}
