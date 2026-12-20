import { createFileRoute, Link } from '@tanstack/react-router'
import { useCallback, useEffect, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  ChevronDown,
  ChevronUp,
  Download,
  RefreshCw,
  UtensilsCrossed,
} from 'lucide-react'
import { EmptyState, LoadingSkeleton, PageHeader } from '../../components/ui'
import { apiFetch } from '../../lib/api'
import { formatDateTime } from '../../lib/dates'
import { DIETARY_META, downloadCateringCsv, parseAllergies } from '../../lib/dietary'
import type { EventCateringSummary, Wedding, WeddingCateringReport } from '../../lib/types'

export const Route = createFileRoute('/weddings/$weddingId/catering')({
  component: CateringPage,
})

function CateringPage() {
  const { weddingId } = Route.useParams()
  const [wedding, setWedding] = useState<Wedding | null>(null)
  const [report, setReport] = useState<WeddingCateringReport | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showPending, setShowPending] = useState(false)
  const [expandedEventIds, setExpandedEventIds] = useState<Record<string, boolean>>({})

  const load = useCallback(() => {
    setLoading(true)
    setError(null)
    Promise.all([
      apiFetch<Wedding>(`/weddings/${weddingId}`),
      apiFetch<WeddingCateringReport>(`/weddings/${weddingId}/catering`),
    ])
      .then(([w, r]) => {
        setWedding(w)
        setReport(r)
        setExpandedEventIds((prev) => {
          if (Object.keys(prev).length > 0) return prev
          const initial: Record<string, boolean> = {}
          for (const ev of r.events) {
            if (ev.allergy_guest_count > 0 || ev.flagged_guests.length > 0) {
              initial[ev.event_id] = true
            }
          }
          return initial
        })
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load catering counts.'))
      .finally(() => setLoading(false))
  }, [weddingId])

  useEffect(() => {
    load()
  }, [load])

  function toggleExpanded(eventId: string) {
    setExpandedEventIds((prev) => ({ ...prev, [eventId]: !prev[eventId] }))
  }

  if (loading && !report) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Catering & Dietary Counts"
          description="Per-event plate counts update automatically whenever guests RSVP or you edit their dietary preferences."
        />
        <LoadingSkeleton variant="dashboard" count={4} label="Loading catering counts..." />
      </div>
    )
  }

  if (error || !report) {
    return (
      <div className="rounded-xl border border-red-200 bg-white p-6 text-center">
        <p className="text-sm font-medium text-red-700">{error || 'Could not load catering report.'}</p>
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

  const totalPlates = report.events.reduce((sum, ev) => sum + ev.attending, 0)
  const totalJain = report.events.reduce((sum, ev) => sum + ev.dietary.jain, 0)
  const totalVeg = report.events.reduce((sum, ev) => sum + ev.dietary.vegetarian, 0)
  const totalAllergyPlates = report.events.reduce((sum, ev) => sum + ev.allergy_guest_count, 0)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Catering & Dietary Counts"
        description="Per-event plate counts update automatically whenever guests RSVP or you edit their dietary preferences."
        actions={
          <>
            <button
              type="button"
              onClick={load}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-700 transition hover:bg-stone-50 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
            <button
              type="button"
              disabled={report.events.length === 0}
              onClick={() => downloadCateringCsv(wedding?.title ?? 'wedding', report)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-maroon-800 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-maroon-900 disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              Export CSV
            </button>
          </>
        }
      />

      {/* Top rollup cards across all events */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-stone-200 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="text-xs font-medium text-stone-500">Total Confirmed Plates</div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums text-stone-900">{totalPlates}</div>
          <div className="text-xs text-stone-500">
            across {report.events.length} event{report.events.length === 1 ? '' : 's'}
          </div>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="text-xs font-medium text-amber-800">Jain Plates</div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums text-amber-900">{totalJain}</div>
          <div className="text-xs text-amber-700">confirmed across events</div>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="text-xs font-medium text-emerald-800">Vegetarian Plates</div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums text-emerald-900">{totalVeg}</div>
          <div className="text-xs text-emerald-700">confirmed across events</div>
        </div>
        <div className="rounded-xl border border-red-200 bg-red-50/40 p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="flex items-center justify-between text-xs font-medium text-red-800">
            <span>Allergy Flags</span>
            <AlertTriangle className="h-3.5 w-3.5 text-red-600" />
          </div>
          <div className="mt-1.5 text-2xl font-bold tabular-nums text-red-900">
            {totalAllergyPlates}
          </div>
          <div className="text-xs text-red-700">allergy notes across confirmed events</div>
        </div>
      </div>

      {report.events.length > 0 && (
        <p className="text-xs text-stone-500">
          Totals above sum plates across all events (1 guest attending 3 events counts as 3
          plates).
        </p>
      )}

      {report.events.length === 0 ? (
        <EmptyState
          icon={<UtensilsCrossed className="h-5 w-5" />}
          title="No events scheduled yet"
          description="Add events first so Baraat can calculate per-event catering headcounts."
          actions={
            <Link
              to="/weddings/$weddingId/events"
              params={{ weddingId }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-maroon-800 px-4 py-2 text-sm font-semibold text-white transition hover:bg-maroon-900"
            >
              Go to Events
              <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-stone-900">Per-Event Catering Matrix</h3>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-stone-600">
              <input
                type="checkbox"
                checked={showPending}
                onChange={(e) => setShowPending(e.target.checked)}
                className="rounded border-stone-300 text-maroon-800"
              />
              Show pending RSVP breakdown in parentheses
            </label>
          </div>

          <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
            <table className="min-w-full divide-y divide-stone-200 text-left text-sm">
              <thead className="bg-stone-50 text-xs font-semibold uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="sticky left-0 z-10 max-w-[155px] border-r border-stone-200/70 bg-stone-50 px-3 py-3 sm:max-w-none sm:px-4">
                    Event
                  </th>
                  <th className="px-3 py-3 text-right">Confirmed</th>
                  <th className="px-3 py-3 text-right">Jain</th>
                  <th className="px-3 py-3 text-right">Veg</th>
                  <th className="px-3 py-3 text-right">Vegan</th>
                  <th className="px-3 py-3 text-right">Egg</th>
                  <th className="px-3 py-3 text-right">Non-Veg</th>
                  <th className="px-3 py-3 text-right">Other</th>
                  <th
                    className="px-3 py-3 text-right"
                    title="Attending guests who haven't chosen a meal preference yet"
                  >
                    Unspecified
                  </th>
                  <th className="px-3 py-3 text-right">Allergies</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {report.events.map((ev) => (
                  <CateringMatrixRow key={ev.event_id} ev={ev} showPending={showPending} />
                ))}
              </tbody>
            </table>
          </div>

          {/* Per-event allergy & special notes cards */}
          <div className="space-y-3">
            <h3 className="text-sm font-semibold text-stone-900">
              Allergies, Jain Plates &amp; Special Notes by Event
            </h3>
            {report.events.map((ev) => {
              const expanded = Boolean(expandedEventIds[ev.event_id])
              const hasDetails =
                ev.allergy_breakdown.length > 0 || ev.flagged_guests.length > 0
              return (
                <div
                  key={ev.event_id}
                  className="rounded-xl border border-stone-200 bg-white overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => toggleExpanded(ev.event_id)}
                    className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left hover:bg-stone-50"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-stone-900">{ev.event_name}</span>
                        {ev.allergy_guest_count > 0 && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-xs font-medium text-red-700 ring-1 ring-red-200">
                            <AlertTriangle className="h-3 w-3" />
                            {ev.allergy_guest_count} allerg
                            {ev.allergy_guest_count === 1 ? 'y' : 'ies'}
                          </span>
                        )}
                        {ev.dietary.jain > 0 && (
                          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-200">
                            {ev.dietary.jain} Jain
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-stone-500">
                        {[
                          formatDateTime(ev.starts_at),
                          ev.venue_name,
                          `${ev.attending} confirmed (${ev.attending_adults} adults, ${ev.attending_kids} kids)`,
                        ]
                          .filter(Boolean)
                          .join(' • ')}
                      </p>
                    </div>
                    {expanded ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-stone-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-stone-400" />
                    )}
                  </button>

                  {expanded && (
                    <div className="border-t border-stone-100 bg-stone-50/50 px-5 py-4 space-y-3">
                      {!hasDetails ? (
                        <p className="text-xs text-stone-500">
                          No confirmed guests with Jain meals, allergies, or special dietary notes
                          for this event yet.
                        </p>
                      ) : (
                        <>
                          {ev.allergy_breakdown.length > 0 && (
                            <div className="flex flex-wrap gap-2">
                              {ev.allergy_breakdown.map((a) => (
                                <span
                                  key={a.allergen}
                                  title={a.guest_names.join(', ')}
                                  className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-800"
                                >
                                  <span>{a.allergen}</span>
                                  <span className="rounded bg-red-100 px-1.5 text-[11px] font-bold">
                                    {a.count}
                                  </span>
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="overflow-x-auto rounded-lg border border-stone-200 bg-white">
                            <table className="min-w-full divide-y divide-stone-100 text-left text-xs">
                              <thead className="bg-stone-50 font-semibold text-stone-500">
                                <tr>
                                  <th className="px-3 py-2">Guest</th>
                                  <th className="px-3 py-2">Household</th>
                                  <th className="px-3 py-2">Meal</th>
                                  <th className="px-3 py-2">Allergies</th>
                                  <th className="px-3 py-2">Notes</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-stone-100">
                                {ev.flagged_guests.map((g) => {
                                  const meta = DIETARY_META[g.dietary_pref]
                                  const allergies = parseAllergies(g.allergies)
                                  return (
                                    <tr key={`${ev.event_id}-${g.guest_id}`}>
                                      <td className="px-3 py-2 font-medium text-stone-900">
                                        {g.guest_name}
                                        {g.is_child === 1 && (
                                          <span className="ml-1 rounded bg-stone-100 px-1 py-0.5 text-[10px] text-stone-600">
                                            Kid
                                          </span>
                                        )}
                                      </td>
                                      <td className="px-3 py-2 text-stone-600">
                                        {g.household_name}
                                      </td>
                                      <td className="px-3 py-2">
                                        <span
                                          className={`inline-block rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}
                                        >
                                          {meta.label}
                                        </span>
                                      </td>
                                      <td className="px-3 py-2">
                                        {allergies.length > 0 ? (
                                          <div className="flex flex-wrap gap-1">
                                            {allergies.map((item) => (
                                              <span
                                                key={item}
                                                className="rounded bg-red-50 px-1.5 py-0.5 text-[11px] font-medium text-red-700"
                                              >
                                                {item}
                                              </span>
                                            ))}
                                          </div>
                                        ) : (
                                          <span className="text-stone-400">—</span>
                                        )}
                                      </td>
                                      <td className="px-3 py-2 text-stone-600">
                                        {g.dietary_notes || <span className="text-stone-400">—</span>}
                                      </td>
                                    </tr>
                                  )
                                })}
                              </tbody>
                            </table>
                          </div>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}

function CateringMatrixRow({
  ev,
  showPending,
}: {
  ev: EventCateringSummary
  showPending: boolean
}) {
  const cell = (confirmed: number, pending: number, highlightClass?: string) => (
    <td className={`px-3 py-3 text-right tabular-nums ${highlightClass ?? 'text-stone-700'}`}>
      <span className={confirmed > 0 ? 'font-semibold' : 'text-stone-400'}>{confirmed}</span>
      {showPending && pending > 0 && (
        <span className="ml-1 text-[11px] font-normal text-stone-400">(+{pending})</span>
      )}
    </td>
  )

  return (
    <tr className="group hover:bg-stone-50/70">
      <td className="sticky left-0 z-10 max-w-[155px] border-r border-stone-100 bg-white px-3 py-3 transition-colors group-hover:bg-stone-50 sm:max-w-none sm:px-4">
        <div className="font-semibold text-stone-900">{ev.event_name}</div>
        <div className="flex items-center gap-1 text-xs text-stone-500">
          <Calendar className="h-3 w-3 text-stone-400" />
          <span>
            {ev.attending_adults} adults, {ev.attending_kids} kids
            {ev.pending > 0 ? ` • ${ev.pending} pending` : ''}
          </span>
        </div>
      </td>
      <td className="px-3 py-3 text-right tabular-nums">
        <span className="font-bold text-emerald-700">{ev.attending}</span>
        {showPending && ev.pending > 0 && (
          <span className="ml-1 text-[11px] text-stone-400">(+{ev.pending})</span>
        )}
      </td>
      {cell(ev.dietary.jain, ev.pending_dietary.jain, ev.dietary.jain > 0 ? 'text-amber-800' : undefined)}
      {cell(ev.dietary.vegetarian, ev.pending_dietary.vegetarian, ev.dietary.vegetarian > 0 ? 'text-emerald-800' : undefined)}
      {cell(ev.dietary.vegan, ev.pending_dietary.vegan)}
      {cell(ev.dietary.eggetarian, ev.pending_dietary.eggetarian)}
      {cell(ev.dietary.non_veg, ev.pending_dietary.non_veg, ev.dietary.non_veg > 0 ? 'text-rose-800' : undefined)}
      {cell(ev.dietary.other, ev.pending_dietary.other)}
      {cell(ev.dietary.unspecified, ev.pending_dietary.unspecified)}
      <td className="px-3 py-3 text-right tabular-nums">
        {ev.allergy_guest_count > 0 ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700">
            <AlertTriangle className="h-3 w-3" />
            {ev.allergy_guest_count}
          </span>
        ) : (
          <span className="text-stone-400">0</span>
        )}
      </td>
    </tr>
  )
}
