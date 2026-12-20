import { createFileRoute, Link } from '@tanstack/react-router'
import { useEffect, useState, type FormEvent } from 'react'
import { Calendar, Layers, MapPin, Pencil, Plus, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { DressCodeSwatches } from '../../components/editorial'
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
        title="Event"
        italicAccent="Timeline"
        description="Curate ceremonies, venues, and attire palettes from any tradition. Guests view these on their personal RSVP link."
        actions={
          <>
            <div className="flex w-full min-w-0 items-center gap-1.5 rounded-[3px] border border-gold/50 bg-ivory-light p-1 sm:w-auto">
              <Layers className="ml-2 h-3.5 w-3.5 shrink-0 text-gold-dark" />
              <select
                aria-label="Choose a tradition template to add events from"
                value={applyTplId}
                onChange={(e) => setApplyTplId(e.target.value)}
                className="min-w-0 flex-1 bg-transparent py-1.5 pr-2 text-sm text-ink sm:py-1 sm:text-xs"
              >
                <option value="">Add from tradition…</option>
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
                className="min-h-[34px] shrink-0 rounded-[2px] border border-gold-dark/60 bg-gold/20 px-3 py-1 text-[10px] font-medium uppercase tracking-[0.14em] text-ink transition hover:bg-gold/35 disabled:opacity-40"
              >
                {applying ? 'Adding…' : 'Apply'}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-[3px] bg-burgundy-900 px-4 py-2 text-xs font-medium uppercase tracking-[0.15em] text-ivory transition hover:bg-burgundy-800"
            >
              <Plus className="h-3.5 w-3.5 text-gold" />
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
          className="space-y-4 rounded-[4px] border border-gold/55 bg-ivory-light p-6"
        >
          <p className="editorial-kicker text-[10px] text-gold-dark">New Ceremony</p>
          <div className="grid gap-3.5 sm:grid-cols-3">
            <div>
              <label
                htmlFor="ev-name"
                className="editorial-kicker mb-1 block text-[10px] text-ink-soft"
              >
                Event Name
              </label>
              <input
                id="ev-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Garba Night / Jaggo"
                className="min-h-[42px] w-full rounded-[3px] border border-gold/50 bg-white px-3 py-2 text-sm text-ink"
              />
            </div>
            <div>
              <label
                htmlFor="ev-category"
                className="editorial-kicker mb-1 block text-[10px] text-ink-soft"
              >
                Category
              </label>
              <select
                id="ev-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as typeof category)}
                className="min-h-[42px] w-full rounded-[3px] border border-gold/50 bg-white px-3 py-2 text-sm text-ink"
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
                className="editorial-kicker mb-1 block text-[10px] text-ink-soft"
              >
                Date &amp; Time
              </label>
              <input
                id="ev-starts-at"
                type="datetime-local"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                className="min-h-[42px] w-full rounded-[3px] border border-gold/50 bg-white px-3 py-2 text-sm text-ink"
              />
            </div>
            <div>
              <label
                htmlFor="ev-venue"
                className="editorial-kicker mb-1 block text-[10px] text-ink-soft"
              >
                Venue Name
              </label>
              <input
                id="ev-venue"
                value={venueName}
                onChange={(e) => setVenueName(e.target.value)}
                placeholder="Courtyard Lawn"
                className="min-h-[42px] w-full rounded-[3px] border border-gold/50 bg-white px-3 py-2 text-sm text-ink"
              />
            </div>
            <div>
              <label
                htmlFor="ev-map-url"
                className="editorial-kicker mb-1 block text-[10px] text-ink-soft"
              >
                Google Maps URL
              </label>
              <input
                id="ev-map-url"
                value={venueMapUrl}
                onChange={(e) => setVenueMapUrl(e.target.value)}
                placeholder="https://maps.google.com/…"
                className="min-h-[42px] w-full rounded-[3px] border border-gold/50 bg-white px-3 py-2 text-sm text-ink"
              />
            </div>
            <div>
              <label
                htmlFor="ev-dress-code"
                className="editorial-kicker mb-1 block text-[10px] text-ink-soft"
              >
                Dress Code
              </label>
              <input
                id="ev-dress-code"
                value={dressCode}
                onChange={(e) => setDressCode(e.target.value)}
                placeholder="Emerald & Antique Gold"
                className="min-h-[42px] w-full rounded-[3px] border border-gold/50 bg-white px-3 py-2 text-sm text-ink"
              />
            </div>
          </div>
          <div>
            <label
              htmlFor="ev-description"
              className="editorial-kicker mb-1 block text-[10px] text-ink-soft"
            >
              Attire &amp; Event Notes
            </label>
            <input
              id="ev-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short note shown to guests on their invitation"
              className="min-h-[42px] w-full rounded-[3px] border border-gold/50 bg-white px-3 py-2 text-sm text-ink"
            />
          </div>
          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="min-h-[42px] rounded-[3px] border border-gold/55 px-4 py-2 text-xs font-medium uppercase tracking-[0.14em] text-ink hover:bg-ivory-warm"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] rounded-[3px] bg-burgundy-900 px-5 py-2 text-xs font-medium uppercase tracking-[0.16em] text-ivory hover:bg-burgundy-800 disabled:opacity-60"
            >
              {saving ? 'Saving…' : 'Save Event'}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <LoadingSkeleton variant="cards" count={3} label="Loading events…" />
      ) : events.length === 0 ? (
        <EmptyState
          icon={<Calendar className="h-5 w-5" />}
          title="No events yet"
          description="Add your first ceremony manually, or select a tradition blueprint above to populate a complete ritual sequence."
          actions={
            <button
              type="button"
              onClick={() => setShowAdd(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-[3px] bg-burgundy-900 px-5 py-2.5 text-xs font-medium uppercase tracking-[0.16em] text-ivory hover:bg-burgundy-800"
            >
              <Plus className="h-3.5 w-3.5 text-gold" />
              Add Event
            </button>
          }
        />
      ) : (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {events.map((ev) => {
            let sourceTemplate: string | null = null
            try {
              const meta = JSON.parse(ev.metadata_json || '{}')
              sourceTemplate = meta.source_template || null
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
                  className="space-y-3 rounded-[4px] border border-gold bg-ivory-light p-5 md:col-span-2 lg:col-span-3"
                >
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div>
                      <label
                        htmlFor={`edit-ev-name-${ev.id}`}
                        className="editorial-kicker mb-1 block text-[10px] text-ink-soft"
                      >
                        Event Name
                      </label>
                      <input
                        id={`edit-ev-name-${ev.id}`}
                        required
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        className="min-h-[42px] w-full rounded-[3px] border border-gold/50 bg-white px-3 py-1.5 text-sm text-ink"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`edit-ev-cat-${ev.id}`}
                        className="editorial-kicker mb-1 block text-[10px] text-ink-soft"
                      >
                        Category
                      </label>
                      <select
                        id={`edit-ev-cat-${ev.id}`}
                        value={editCategory}
                        onChange={(e) => setEditCategory(e.target.value as typeof editCategory)}
                        className="min-h-[42px] w-full rounded-[3px] border border-gold/50 bg-white px-3 py-1.5 text-sm text-ink"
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
                        className="editorial-kicker mb-1 block text-[10px] text-ink-soft"
                      >
                        Date &amp; Time
                      </label>
                      <input
                        id={`edit-ev-starts-${ev.id}`}
                        type="datetime-local"
                        value={editStartsAt}
                        onChange={(e) => setEditStartsAt(e.target.value)}
                        className="min-h-[42px] w-full rounded-[3px] border border-gold/50 bg-white px-3 py-1.5 text-sm text-ink"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`edit-ev-venue-${ev.id}`}
                        className="editorial-kicker mb-1 block text-[10px] text-ink-soft"
                      >
                        Venue Name
                      </label>
                      <input
                        id={`edit-ev-venue-${ev.id}`}
                        value={editVenueName}
                        onChange={(e) => setEditVenueName(e.target.value)}
                        placeholder="Courtyard Lawn"
                        className="min-h-[42px] w-full rounded-[3px] border border-gold/50 bg-white px-3 py-1.5 text-sm text-ink"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`edit-ev-map-${ev.id}`}
                        className="editorial-kicker mb-1 block text-[10px] text-ink-soft"
                      >
                        Google Maps URL
                      </label>
                      <input
                        id={`edit-ev-map-${ev.id}`}
                        value={editVenueMapUrl}
                        onChange={(e) => setEditVenueMapUrl(e.target.value)}
                        placeholder="https://maps.google.com/…"
                        className="min-h-[42px] w-full rounded-[3px] border border-gold/50 bg-white px-3 py-1.5 text-sm text-ink"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`edit-ev-dress-${ev.id}`}
                        className="editorial-kicker mb-1 block text-[10px] text-ink-soft"
                      >
                        Dress Code
                      </label>
                      <input
                        id={`edit-ev-dress-${ev.id}`}
                        value={editDressCode}
                        onChange={(e) => setEditDressCode(e.target.value)}
                        placeholder="Emerald & Antique Gold"
                        className="min-h-[42px] w-full rounded-[3px] border border-gold/50 bg-white px-3 py-1.5 text-sm text-ink"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor={`edit-ev-desc-${ev.id}`}
                      className="editorial-kicker mb-1 block text-[10px] text-ink-soft"
                    >
                      Attire &amp; Event Notes
                    </label>
                    <input
                      id={`edit-ev-desc-${ev.id}`}
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      placeholder="Short note shown to guests on their invitation"
                      className="min-h-[42px] w-full rounded-[3px] border border-gold/50 bg-white px-3 py-1.5 text-sm text-ink"
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      disabled={editSaving}
                      className="min-h-[40px] rounded-[3px] border border-gold/55 px-4 py-1.5 text-xs font-medium uppercase tracking-[0.14em] text-ink hover:bg-ivory-warm"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={editSaving}
                      className="min-h-[40px] rounded-[3px] bg-burgundy-900 px-5 py-1.5 text-xs font-medium uppercase tracking-[0.15em] text-ivory hover:bg-burgundy-800 disabled:opacity-60"
                    >
                      {editSaving ? 'Saving…' : 'Save Changes'}
                    </button>
                  </div>
                </form>
              )
            }

            return (
              <article
                key={ev.id}
                className="flex flex-col justify-between rounded-[4px] border border-gold/45 bg-burgundy-900 p-6 text-ivory transition duration-200 hover:border-gold/80"
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span className="editorial-kicker text-[10px] text-gold">
                        {formatEventCategory(ev.category)}
                      </span>
                      {sourceTemplate && (
                        <span className="ml-2 text-[10px] tracking-wide text-ivory/55">
                          · {formatTemplateName(sourceTemplate, templates)}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => startEdit(ev)}
                        aria-label={`Edit ${ev.name}`}
                        title="Edit event"
                        className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-[2px] text-ivory/65 transition hover:bg-white/10 hover:text-gold-light"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(ev)}
                        aria-label={`Delete ${ev.name}`}
                        title="Delete event"
                        className="flex min-h-[34px] min-w-[34px] items-center justify-center rounded-[2px] text-ivory/65 transition hover:bg-rose-950/60 hover:text-rose-200"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  <h3 className="font-display mt-3 text-3xl font-medium leading-tight tracking-tight text-ivory">
                    {ev.name}
                  </h3>

                  <div className="mt-3 flex items-center gap-3">
                    <DressCodeSwatches dressCode={ev.dress_code || ev.name} category={ev.category} tone="dark" />
                    <span className="font-display text-sm italic text-gold-light">
                      {ev.dress_code || 'Add attire note'}
                    </span>
                  </div>

                  {ev.description && (
                    <p className="mt-3 text-sm leading-relaxed text-ivory/75">{ev.description}</p>
                  )}

                  <div className="mt-5 space-y-2 border-t border-gold/20 pt-4 text-xs text-ivory/80">
                    {formattedTime ? (
                      <div className="flex items-center gap-2">
                        <Calendar className="h-3.5 w-3.5 shrink-0 text-gold" />
                        <span>{formattedTime}</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => startEdit(ev)}
                        className="inline-flex items-center gap-2 text-gold-light/90 underline underline-offset-4 hover:text-ivory"
                      >
                        <Calendar className="h-3.5 w-3.5 text-gold" />
                        Date TBD — set timing
                      </button>
                    )}

                    {ev.venue_name ? (
                      <div className="flex items-center gap-2">
                        <MapPin className="h-3.5 w-3.5 shrink-0 text-gold" />
                        <span>{ev.venue_name}</span>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => startEdit(ev)}
                        className="inline-flex items-center gap-2 text-ivory/65 underline underline-offset-4 hover:text-ivory"
                      >
                        <MapPin className="h-3.5 w-3.5 text-gold/70" />
                        Venue TBD — add location
                      </button>
                    )}
                  </div>
                </div>

                <div className="mt-6 grid grid-cols-2 gap-2 pt-3">
                  <button
                    type="button"
                    onClick={() => startEdit(ev)}
                    className="min-h-[40px] rounded-[2px] border border-gold/60 px-2 py-1.5 text-[10px] font-medium uppercase tracking-[0.14em] text-ivory transition hover:border-gold hover:bg-gold/15"
                  >
                    View Itinerary
                  </button>
                  <Link
                    to="/weddings/$weddingId/guests"
                    params={{ weddingId }}
                    className="flex min-h-[40px] items-center justify-center rounded-[2px] border border-gold/30 px-2 py-1.5 text-[10px] font-medium uppercase tracking-[0.14em] text-gold-light transition hover:border-gold/70 hover:text-ivory"
                  >
                    Manage Guests
                  </Link>
                </div>
              </article>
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
