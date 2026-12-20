import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState, type FormEvent } from 'react'
import { Calendar, Check, CheckCircle2, Eye, MapPin, Plane, X } from 'lucide-react'
import { BaraatMonogram, CountdownClock, DressCodeSwatches, OrnamentDivider } from '../components/editorial'
import { apiFetch } from '../lib/api'
import { GuestDietaryEditor, type GuestDietaryValue } from '../components/GuestDietaryEditor'
import { formatDateRange, formatDateTime } from '../lib/dates'
import type { PublicRsvpView } from '../lib/types'

export const Route = createFileRoute('/rsvp/$token')({
  validateSearch: (search: Record<string, unknown>): { preview?: boolean } => ({
    preview: search.preview === '1' || search.preview === 1 || search.preview === true,
  }),
  component: PublicRsvpPage,
})

type Status = 'pending' | 'attending' | 'declined'

function PublicRsvpPage() {
  const { token } = Route.useParams()
  const { preview: isPreview = false } = Route.useSearch()
  const [data, setData] = useState<PublicRsvpView | null>(null)
  const [statuses, setStatuses] = useState<Record<string, Status>>({})
  const [dietary, setDietary] = useState<Record<string, GuestDietaryValue>>({})
  const [needsAcc, setNeedsAcc] = useState(false)
  const [showTravel, setShowTravel] = useState(false)
  const [arrivalAt, setArrivalAt] = useState('')
  const [arrivalMode, setArrivalMode] = useState('flight')
  const [arrivalNotes, setArrivalNotes] = useState('')
  const [departureAt, setDepartureAt] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [isDirty, setIsDirty] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function markDirty() {
    setIsDirty(true)
    setSaved(false)
  }

  useEffect(() => {
    apiFetch<PublicRsvpView>(`/public/rsvp/${token}`, { skipAuth: true })
      .then((res) => {
        setData(res)
        const sMap: Record<string, Status> = {}
        for (const r of res.rsvps) {
          sMap[`${r.event_id}:${r.guest_id}`] = r.status
        }
        setStatuses(sMap)
        const dMap: Record<string, GuestDietaryValue> = {}
        for (const g of res.guests) {
          dMap[g.id] = {
            dietary_pref: g.dietary_pref ?? 'unspecified',
            allergies: g.allergies ?? '',
            dietary_notes: g.dietary_notes ?? '',
          }
        }
        setDietary(dMap)
        const hasAcc = res.household.needs_accommodation === 1
        const hasTravel = Boolean(
          res.household.arrival_at || res.household.arrival_notes || res.household.departure_at,
        )
        setNeedsAcc(hasAcc)
        setShowTravel(hasAcc || hasTravel)
        setArrivalAt(res.household.arrival_at ?? '')
        setArrivalMode(res.household.arrival_mode ?? 'flight')
        setArrivalNotes(res.household.arrival_notes ?? '')
        setDepartureAt(res.household.departure_at ?? '')
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Invalid RSVP link'))
      .finally(() => setLoading(false))
  }, [token])

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!data || isPreview) return
    setSaving(true)
    setError(null)
    setSaved(false)

    const rsvps = []
    for (const ev of data.invited_events) {
      for (const g of data.guests) {
        const status = statuses[`${ev.id}:${g.id}`] ?? 'pending'
        rsvps.push({ event_id: ev.id, guest_id: g.id, status })
      }
    }

    const guest_dietary = data.guests.map((g) => {
      const entry = dietary[g.id]
      return {
        guest_id: g.id,
        dietary_pref: entry?.dietary_pref ?? 'unspecified',
        allergies: entry?.allergies?.trim() || null,
        dietary_notes: entry?.dietary_notes?.trim() || null,
      }
    })

    try {
      await apiFetch(`/public/rsvp/${token}`, {
        method: 'PUT',
        skipAuth: true,
        body: JSON.stringify({
          rsvps,
          guest_dietary,
          needs_accommodation: needsAcc,
          arrival_at: arrivalAt || null,
          arrival_mode: arrivalMode || null,
          arrival_notes: arrivalNotes || null,
          departure_at: departureAt || null,
        }),
      })
      setSaved(true)
      setIsDirty(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save RSVP')
    } finally {
      setSaving(false)
    }
  }

  function markAllAttending(eventId: string) {
    if (!data) return
    markDirty()
    setStatuses((prev) => {
      const next = { ...prev }
      for (const g of data.guests) {
        next[`${eventId}:${g.id}`] = 'attending'
      }
      return next
    })
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ivory text-sm text-ink-muted">
        <span className="editorial-kicker text-gold-dark">Loading your invitation…</span>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-ivory px-4">
        <div className="max-w-sm rounded-[4px] border border-gold/50 bg-ivory-light p-8 text-center">
          <BaraatMonogram size={36} className="mx-auto text-gold-dark" />
          <h1 className="font-display mt-3 text-2xl font-medium text-ink">Invitation not found</h1>
          <p className="mt-1.5 text-sm text-ink-muted">
            {error || 'Please ask the hosts to resend your RSVP link.'}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-ivory pb-28 text-ink sm:pb-16">
      <div className="bg-royal-gradient relative overflow-hidden border-b border-gold/40 px-5 py-12 text-center text-ivory sm:py-16">
        <div className="relative mx-auto max-w-2xl">
          <BaraatMonogram size={44} className="mx-auto text-gold" />
          <p className="editorial-kicker mt-4 text-[10px] text-gold">You&apos;re Invited</p>
          <h1 className="font-display mt-2 text-4xl font-normal tracking-wide sm:text-5xl">
            {data.wedding_title}
          </h1>
          <OrnamentDivider tone="gold" width="w-32" className="mx-auto my-4" />
          <p className="editorial-kicker text-[11px] text-ivory/80">
            {[
              data.wedding_city,
              formatDateRange(data.wedding_start_date, data.wedding_end_date),
            ]
              .filter(Boolean)
              .join(' • ')}
          </p>
          <p className="font-display mt-5 text-xl italic text-gold-light">
            Warm welcome, {data.household.name}
          </p>
          {data.wedding_start_date && (
            <div className="mt-8 border-t border-gold/25 pt-7">
              <CountdownClock targetDate={data.wedding_start_date} variant="dark" />
            </div>
          )}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mx-auto max-w-2xl space-y-5 px-4 pt-6">
        {isPreview && (
          <div
            role="note"
            className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900"
          >
            <Eye className="h-4 w-4 shrink-0 text-amber-700" />
            Preview mode — this is what guests see. Submitting is disabled so real RSVPs
            aren&apos;t changed.
          </div>
        )}
        {data.invited_events.length === 0 ? (
          <div className="rounded-xl border border-stone-200 bg-white p-6 text-center text-sm text-stone-600">
            No events have been assigned to your household yet. Check back soon!
          </div>
        ) : (
          data.invited_events.map((ev) => {
            const respondedCount = data.guests.filter((g) => {
              const s = statuses[`${ev.id}:${g.id}`] ?? 'pending'
              return s === 'attending' || s === 'declined'
            }).length
            const formattedTime = formatDateTime(ev.starts_at)

            return (
              <div
                key={ev.id}
                className="rounded-[4px] border border-gold/45 bg-ivory-light p-5 sm:p-6"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="font-display text-3xl font-medium text-ink">{ev.name}</h2>
                    {ev.description && (
                      <p className="mt-1 text-sm text-ink-soft">{ev.description}</p>
                    )}
                  </div>
                  {ev.dress_code && (
                    <div className="flex items-center gap-2 rounded-[2px] border border-gold/45 bg-ivory px-2.5 py-1.5">
                      <DressCodeSwatches dressCode={ev.dress_code} category={ev.category} tone="light" />
                      <span className="font-display text-sm italic text-ink">{ev.dress_code}</span>
                    </div>
                  )}
                </div>

                <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone-600">
                  {formattedTime && (
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3.5 w-3.5 text-stone-400" />
                      {formattedTime}
                    </span>
                  )}
                  {ev.venue_name && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-stone-400" />
                      {ev.venue_name}
                    </span>
                  )}
                  {ev.venue_map_url && (
                    <a
                      href={ev.venue_map_url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-maroon-800 underline"
                    >
                      Open Map
                    </a>
                  )}
                </div>

                {data.guests.length > 0 && (
                  <div className="mt-4 flex items-center justify-between border-t border-stone-100 pt-3">
                    <span className="text-xs text-stone-500">
                      {respondedCount} of {data.guests.length} replied
                    </span>
                    {data.guests.length > 1 && (
                      <button
                        type="button"
                        onClick={() => markAllAttending(ev.id)}
                        className="text-xs font-medium text-emerald-700 hover:underline"
                      >
                        Mark all attending
                      </button>
                    )}
                  </div>
                )}

                <div className="mt-1 divide-y divide-stone-100">
                  {data.guests.map((g) => {
                    const key = `${ev.id}:${g.id}`
                    const val = statuses[key] ?? 'pending'
                    return (
                      <div
                        key={g.id}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5"
                      >
                        <div>
                          <span className="text-sm font-medium text-stone-900">{g.full_name}</span>
                          {g.is_child === 1 && (
                            <span className="ml-1.5 rounded bg-stone-100 px-1.5 py-0.5 text-[10px] font-medium text-stone-600">
                              Kid
                            </span>
                          )}
                        </div>
                        <div
                          className="flex w-full gap-2 sm:w-auto sm:gap-1.5"
                          role="group"
                          aria-label={`RSVP for ${g.full_name}`}
                        >
                          <button
                            type="button"
                            aria-pressed={val === 'attending'}
                            onClick={() => {
                              markDirty()
                              setStatuses((prev) => ({ ...prev, [key]: 'attending' }))
                            }}
                            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 text-sm font-semibold transition sm:flex-none sm:gap-1 sm:py-1.5 sm:text-xs ${
                              val === 'attending'
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'bg-stone-100 text-stone-700 hover:bg-emerald-50 hover:text-emerald-800'
                            }`}
                          >
                            {val === 'attending' && <Check className="h-3.5 w-3.5" />}
                            Attending
                          </button>
                          <button
                            type="button"
                            aria-pressed={val === 'declined'}
                            onClick={() => {
                              markDirty()
                              setStatuses((prev) => ({ ...prev, [key]: 'declined' }))
                            }}
                            className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2.5 text-sm font-semibold transition sm:flex-none sm:gap-1 sm:py-1.5 sm:text-xs ${
                              val === 'declined'
                                ? 'bg-rose-700 text-white shadow-xs'
                                : 'bg-stone-100 text-stone-700 hover:bg-rose-50 hover:text-rose-800'
                            }`}
                          >
                            {val === 'declined' && <X className="h-3.5 w-3.5" />}
                            Decline
                          </button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })
        )}

        {/* Dietary preferences */}
        {data.guests.length > 0 && (
          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
            <h3 className="text-base font-bold text-stone-900">Dietary Preferences &amp; Allergies</h3>
            <p className="mt-0.5 text-xs text-stone-500">
              Help our caterers plan accurately — select meal preferences and flag any food allergies.
            </p>
            <div className="mt-3 space-y-2.5">
              {data.guests.map((g) => (
                <GuestDietaryEditor
                  key={g.id}
                  idPrefix={`rsvp-diet-${g.id}`}
                  guestName={g.full_name}
                  isChild={g.is_child === 1}
                  compact
                  value={
                    dietary[g.id] ?? {
                      dietary_pref: 'unspecified',
                      allergies: '',
                      dietary_notes: '',
                    }
                  }
                  onChange={(next) => {
                    markDirty()
                    setDietary((prev) => ({ ...prev, [g.id]: next }))
                  }}
                />
              ))}
            </div>
          </div>
        )}

        {/* Travel & Accommodation */}
        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
          <div className="flex items-center gap-2">
            <Plane className="h-4 w-4 text-saffron-600" />
            <h3 className="text-base font-bold text-stone-900">Travel &amp; Stay</h3>
          </div>
          <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm text-stone-800">
            <input
              type="checkbox"
              checked={needsAcc}
              onChange={(e) => {
                const checked = e.target.checked
                markDirty()
                setNeedsAcc(checked)
                if (checked) setShowTravel(true)
              }}
              className="h-4 w-4 rounded border-stone-300 text-maroon-800"
            />
            We need hotel accommodation
          </label>

          {!showTravel && (
            <button
              type="button"
              onClick={() => setShowTravel(true)}
              className="mt-2 text-xs font-medium text-maroon-800 hover:underline"
            >
              + Share arrival or departure details
            </button>
          )}

          {showTravel && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="rsvp-arrival-at"
                  className="mb-1 block text-xs font-medium text-stone-600"
                >
                  Arrival date &amp; time
                </label>
                <input
                  id="rsvp-arrival-at"
                  type="datetime-local"
                  value={arrivalAt}
                  onChange={(e) => {
                    markDirty()
                    setArrivalAt(e.target.value)
                  }}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:py-1.5 sm:text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="rsvp-arrival-mode"
                  className="mb-1 block text-xs font-medium text-stone-600"
                >
                  Mode
                </label>
                <select
                  id="rsvp-arrival-mode"
                  value={arrivalMode}
                  onChange={(e) => {
                    markDirty()
                    setArrivalMode(e.target.value)
                  }}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:py-1.5 sm:text-sm"
                >
                  <option value="flight">Flight</option>
                  <option value="train">Train</option>
                  <option value="road">Road / Car</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="rsvp-arrival-notes"
                  className="mb-1 block text-xs font-medium text-stone-600"
                >
                  Flight / Train number
                </label>
                <input
                  id="rsvp-arrival-notes"
                  value={arrivalNotes}
                  onChange={(e) => {
                    markDirty()
                    setArrivalNotes(e.target.value)
                  }}
                  placeholder="e.g. AI-102 or 12951"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:py-1.5 sm:text-sm"
                />
              </div>
              <div>
                <label
                  htmlFor="rsvp-departure-at"
                  className="mb-1 block text-xs font-medium text-stone-600"
                >
                  Departure date &amp; time
                </label>
                <input
                  id="rsvp-departure-at"
                  type="datetime-local"
                  value={departureAt}
                  onChange={(e) => {
                    markDirty()
                    setDepartureAt(e.target.value)
                  }}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:py-1.5 sm:text-sm"
                />
              </div>
            </div>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {error}
          </div>
        )}

        {saved && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
          >
            <CheckCircle2 className="h-5 w-5" />
            Your RSVP has been saved. You can reopen this link anytime to make changes.
          </div>
        )}

        <div className="sticky bottom-3 z-20 rounded-2xl border border-stone-200/80 bg-white/95 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-lg backdrop-blur sm:static sm:border-0 sm:bg-transparent sm:p-0 sm:shadow-none sm:backdrop-blur-none">
          {data.invited_events.length > 0 && data.guests.length > 0 && (
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-stone-600">
              <span>
                Responding to{' '}
                <span className="font-semibold tabular-nums text-stone-900">
                  {
                    data.invited_events.filter((ev) =>
                      data.guests.some((g) => {
                        const s = statuses[`${ev.id}:${g.id}`] ?? 'pending'
                        return s === 'attending' || s === 'declined'
                      }),
                    ).length
                  }
                </span>{' '}
                of <span className="tabular-nums">{data.invited_events.length}</span> invited event
                {data.invited_events.length === 1 ? '' : 's'}
              </span>
              {isDirty && !isPreview && (
                <span className="rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-800 ring-1 ring-amber-200">
                  Unsaved changes
                </span>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={saving || isPreview}
            className="w-full rounded-xl bg-maroon-800 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-maroon-900 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isPreview
              ? 'Save RSVP (preview mode)'
              : saving
                ? 'Saving RSVP...'
                : 'Save RSVP & Travel Details'}
          </button>
        </div>

        <p className="pt-2 text-center text-xs text-stone-500">Powered by Baraat</p>
      </form>
    </div>
  )
}
