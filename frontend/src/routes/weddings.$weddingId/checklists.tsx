import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { CheckSquare, Layers, Pencil, Plus, Square, Trash2, UserCheck, X } from 'lucide-react'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { apiFetch } from '../../lib/api'
import type {
  ChecklistCategory,
  ChecklistItem,
  ChecklistSide,
  CulturalTemplate,
  WeddingEvent,
} from '../../lib/types'

export const Route = createFileRoute('/weddings/$weddingId/checklists')({
  component: ChecklistsPage,
})

const CATEGORY_LABELS: Record<ChecklistCategory, string> = {
  ritual: 'Ritual',
  samagri: 'Samagri',
  attire: 'Attire',
  gifting: 'Gifting',
  logistics: 'Logistics',
  vendor: 'Vendor',
  other: 'Other',
}

const SIDE_LABELS: Record<ChecklistSide, string> = {
  shared: 'Shared',
  bride: 'Bride Side',
  groom: 'Groom Side',
}

function ChecklistsPage() {
  const { weddingId } = Route.useParams()
  const [items, setItems] = useState<ChecklistItem[]>([])
  const [events, setEvents] = useState<WeddingEvent[]>([])
  const [templates, setTemplates] = useState<CulturalTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  // Filters
  const [sideFilter, setSideFilter] = useState<'all' | ChecklistSide>('all')
  const [categoryFilter, setCategoryFilter] = useState<'all' | ChecklistCategory>('all')
  const [eventFilter, setEventFilter] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'done'>('all')

  // Apply template
  const [applyTplId, setApplyTplId] = useState('')
  const [applying, setApplying] = useState(false)

  // Add item form
  const [showAdd, setShowAdd] = useState(false)
  const [saving, setSaving] = useState(false)
  const [title, setTitle] = useState('')
  const [category, setCategory] = useState<ChecklistCategory>('ritual')
  const [side, setSide] = useState<ChecklistSide>('shared')
  const [eventId, setEventId] = useState('')
  const [assignedTo, setAssignedTo] = useState('')
  const [notes, setNotes] = useState('')

  // Inline edit
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editAssignee, setEditAssignee] = useState('')
  const [editNotes, setEditNotes] = useState('')

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<ChecklistItem | null>(null)
  const [deleting, setDeleting] = useState(false)

  async function load() {
    try {
      setError(null)
      const [cls, evs, tpls] = await Promise.all([
        apiFetch<ChecklistItem[]>(`/weddings/${weddingId}/checklists`),
        apiFetch<WeddingEvent[]>(`/weddings/${weddingId}/events`),
        apiFetch<CulturalTemplate[]>('/templates', { skipAuth: true }),
      ])
      setItems(cls)
      setEvents(evs)
      setTemplates(tpls.filter((t) => t.checklist.length > 0))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load checklists.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [weddingId])

  const eventNameById = useMemo(() => {
    const map = new Map<string, string>()
    for (const ev of events) map.set(ev.id, ev.name)
    return map
  }, [events])

  const completedCount = useMemo(
    () => items.filter((item) => item.is_completed === 1).length,
    [items],
  )
  const progressPct = items.length > 0 ? Math.round((completedCount / items.length) * 100) : 0

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      if (sideFilter !== 'all' && item.side !== sideFilter) return false
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false
      if (eventFilter === 'unlinked' && item.event_id !== null) return false
      if (eventFilter !== 'all' && eventFilter !== 'unlinked' && item.event_id !== eventFilter) {
        return false
      }
      if (statusFilter === 'pending' && item.is_completed === 1) return false
      if (statusFilter === 'done' && item.is_completed !== 1) return false
      return true
    })
  }, [items, sideFilter, categoryFilter, eventFilter, statusFilter])

  async function handleAdd(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    setMessage(null)
    try {
      const created = await apiFetch<ChecklistItem>(`/weddings/${weddingId}/checklists`, {
        method: 'POST',
        body: JSON.stringify({
          title,
          category,
          side,
          event_id: eventId || null,
          assigned_to: assignedTo || null,
          notes: notes || null,
        }),
      })
      setItems((prev) => [...prev, created])
      setTitle('')
      setEventId('')
      setAssignedTo('')
      setNotes('')
      setShowAdd(false)
      setMessage(`Added "${created.title}".`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add checklist item.')
    } finally {
      setSaving(false)
    }
  }

  async function handleToggle(item: ChecklistItem) {
    setError(null)
    const nextCompleted = item.is_completed !== 1
    try {
      const updated = await apiFetch<ChecklistItem>(
        `/weddings/${weddingId}/checklists/${item.id}`,
        {
          method: 'PUT',
          body: JSON.stringify({ is_completed: nextCompleted }),
        },
      )
      setItems((prev) => prev.map((it) => (it.id === item.id ? updated : it)))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update item.')
    }
  }

  function startEdit(item: ChecklistItem) {
    setEditingId(item.id)
    setEditAssignee(item.assigned_to ?? '')
    setEditNotes(item.notes ?? '')
  }

  async function saveEdit(item: ChecklistItem) {
    setError(null)
    try {
      const updated = await apiFetch<ChecklistItem>(
        `/weddings/${weddingId}/checklists/${item.id}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            assigned_to: editAssignee,
            notes: editNotes,
          }),
        },
      )
      setItems((prev) => prev.map((it) => (it.id === item.id ? updated : it)))
      setEditingId(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save changes.')
    }
  }

  async function handleApplyTemplate() {
    if (!applyTplId) return
    setApplying(true)
    setError(null)
    setMessage(null)
    try {
      const created = await apiFetch<ChecklistItem[]>(
        `/weddings/${weddingId}/checklists/apply-template`,
        {
          method: 'POST',
          body: JSON.stringify({ template_id: applyTplId }),
        },
      )
      setMessage(
        `Added ${created.length} new checklist item(s) from template (duplicates skipped).`,
      )
      setApplyTplId('')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not apply checklist template.')
    } finally {
      setApplying(false)
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    setError(null)
    try {
      await apiFetch(`/weddings/${weddingId}/checklists/${deleteTarget.id}`, {
        method: 'DELETE',
      })
      setItems((prev) => prev.filter((it) => it.id !== deleteTarget.id))
      setDeleteTarget(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete item.')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-stone-900">Ritual &amp; Samagri Checklists</h2>
          <p className="text-sm text-stone-600">
            Track customs, samagri, attire, gifting, and family duties across traditions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white p-1">
            <Layers className="ml-1.5 h-4 w-4 text-stone-400" />
            <select
              aria-label="Choose a tradition checklist template to add items from"
              value={applyTplId}
              onChange={(e) => setApplyTplId(e.target.value)}
              className="bg-transparent pr-2 text-xs font-medium text-stone-700 focus:outline-none"
            >
              <option value="">Add checklist from a tradition…</option>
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
            Add Item
          </button>
        </div>
      </div>

      {items.length > 0 && (
        <div className="rounded-xl border border-stone-200 bg-white p-4">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-medium text-stone-700">Checklist progress</span>
            <span className="font-semibold text-maroon-800">
              {completedCount} / {items.length} done ({progressPct}%)
            </span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-stone-100">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}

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
            <div className="sm:col-span-2">
              <label
                htmlFor="cl-title"
                className="mb-1 block text-xs font-medium text-stone-600"
              >
                Item Title
              </label>
              <input
                id="cl-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Arrange brass kalash & coconut"
                className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="cl-category"
                className="mb-1 block text-xs font-medium text-stone-600"
              >
                Category
              </label>
              <select
                id="cl-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as ChecklistCategory)}
                className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
              >
                {Object.entries(CATEGORY_LABELS).map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="cl-side" className="mb-1 block text-xs font-medium text-stone-600">
                Side
              </label>
              <select
                id="cl-side"
                value={side}
                onChange={(e) => setSide(e.target.value as ChecklistSide)}
                className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
              >
                {Object.entries(SIDE_LABELS).map(([val, label]) => (
                  <option key={val} value={val}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="cl-event" className="mb-1 block text-xs font-medium text-stone-600">
                Linked Event (optional)
              </label>
              <select
                id="cl-event"
                value={eventId}
                onChange={(e) => setEventId(e.target.value)}
                className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
              >
                <option value="">General / Unlinked</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="cl-assignee"
                className="mb-1 block text-xs font-medium text-stone-600"
              >
                Assigned To (optional)
              </label>
              <input
                id="cl-assignee"
                value={assignedTo}
                onChange={(e) => setAssignedTo(e.target.value)}
                placeholder="e.g. Mama ji / Priya"
                className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
              />
            </div>
          </div>
          <div>
            <label htmlFor="cl-notes" className="mb-1 block text-xs font-medium text-stone-600">
              Notes (optional)
            </label>
            <input
              id="cl-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Quantity, shop reference, or ritual instructions"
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
              {saving ? 'Saving...' : 'Save Item'}
            </button>
          </div>
        </form>
      )}

      {items.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-stone-200 bg-white p-3">
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-medium text-stone-700"
          >
            <option value="all">All statuses</option>
            <option value="pending">Pending</option>
            <option value="done">Done</option>
          </select>
          <select
            aria-label="Filter by side"
            value={sideFilter}
            onChange={(e) => setSideFilter(e.target.value as typeof sideFilter)}
            className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-medium text-stone-700"
          >
            <option value="all">All sides</option>
            <option value="shared">Shared</option>
            <option value="bride">Bride Side</option>
            <option value="groom">Groom Side</option>
          </select>
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as typeof categoryFilter)}
            className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-medium text-stone-700"
          >
            <option value="all">All categories</option>
            {Object.entries(CATEGORY_LABELS).map(([val, label]) => (
              <option key={val} value={val}>
                {label}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter by event"
            value={eventFilter}
            onChange={(e) => setEventFilter(e.target.value)}
            className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-medium text-stone-700"
          >
            <option value="all">All events</option>
            <option value="unlinked">General / Unlinked</option>
            {events.map((ev) => (
              <option key={ev.id} value={ev.id}>
                {ev.name}
              </option>
            ))}
          </select>
          <span className="ml-auto text-xs text-stone-500">
            Showing {filteredItems.length} of {items.length}
          </span>
        </div>
      )}

      {loading ? (
        <div className="py-10 text-center text-sm text-stone-500">Loading checklists...</div>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white p-10 text-center">
          <CheckSquare className="mx-auto h-9 w-9 text-saffron-500" />
          <h3 className="mt-2.5 text-base font-semibold text-stone-900">No checklist items yet</h3>
          <p className="mt-1 text-sm text-stone-600">
            Add your first custom item, or choose a tradition template above to populate regional
            ritual and samagri checklists.
          </p>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-maroon-800 px-4 py-2 text-sm font-semibold text-white hover:bg-maroon-900"
          >
            <Plus className="h-4 w-4" />
            Add Item
          </button>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
          No items match your current filters.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredItems.map((item) => {
            const done = item.is_completed === 1
            const linkedEvent = item.event_id ? eventNameById.get(item.event_id) : null
            const isEditing = editingId === item.id

            return (
              <div
                key={item.id}
                className={`rounded-xl border bg-white p-4 transition ${
                  done ? 'border-emerald-200 bg-emerald-50/30' : 'border-stone-200'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <button
                      type="button"
                      onClick={() => handleToggle(item)}
                      aria-label={done ? `Mark "${item.title}" pending` : `Mark "${item.title}" done`}
                      className="mt-0.5 shrink-0 text-stone-400 transition hover:text-emerald-600"
                    >
                      {done ? (
                        <CheckSquare className="h-5 w-5 text-emerald-600" />
                      ) : (
                        <Square className="h-5 w-5" />
                      )}
                    </button>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`text-sm font-semibold ${
                            done ? 'text-stone-400 line-through' : 'text-stone-900'
                          }`}
                        >
                          {item.title}
                        </span>
                        <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-600">
                          {CATEGORY_LABELS[item.category] ?? item.category}
                        </span>
                        <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                          {SIDE_LABELS[item.side] ?? item.side}
                        </span>
                        {linkedEvent && (
                          <span className="rounded-full bg-maroon-50 px-2 py-0.5 text-[11px] font-medium text-maroon-800">
                            {linkedEvent}
                          </span>
                        )}
                        {item.source_template && (
                          <span className="rounded-full bg-saffron-50 px-2 py-0.5 text-[11px] font-medium text-saffron-600">
                            {item.source_template}
                          </span>
                        )}
                      </div>
                      {item.assigned_to && !isEditing && (
                        <div className="inline-flex items-center gap-1 text-xs text-stone-600">
                          <UserCheck className="h-3.5 w-3.5 text-stone-400" />
                          {item.assigned_to}
                        </div>
                      )}
                      {item.notes && !isEditing && (
                        <p className="text-xs text-stone-500">{item.notes}</p>
                      )}
                      {isEditing && (
                        <div className="mt-2 grid gap-2 sm:grid-cols-2">
                          <input
                            value={editAssignee}
                            onChange={(e) => setEditAssignee(e.target.value)}
                            placeholder="Assigned to (e.g. Mama ji)"
                            className="rounded-lg border border-stone-300 px-2.5 py-1 text-xs"
                          />
                          <input
                            value={editNotes}
                            onChange={(e) => setEditNotes(e.target.value)}
                            placeholder="Notes"
                            className="rounded-lg border border-stone-300 px-2.5 py-1 text-xs"
                          />
                          <div className="flex items-center gap-2 sm:col-span-2">
                            <button
                              type="button"
                              onClick={() => saveEdit(item)}
                              className="rounded-md bg-maroon-800 px-2.5 py-1 text-xs font-semibold text-white"
                            >
                              Save
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="inline-flex items-center gap-1 rounded-md border border-stone-200 px-2.5 py-1 text-xs text-stone-600"
                            >
                              <X className="h-3 w-3" />
                              Cancel
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {!isEditing && (
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        aria-label={`Edit "${item.title}"`}
                        className="rounded-lg p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                        title="Edit assignee or notes"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(item)}
                      aria-label={`Delete "${item.title}"`}
                      className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                      title="Delete item"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.title ?? 'item'}"?`}
        description="This removes the checklist item permanently. This cannot be undone."
        confirmLabel="Delete item"
        destructive
        loading={deleting}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
