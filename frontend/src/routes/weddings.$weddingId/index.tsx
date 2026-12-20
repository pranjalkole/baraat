import { createFileRoute, Link } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import { ArrowRight, BedDouble, Calendar, CheckCircle2, Circle, Users } from 'lucide-react'
import { apiFetch } from '../../lib/api'
import type { WeddingSummary } from '../../lib/types'

export const Route = createFileRoute('/weddings/$weddingId/')({
  component: WeddingOverviewPage,
})

function WeddingOverviewPage() {
  const { weddingId } = Route.useParams()
  const [summary, setSummary] = useState<WeddingSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(() => {
    setLoading(true)
    setError(null)
    apiFetch<WeddingSummary>(`/weddings/${weddingId}/summary`)
      .then(setSummary)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load dashboard.'))
      .finally(() => setLoading(false))
  }, [weddingId])

  useEffect(() => {
    load()
  }, [load])

  if (loading) {
    return <div className="py-12 text-center text-sm text-stone-500">Loading dashboard...</div>
  }

  if (error || !summary) {
    return (
      <div className="rounded-xl border border-red-200 bg-white p-6 text-center">
        <p className="text-sm font-medium text-red-700">{error || 'Could not load dashboard.'}</p>
        <button
          type="button"
          onClick={load}
          className="mt-3 rounded-lg bg-maroon-800 px-4 py-1.5 text-sm font-semibold text-white hover:bg-maroon-900"
        >
          Try again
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
        ? `${summary.events.length} event${summary.events.length === 1 ? '' : 's'} scheduled.`
        : 'Add events manually or pick from a tradition template.',
      to: '/weddings/$weddingId/events' as const,
      cta: hasEvents ? 'Review events' : 'Add events',
    },
    {
      done: hasHouseholds,
      title: 'Add guest households',
      desc: hasHouseholds
        ? `${summary.total_households} household${summary.total_households === 1 ? '' : 's'} (${summary.total_guests} guests) added.`
        : 'Add families one by one or paste a CSV guest list.',
      to: '/weddings/$weddingId/guests' as const,
      cta: hasHouseholds ? 'Manage guests' : 'Add households',
    },
    {
      done: hasRsvps,
      title: 'Share RSVP links & collect replies',
      desc: hasRsvps
        ? 'Guest responses are coming in — check event headcounts below.'
        : 'Copy each family’s personal RSVP link from Guests & RSVPs and send it on WhatsApp.',
      to: '/weddings/$weddingId/guests' as const,
      cta: 'Go to Guests & RSVPs',
    },
    {
      done: hasRooms,
      title: 'Set up hotel rooms (optional)',
      desc: hasRooms
        ? `${summary.assigned_guests_in_rooms}/${summary.total_room_capacity} spots assigned across ${summary.total_rooms} room${summary.total_rooms === 1 ? '' : 's'}.`
        : summary.accommodation_needed_households > 0
          ? `${summary.accommodation_needed_households} household${summary.accommodation_needed_households === 1 ? '' : 's'} requested accommodation.`
          : 'Add your room block once out-of-town guests share travel details.',
      to: '/weddings/$weddingId/hospitality' as const,
      cta: hasRooms ? 'Manage rooms' : 'Open Hospitality',
    },
  ]
  const completedCount = checklist.filter((item) => item.done).length
  const showChecklist = completedCount < 3

  return (
    <div className="space-y-6">
      {showChecklist && (
        <section className="rounded-2xl border border-saffron-100 bg-saffron-50/70 p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-maroon-900">Getting Started</h2>
              <p className="text-xs text-stone-600">
                Follow these steps to set up your wedding and start collecting RSVPs.
              </p>
            </div>
            <span className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-maroon-800 ring-1 ring-saffron-100">
              {completedCount} of {checklist.length} done
            </span>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2">
            {checklist.map((item) => (
              <Link
                key={item.title}
                to={item.to}
                params={{ weddingId }}
                className={`group flex items-start gap-3 rounded-xl border p-3.5 transition ${
                  item.done
                    ? 'border-emerald-200/70 bg-white/80 hover:border-emerald-300'
                    : 'border-stone-200 bg-white hover:border-saffron-500 hover:shadow-xs'
                }`}
              >
                {item.done ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                ) : (
                  <Circle className="mt-0.5 h-4 w-4 shrink-0 text-stone-300 group-hover:text-saffron-500" />
                )}
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold text-stone-900">{item.title}</div>
                  <p className="mt-0.5 text-xs text-stone-600">{item.desc}</p>
                  <span className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-maroon-800 group-hover:underline">
                    {item.cta}
                    <ArrowRight className="h-3 w-3" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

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
          sub={`${summary.total_rooms} rooms`}
          to="/weddings/$weddingId/hospitality"
          weddingId={weddingId}
          icon={<BedDouble className="h-4 w-4" />}
        />
      </div>

      {/* Side breakdown */}
      {summary.side_breakdown.length > 0 && (
        <div className="rounded-xl border border-stone-200 bg-white p-5">
          <h2 className="mb-3 text-sm font-semibold text-stone-900">Guest Side Breakdown</h2>
          <div className="flex flex-wrap gap-3">
            {summary.side_breakdown.map((s) => (
              <div
                key={s.side}
                className="rounded-lg border border-stone-200 bg-stone-50 px-4 py-2 text-sm"
              >
                <span className="font-semibold capitalize text-stone-900">{s.side}:</span>{' '}
                <span className="text-stone-700">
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
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-stone-900">Headcounts by Event</h2>
          <div className="flex items-center gap-4">
            <Link
              to="/weddings/$weddingId/catering"
              params={{ weddingId }}
              className="text-sm font-medium text-maroon-800 hover:underline"
            >
              View catering →
            </Link>
            <Link
              to="/weddings/$weddingId/events"
              params={{ weddingId }}
              className="text-sm font-medium text-stone-600 hover:underline"
            >
              Manage events →
            </Link>
          </div>
        </div>

        {summary.events.length === 0 ? (
          <div className="rounded-xl border border-dashed border-stone-300 bg-white p-8 text-center">
            <Calendar className="mx-auto h-8 w-8 text-saffron-500" />
            <p className="mt-2 text-sm font-medium text-stone-900">No events yet</p>
            <p className="mt-1 text-xs text-stone-600">
              Add events manually or apply a cultural template to start tracking RSVPs.
            </p>
            <Link
              to="/weddings/$weddingId/events"
              params={{ weddingId }}
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-maroon-800 px-4 py-2 text-sm font-semibold text-white hover:bg-maroon-900"
            >
              Go to Events
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {summary.events.map((ev) => {
              const pct =
                ev.invited_guests > 0 ? Math.round((ev.attending / ev.invited_guests) * 100) : 0
              return (
                <div key={ev.event_id} className="rounded-xl border border-stone-200 bg-white p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-stone-900">{ev.event_name}</h3>
                      <p className="text-xs capitalize text-stone-500">
                        {ev.category.replace('_', ' ')}
                      </p>
                    </div>
                    <Calendar className="h-4 w-4 text-saffron-500" />
                  </div>

                  <div className="mt-4 flex items-baseline justify-between">
                    <div>
                      <span className="text-2xl font-bold text-emerald-700">{ev.attending}</span>
                      <span className="ml-1 text-xs text-stone-500">
                        attending / {ev.invited_guests} invited
                      </span>
                    </div>
                    <span className="text-xs font-medium text-stone-500">{pct}%</span>
                  </div>

                  <div className="mt-2 h-2 overflow-hidden rounded-full bg-stone-100">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="mt-3 flex flex-wrap gap-3 text-xs text-stone-600">
                    <span>Adults: {ev.attending_adults}</span>
                    <span>Kids: {ev.attending_kids}</span>
                    <span className="text-rose-600">Declined: {ev.declined}</span>
                    <span className="text-amber-700">Pending: {ev.pending}</span>
                  </div>

                  {ev.attending > 0 &&
                    (ev.dietary.jain > 0 ||
                      ev.dietary.vegetarian > 0 ||
                      ev.dietary.vegan > 0 ||
                      ev.dietary.eggetarian > 0 ||
                      ev.dietary.non_veg > 0 ||
                      ev.allergy_count > 0) && (
                      <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-stone-100 pt-2.5">
                        {ev.dietary.jain > 0 && (
                          <span className="rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">
                            Jain: {ev.dietary.jain}
                          </span>
                        )}
                        {ev.dietary.vegetarian > 0 && (
                          <span className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-800">
                            Veg: {ev.dietary.vegetarian}
                          </span>
                        )}
                        {ev.dietary.vegan > 0 && (
                          <span className="rounded-md border border-teal-200 bg-teal-50 px-1.5 py-0.5 text-[11px] font-medium text-teal-800">
                            Vegan: {ev.dietary.vegan}
                          </span>
                        )}
                        {ev.dietary.eggetarian > 0 && (
                          <span className="rounded-md border border-yellow-200 bg-yellow-50 px-1.5 py-0.5 text-[11px] font-medium text-yellow-800">
                            Egg: {ev.dietary.eggetarian}
                          </span>
                        )}
                        {ev.dietary.non_veg > 0 && (
                          <span className="rounded-md border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[11px] font-medium text-rose-800">
                            Non-Veg: {ev.dietary.non_veg}
                          </span>
                        )}
                        {ev.allergy_count > 0 && (
                          <span className="rounded-md border border-red-200 bg-red-50 px-1.5 py-0.5 text-[11px] font-medium text-red-700">
                            Allergies: {ev.allergy_count}
                          </span>
                        )}
                      </div>
                    )}
                </div>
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
      className="group rounded-xl border border-stone-200 bg-white p-4 transition hover:border-saffron-500 hover:shadow-xs"
    >
      <div className="flex items-center justify-between text-xs font-medium text-stone-500">
        <span>{label}</span>
        <span className="text-saffron-600 transition group-hover:text-maroon-800">{icon}</span>
      </div>
      <div className="mt-2 text-2xl font-bold text-stone-900">{value}</div>
      {sub && <div className="text-xs text-stone-500">{sub}</div>}
    </Link>
  )
}
