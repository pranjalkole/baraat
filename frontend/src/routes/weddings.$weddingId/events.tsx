import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState, type FormEvent } from 'react'
import { Calendar, Layers, MapPin, Plus, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { apiFetch } from '../../lib/api'
import { formatDateTime } from '../../lib/dates'
import type { CulturalTemplate, WeddingEvent } from '../../lib/types'

export const Route = createFileRoute('/weddings/$weddingId/events')({
  component: EventsPage,
})

function EventsPage() {
  const { weddingId } = Route.useParams()
  const [events, setEvents] = useState<WeddingEvent[]>([])
  const [templates, setTemplates] = useState<CulturalTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [applyTplId, setApplyTplId] = useState('')
  const [applying, setApplying] = useState(false)
  const [saving, setSaving] = useState(false)
  const [name, setName] = useState('')
  const [category, setCategory] = useState<'pre_wedding' | 'ceremony' | 'reception' | 'other'>(
    'pre_wedding',
  )
  const [startsAt, setStartsAt] = useState('')
  const [venueName, setVenueName] = useState('')
  const [venueMapUrl, setVenueMapUrl] = useState('')
  const [dressCode, setDressCode] = useState('')
  const [description, setDescription] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<WeddingEvent | null>(null)
  const [deleting, setDeleting] = useState(false)

  async function load() {
    try {
      setError(null)
      const [evs, tpls] = await Promise.all([
        apiFetch<WeddingEvent[]>(`/weddings/${weddingId}/events`),
        apiFetch<CulturalTemplate[]>('/templates', { skipAuth: true }),
      ])
      setEvents(evs)
      setTemplates(tpls.filter((t) => t.events.length > 0))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load events.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [weddingId])

  async function handleAdd(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await apiFetch(`/weddings/${weddingId}/events`, {
        method: 'POST',
        body: JSON.stringify({
          name,
          category,
          starts_at: startsAt || null,
          venue_name: venueName || null,
          venue_map_url: venueMapUrl || null,
          dress_code: dressCode || null,
          description: description || null,
        }),
      })
      setName('')
      setStartsAt('')
      setVenueName('')
      setVenueMapUrl('')
      setDressCode('')
      setDescription('')
      setShowAdd(false)
      setMessage(`Added "${name}".`)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create event.')
    } finally {
      setSaving(false)
    }
  }

  async function handleApplyTemplate() {
    if (!applyTplId) return
    setApplying(true)
    setError(null)
    try {
      const created = await apiFetch<WeddingEvent[]>(
        `/weddings/${weddingId}/events/apply-template`,
        {
          method: 'POST',
          body: JSON.stringify({ template_id: applyTplId }),
        },
      )
      setMessage(`Added ${created.length} new event(s) from template (duplicates skipped).`)
      setApplyTplId('')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not apply template.')
    } finally {
      setApplying(false)
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    setError(null)
    try {
      await apiFetch(`/weddings/${weddingId}/events/${deleteTarget.id}`, { method: 'DELETE' })
      setDeleteTarget(null)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete event.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-stone-900">Events Schedule</h2>
          <p className="text-sm text-stone-600">
            Add or combine events from any tradition. Guests see these details on their RSVP link.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white p-1">
            <Layers className="ml-1.5 h-4 w-4 text-stone-400" />
            <select
              aria-label="Choose a tradition template to add events from"
              value={applyTplId}
              onChange={(e) => setApplyTplId(e.target.value)}
              className="bg-transparent pr-2 text-xs font-medium text-stone-700 focus:outline-none"
            >
              <option value="">Add events from a tradition…</option>
              {templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!applyTplId || applying}
              onClick={handleApplyTemplate}
              className="rounded-md bg-saffron-500 px-2.5 py-1 text-xs font-semibold text-white disabled:opacity-40"
            >
              {applying ? 'Adding...' : 'Apply'}
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-maroon-800 px-3.5 py-2 text-sm font-semibold text-white hover:bg-maroon-900"
          >
            <Plus className="h-4 w-4" />
            Add Event
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700"
        >
          {error}
        </div>
      )}

      {message && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-800"
        >
          {message}
        </div>
      )}

      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="space-y-3 rounded-xl border border-stone-200 bg-white p-5"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="ev-name"
                className="mb-1 block text-xs font-medium text-stone-600"
              >
                Event Name
              </label>
              <input
                id="ev-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Garba Night / Jaggo"
                className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="ev-category"
                className="mb-1 block text-xs font-medium text-stone-600"
              >
                Category
              </label>
              <select
                id="ev-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as typeof category)}
                className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
              >
                <option value="pre_wedding">Pre-Wedding</option>
                <option value="ceremony">Ceremony</option>
                <option value="reception">Reception</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="ev-starts-at"
                className="mb-1 block text-xs font-medium text-stone-600"
              >
                Date &amp; Time
              </label>
              <input
                id="ev-starts-at"
                type="datetime-local"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="ev-venue"
                className="mb-1 block text-xs font-medium text-stone-600"
              >
                Venue Name
              </label>
              <input
                id="ev-venue"
                value={venueName}
                onChange={(e) => setVenueName(e.target.value)}
                placeholder="Courtyard Lawn"
                className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="ev-map-url"
                className="mb-1 block text-xs font-medium text-stone-600"
              >
                Google Maps URL
              </label>
              <input
                id="ev-map-url"
                value={venueMapUrl}
                onChange={(e) => setVenueMapUrl(e.target.value)}
                placeholder="https://maps.google.com/..."
                className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="ev-dress-code"
                className="mb-1 block text-xs font-medium text-stone-600"
              >
                Dress Code
              </label>
              <input
                id="ev-dress-code"
                value={dressCode}
                onChange={(e) => setDressCode(e.target.value)}
                placeholder="Chaniya Choli / Yellow"
                className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
              />
            </div>
          </div>
          <div>
            <label
              htmlFor="ev-description"
              className="mb-1 block text-xs font-medium text-stone-600"
            >
              Description
            </label>
            <input
              id="ev-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short note shown to guests on the RSVP page"
              className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-maroon-800 px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Event'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="py-10 text-center text-sm text-stone-500">Loading events...</div>
      ) : events.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white p-10 text-center">
          <Calendar className="mx-auto h-9 w-9 text-saffron-500" />
          <h3 className="mt-2.5 text-base font-semibold text-stone-900">No events yet</h3>
          <p className="mt-1 text-sm text-stone-600">
            Add your first event manually, or choose a tradition template above to populate a full
            schedule in one click.
          </p>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-maroon-800 px-4 py-2 text-sm font-semibold text-white hover:bg-maroon-900"
          >
            <Plus className="h-4 w-4" />
            Add Event
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {events.map((ev) => {
            let sourceTemplate: string | null = null
            let ritualTags: string[] = []
            try {
              const meta = JSON.parse(ev.metadata_json || '{}')
              sourceTemplate = meta.source_template || null
              ritualTags = Array.isArray(meta.ritual_tags) ? meta.ritual_tags : []
            } catch {
              // ignore invalid metadata
            }

            const formattedTime = formatDateTime(ev.starts_at)

            return (
              <div
                key={ev.id}
                className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-stone-200 bg-white p-4"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-stone-900">{ev.name}</h3>
                    <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium capitalize text-stone-600">
                      {ev.category.replace('_', ' ')}
                    </span>
                    {sourceTemplate && (
                      <span className="rounded-full bg-saffron-50 px-2 py-0.5 text-[11px] font-medium text-saffron-600">
                        {sourceTemplate}
                      </span>
                    )}
                    {ev.dress_code && (
                      <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                        {ev.dress_code}
                      </span>
                    )}
                  </div>
                  {ev.description && <p className="text-sm text-stone-600">{ev.description}</p>}
                  <div className="flex flex-wrap items-center gap-3 text-xs text-stone-500">
                    {formattedTime && (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {formattedTime}
                      </span>
                    )}
                    {ev.venue_name && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {ev.venue_name}
                      </span>
                    )}
                    {ritualTags.map((tag) => (
                      <span key={tag} className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px]">
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(ev)}
                  aria-label={`Delete ${ev.name}`}
                  className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                  title="Delete event"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            )
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.name ?? 'event'}?`}
        description="This removes the event along with any guest invites and RSVP responses for it. This cannot be undone."
        confirmLabel="Delete event"
        destructive
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
