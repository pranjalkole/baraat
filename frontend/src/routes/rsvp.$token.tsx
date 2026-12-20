import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState, type FormEvent } from 'react'
import { Calendar, CheckCircle2, MapPin, Plane, Sparkles } from 'lucide-react'
import { apiFetch } from '../lib/api'
import { GuestDietaryEditor, type GuestDietaryValue } from '../components/GuestDietaryEditor'
import { formatDateRange, formatDateTime } from '../lib/dates'
import type { PublicRsvpView } from '../lib/types'

export const Route = createFileRoute('/rsvp/$token')({
  component: PublicRsvpPage,
})

type Status = 'pending' | 'attending' | 'declined'

function PublicRsvpPage() {
  const { token } = Route.useParams()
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
  const [error, setError] = useState<string | null>(null)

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
    if (!data) return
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
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save RSVP')
    } finally {
      setSaving(false)
    }
  }

  function markAllAttending(eventId: string) {
    if (!data) return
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
      <div className="flex min-h-screen items-center justify-center bg-saffron-50 text-sm text-stone-600">
        Loading your invitation...
      </div>
    )
  }

  if (!data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-saffron-50 px-4">
        <div className="max-w-sm rounded-2xl border border-stone-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-lg font-semibold text-stone-900">Invitation not found</h1>
          <p className="mt-1 text-sm text-stone-600">
            {error || 'Please ask the hosts to resend your RSVP link.'}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-saffron-50 via-stone-50 to-stone-100 pb-16">
      <div className="bg-maroon-800 px-4 py-8 text-center text-white">
        <div className="mx-auto mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-amber-200">
          <Sparkles className="h-3.5 w-3.5" />
          You&apos;re Invited
        </div>
        <h1 className="text-2xl font-bold sm:text-3xl">{data.wedding_title}</h1>
        <p className="mt-1 text-sm text-amber-100">
          {[
            data.wedding_city,
            formatDateRange(data.wedding_start_date, data.wedding_end_date),
          ]
            .filter(Boolean)
            .join(' • ')}
        </p>
        <p className="mt-3 text-sm text-white/90">
          Warm welcome, <span className="font-semibold">{data.household.name}</span>
        </p>
      </div>

      <form onSubmit={handleSubmit} className="mx-auto max-w-2xl space-y-5 px-4 pt-6">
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
                className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-stone-900">{ev.name}</h2>
                    {ev.description && (
                      <p className="mt-0.5 text-sm text-stone-600">{ev.description}</p>
                    )}
                  </div>
                  {ev.dress_code && (
                    <span className="rounded-full bg-saffron-50 px-2.5 py-0.5 text-xs font-medium text-saffron-600">
                      {ev.dress_code}
                    </span>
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
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setStatuses((prev) => ({ ...prev, [key]: 'attending' }))}
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                              val === 'attending'
                                ? 'bg-emerald-600 text-white'
                                : 'bg-stone-100 text-stone-700 hover:bg-emerald-50'
                            }`}
                          >
                            Attending
                          </button>
                          <button
                            type="button"
                            onClick={() => setStatuses((prev) => ({ ...prev, [key]: 'declined' }))}
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                              val === 'declined'
                                ? 'bg-rose-600 text-white'
                                : 'bg-stone-100 text-stone-700 hover:bg-rose-50'
                            }`}
                          >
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
                  onChange={(next) => setDietary((prev) => ({ ...prev, [g.id]: next }))}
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
                  onChange={(e) => setArrivalAt(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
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
                  onChange={(e) => setArrivalMode(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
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
                  onChange={(e) => setArrivalNotes(e.target.value)}
                  placeholder="e.g. AI-102 or 12951"
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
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
                  onChange={(e) => setDepartureAt(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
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

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-xl bg-maroon-800 px-4 py-3 text-sm font-semibold text-white shadow-sm hover:bg-maroon-900 disabled:opacity-60"
        >
          {saving ? 'Saving RSVP...' : 'Save RSVP & Travel Details'}
        </button>
      </form>
    </div>
  )
}
