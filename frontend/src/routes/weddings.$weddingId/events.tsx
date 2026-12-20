import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState, type FormEvent } from 'react'
import { Calendar, Layers, MapPin, Pencil, Plus, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { AlertBanner, EmptyState, LoadingSkeleton, PageHeader } from '../../components/ui'
import { apiFetch } from '../../lib/api'
import { formatDateTime } from '../../lib/dates'
import { formatEventCategory, formatTemplateName } from '../../lib/labels'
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

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')
  const [editCategory, setEditCategory] = useState<'pre_wedding' | 'ceremony' | 'reception' | 'other'>(
    'pre_wedding',
  )
  const [editStartsAt, setEditStartsAt] = useState('')
  const [editVenueName, setEditVenueName] = useState('')
  const [editVenueMapUrl, setEditVenueMapUrl] = useState('')
  const [editDressCode, setEditDressCode] = useState('')
  const [editDescription, setEditDescription] = useState('')
  const [editSaving, setEditSaving] = useState(false)

  function startEdit(ev: WeddingEvent) {
    setEditingId(ev.id)
    setEditName(ev.name)
    setEditCategory(ev.category)
    setEditStartsAt(ev.starts_at ?? '')
    setEditVenueName(ev.venue_name ?? '')
    setEditVenueMapUrl(ev.venue_map_url ?? '')
    setEditDressCode(ev.dress_code ?? '')
    setEditDescription(ev.description ?? '')
    setError(null)
  }

  async function handleSaveEdit(e: FormEvent, eventId: string) {
    e.preventDefault()
    setEditSaving(true)
    setError(null)
    try {
      const updated = await apiFetch<WeddingEvent>(`/weddings/${weddingId}/events/${eventId}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: editName.trim(),
          category: editCategory,
          // Send empty strings (not null) so backend overwrites rather than preserving old value.
          starts_at: editStartsAt.trim(),
          venue_name: editVenueName.trim(),
          venue_map_url: editVenueMapUrl.trim(),
          dress_code: editDressCode.trim(),
          description: editDescription.trim(),
        }),
      })
      setEvents((prev) => prev.map((item) => (item.id === eventId ? updated : item)))
      setEditingId(null)
      setMessage(`Updated "${updated.name}".`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update event.')
    } finally {
      setEditSaving(false)
    }
  }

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
      const createdName = name
      setName('')
      setStartsAt('')
      setVenueName('')
      setVenueMapUrl('')
      setDressCode('')
      setDescription('')
      setShowAdd(false)
      setMessage(`Added "${createdName}".`)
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
      const deletedName = deleteTarget.name
      await apiFetch(`/weddings/${weddingId}/events/${deleteTarget.id}`, { method: 'DELETE' })
      setDeleteTarget(null)
      setMessage(`Deleted "${deletedName}".`)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete event.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Events Schedule"
        description="Add or combine events from any tradition. Guests see these details on their RSVP link."
        actions={
          <>
            <div className="flex w-full min-w-0 items-center gap-1.5 rounded-lg border border-stone-200 bg-white p-1 sm:w-auto">
              <Layers className="ml-1.5 h-4 w-4 shrink-0 text-stone-400" />
              <select
                aria-label="Choose a tradition template to add events from"
                value={applyTplId}
                onChange={(e) => setApplyTplId(e.target.value)}
                className="min-w-0 flex-1 bg-transparent py-1 pr-2 text-base font-medium text-stone-700 sm:py-0 sm:text-xs"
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
                className="shrink-0 rounded-md bg-saffron-700 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-saffron-800 disabled:opacity-40 sm:px-2.5 sm:py-1"
              >
                {applying ? 'Adding...' : 'Apply'}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-maroon-800 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-maroon-900"
            >
              <Plus className="h-4 w-4" />
              Add Event
            </button>
          </>
        }
      />

      {error && <AlertBanner kind="error">{error}</AlertBanner>}

      {message && (
        <AlertBanner kind="success" onDismiss={() => setMessage(null)}>
          {message}
        </AlertBanner>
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
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:py-1.5 sm:text-sm"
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
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:py-1.5 sm:text-sm"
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
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:py-1.5 sm:text-sm"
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
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:py-1.5 sm:text-sm"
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
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:py-1.5 sm:text-sm"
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
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:py-1.5 sm:text-sm"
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
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:py-1.5 sm:text-sm"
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
        <LoadingSkeleton variant="rows" count={4} label="Loading events..." />
      ) : events.length === 0 ? (
        <EmptyState
          icon={<Calendar className="h-5 w-5" />}
          title="No events yet"
          description="Add your first event manually, or choose a tradition template above to populate a full schedule in one click."
          actions={
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-maroon-800 px-4 py-2 text-sm font-semibold text-white transition hover:bg-maroon-900"
            >
              <Plus className="h-4 w-4" />
              Add Event
            </button>
          }
        />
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
            const isEditing = editingId === ev.id

            if (isEditing) {
              return (
                <form
                  key={ev.id}
                  onSubmit={(e) => handleSaveEdit(e, ev.id)}
                  className="space-y-3 rounded-xl border border-saffron-500 bg-white p-4 shadow-xs"
                >
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor={`edit-ev-name-${ev.id}`}
                        className="mb-1 block text-xs font-medium text-stone-600"
                      >
                        Event Name
                      </label>
                      <input
                        id={`edit-ev-name-${ev.id}`}
                        required
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:py-1.5 sm:text-sm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`edit-ev-cat-${ev.id}`}
                        className="mb-1 block text-xs font-medium text-stone-600"
                      >
                        Category
                      </label>
                      <select
                        id={`edit-ev-cat-${ev.id}`}
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value as typeof editCategory)}
                        className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:py-1.5 sm:text-sm"
                      >
                        <option value="pre_wedding">Pre-Wedding</option>
                        <option value="ceremony">Ceremony</option>
                        <option value="reception">Reception</option>
                        <option value="other">Other</option>
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor={`edit-ev-starts-${ev.id}`}
                        className="mb-1 block text-xs font-medium text-stone-600"
                      >
                        Date &amp; Time
                      </label>
                      <input
                        id={`edit-ev-starts-${ev.id}`}
                        type="datetime-local"
                        value={editStartsAt}
                        onChange={(e) => setEditStartsAt(e.target.value)}
                        className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:py-1.5 sm:text-sm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`edit-ev-venue-${ev.id}`}
                        className="mb-1 block text-xs font-medium text-stone-600"
                      >
                        Venue Name
                      </label>
                      <input
                        id={`edit-ev-venue-${ev.id}`}
                        value={editVenueName}
                        onChange={(e) => setEditVenueName(e.target.value)}
                        placeholder="Courtyard Lawn"
                        className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:py-1.5 sm:text-sm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`edit-ev-map-${ev.id}`}
                        className="mb-1 block text-xs font-medium text-stone-600"
                      >
                        Google Maps URL
                      </label>
                      <input
                        id={`edit-ev-map-${ev.id}`}
                        value={editVenueMapUrl}
                        onChange={(e) => setEditVenueMapUrl(e.target.value)}
                        placeholder="https://maps.google.com/..."
                        className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:py-1.5 sm:text-sm"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`edit-ev-dress-${ev.id}`}
                        className="mb-1 block text-xs font-medium text-stone-600"
                      >
                        Dress Code
                      </label>
                      <input
                        id={`edit-ev-dress-${ev.id}`}
                        value={editDressCode}
                        onChange={(e) => setEditDressCode(e.target.value)}
                        placeholder="Chaniya Choli / Yellow"
                        className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:py-1.5 sm:text-sm"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor={`edit-ev-desc-${ev.id}`}
                      className="mb-1 block text-xs font-medium text-stone-600"
                    >
                      Description
                    </label>
                    <input
                      id={`edit-ev-desc-${ev.id}`}
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      placeholder="Short note shown to guests on the RSVP page"
                      className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:py-1.5 sm:text-sm"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      disabled={editSaving}
                      className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-700"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={editSaving}
                      className="rounded-lg bg-maroon-800 px-4 py-1.5 text-sm font-semibold text-white disabled:opacity-60"
                    >
                      {editSaving ? 'Saving...' : 'Save Changes'}
                    </button>
                  </div>
                </form>
              )
            }

            return (
              <div
                key={ev.id}
                className="flex flex-wrap items-start justify-between gap-4 rounded-xl border border-stone-200 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-semibold text-stone-900">{ev.name}</h3>
                    {ev.dress_code && (
                      <span className="rounded-full bg-saffron-50 px-2.5 py-0.5 text-[11px] font-medium text-saffron-700 ring-1 ring-saffron-200/70">
                        {ev.dress_code}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-500">
                    <span>{formatEventCategory(ev.category)}</span>
                    {sourceTemplate && (
                      <>
                        <span aria-hidden="true" className="text-stone-300">
                          ·
                        </span>
                        <span className="text-saffron-700">
                          {formatTemplateName(sourceTemplate, templates)}
                        </span>
                      </>
                    )}
                  </div>
                  {ev.description && <p className="text-sm text-stone-600">{ev.description}</p>}
                  <div className="flex flex-wrap items-center gap-3 text-xs text-stone-500">
                    {formattedTime ? (
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {formattedTime}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => startEdit(ev)}
                        className="inline-flex items-center gap-1 rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-700 hover:bg-amber-100"
                      >
                        <Calendar className="h-3 w-3" />
                        Date TBD — add
                      </button>
                    )}
                    {ev.venue_name ? (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5" />
                        {ev.venue_name}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => startEdit(ev)}
                        className="inline-flex items-center gap-1 rounded bg-stone-100 px-1.5 py-0.5 text-[11px] font-medium text-stone-600 hover:bg-stone-200"
                      >
                        <MapPin className="h-3 w-3" />
                        Venue TBD
                      </button>
                    )}
                    {ritualTags.map((tag) => (
                      <span key={tag} className="rounded bg-stone-100 px-1.5 py-0.5 text-[10px]">
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={() => startEdit(ev)}
                    aria-label={`Edit ${ev.name}`}
                    className="rounded-lg p-2 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700 sm:p-1.5"
                    title="Edit event details"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(ev)}
                    aria-label={`Delete ${ev.name}`}
                    className="rounded-lg p-2 text-stone-400 transition hover:bg-red-50 hover:text-red-600 sm:p-1.5"
                    title="Delete event"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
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
