import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useState, type FormEvent } from 'react'
import { Calendar, LogOut, MapPin, Plus, Snowflake, Sparkles, Trash2, X } from 'lucide-react'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { AlertBanner, EmptyState, LoadingSkeleton } from '../components/ui'
import { apiFetch } from '../lib/api'
import { clearAuth, getStoredUser, getToken } from '../lib/auth'
import { formatDateRange, getLocalTodayISO, isWinterShaadiSeason } from '../lib/dates'
import { formatTemplateName } from '../lib/labels'
import type { CulturalTemplate, Wedding } from '../lib/types'

export const Route = createFileRoute('/')({
  component: WeddingsHomePage,
})

function WeddingsHomePage() {
  const navigate = useNavigate()
  const user = getStoredUser()
  const [weddings, setWeddings] = useState<Wedding[]>([])
  const [templates, setTemplates] = useState<CulturalTemplate[]>([])
  const [loading, setLoading] = useState(true)
  const [showCreate, setShowCreate] = useState(false)
  const [title, setTitle] = useState('')
  const [city, setCity] = useState('')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [cultureTemplate, setCultureTemplate] = useState('punjabi_sikh')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [createError, setCreateError] = useState<string | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Wedding | null>(null)
  const [deleting, setDeleting] = useState(false)
  const today = getLocalTodayISO()

  async function confirmDeleteWedding() {
    if (!deleteTarget) return
    setDeleting(true)
    setError(null)
    try {
      await apiFetch(`/weddings/${deleteTarget.id}`, { method: 'DELETE' })
      setWeddings((prev) => prev.filter((w) => w.id !== deleteTarget.id))
      setDeleteTarget(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete wedding.')
    } finally {
      setDeleting(false)
    }
  }

  useEffect(() => {
    if (!showCreate) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !submitting) setShowCreate(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [showCreate, submitting])

  useEffect(() => {
    if (!getToken()) {
      navigate({ to: '/login' })
      return
    }
    Promise.all([
      apiFetch<Wedding[]>('/weddings'),
      apiFetch<CulturalTemplate[]>('/templates', { skipAuth: true }),
    ])
      .then(([w, t]) => {
        setWeddings(w)
        setTemplates(t)
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load data'))
      .finally(() => setLoading(false))
  }, [navigate])

  async function handleCreate(e: FormEvent) {
    e.preventDefault()
    setCreateError(null)

    if (startDate && startDate < today) {
      setCreateError('Start date cannot be in the past.')
      return
    }
    if (endDate && !startDate) {
      setCreateError('Please select a start date before setting an end date.')
      return
    }
    if (startDate && endDate && endDate < startDate) {
      setCreateError('End date cannot be earlier than start date.')
      return
    }

    setSubmitting(true)
    try {
      const created = await apiFetch<Wedding>('/weddings', {
        method: 'POST',
        body: JSON.stringify({
          title,
          city: city || null,
          start_date: startDate || null,
          end_date: endDate || null,
          culture_template: cultureTemplate,
          seed_template_events: true,
          seed_template_checklists: true,
        }),
      })
      setShowCreate(false)
      setTitle('')
      setCity('')
      setStartDate('')
      setEndDate('')
      setCreateError(null)
      await navigate({
        to: '/weddings/$weddingId',
        params: { weddingId: created.id },
      })
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : 'Could not create wedding')
    } finally {
      setSubmitting(false)
    }
  }

  const selectedTemplate = templates.find((t) => t.id === cultureTemplate)

  return (
    <div className="min-h-screen bg-stone-50">
      <header className="border-b border-stone-200 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-maroon-800 text-amber-200">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-maroon-900">Baraat</h1>
              <p className="text-xs text-stone-500">Shaadi Planning Hub</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {user && <span className="hidden text-sm text-stone-600 sm:inline">{user.name}</span>}
            <button
              onClick={() => {
                clearAuth()
                navigate({ to: '/login' })
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-100"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-stone-900">Your Weddings</h2>
            <p className="text-sm text-stone-600">
              Manage multiple weddings, each with its own cultural event template, guests, and rooms.
            </p>
          </div>
          <button
            onClick={() => {
              setCreateError(null)
              setShowCreate(true)
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-maroon-800 px-4 py-2 text-sm font-semibold text-white hover:bg-maroon-900"
          >
            <Plus className="h-4 w-4" />
            New Wedding
          </button>
        </div>

        {error && <AlertBanner kind="error">{error}</AlertBanner>}

        {loading ? (
          <LoadingSkeleton variant="cards" count={3} label="Loading weddings..." />
        ) : weddings.length === 0 ? (
          <EmptyState
            icon={<Sparkles className="h-5 w-5" />}
            title="No weddings yet"
            description="Create your first shaadi and pick a cultural template (Punjabi Sikh/Hindu, Gujarati, Bengali, Tamil, Marwari, South Indian, Nikah, or Custom) with preset events and ritual checklists."
            actions={
              <button
                onClick={() => setShowCreate(true)}
                className="inline-flex items-center gap-2 rounded-lg bg-maroon-800 px-4 py-2 text-sm font-semibold text-white transition hover:bg-maroon-900"
              >
                <Plus className="h-4 w-4" />
                Create Wedding
              </button>
            }
          />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {weddings.map((w) => {
              const tplLabel = formatTemplateName(w.culture_template, templates)
              const dateLabel = formatDateRange(w.start_date, w.end_date)
              const winter = isWinterShaadiSeason(w.start_date, w.end_date)
              return (
                <div
                  key={w.id}
                  className="group relative rounded-xl border border-stone-200 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition hover:border-saffron-400 hover:shadow-md"
                >
                  <Link
                    to="/weddings/$weddingId"
                    params={{ weddingId: w.id }}
                    className="block pr-7"
                  >
                    <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                      <h3 className="font-display text-lg font-bold tracking-tight text-stone-900 group-hover:text-maroon-800">
                        {w.title}
                      </h3>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-saffron-50 px-2.5 py-0.5 text-xs font-medium text-saffron-700 ring-1 ring-saffron-200/70">
                          {tplLabel}
                        </span>
                        {winter && (
                          <span
                            className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700"
                            title="Peak winter shaadi season (Nov–Feb)"
                          >
                            <Snowflake className="h-3 w-3" />
                            Winter
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="space-y-1.5 text-sm text-stone-600">
                      {w.city && (
                        <div className="flex items-center gap-1.5">
                          <MapPin className="h-4 w-4 text-stone-400" />
                          {w.city}
                        </div>
                      )}
                      {dateLabel && (
                        <div className="flex items-center gap-1.5">
                          <Calendar className="h-4 w-4 text-stone-400" />
                          {dateLabel}
                        </div>
                      )}
                    </div>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(w)}
                    aria-label={`Delete ${w.title}`}
                    title="Delete wedding"
                    className="absolute right-2.5 top-2.5 rounded-lg p-2 text-stone-400 transition hover:bg-red-50 hover:text-red-600 sm:right-3 sm:top-3 sm:p-1.5"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )
            })}
          </div>
        )}
      </main>

      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) setShowCreate(false)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-wedding-title"
            className="max-h-[90dvh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-4 shadow-xl sm:p-6"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 id="create-wedding-title" className="text-lg font-bold text-stone-900">
                Create a Wedding
              </h3>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                aria-label="Close modal"
                className="-m-1 rounded-lg p-2 text-stone-500 hover:bg-stone-100 sm:m-0 sm:p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-4">
              {createError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700"
                >
                  {createError}
                </div>
              )}

              <div>
                <label
                  htmlFor="wedding-title"
                  className="mb-1 block text-sm font-medium text-stone-700"
                >
                  Couple / Wedding Title
                </label>
                <input
                  id="wedding-title"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Riya & Arjun"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:text-sm focus:border-saffron-600 focus:outline-none focus:ring-2 focus:ring-saffron-100"
                />
              </div>

              <div>
                <label
                  htmlFor="wedding-city"
                  className="mb-1 block text-sm font-medium text-stone-700"
                >
                  City <span className="font-normal text-stone-400">(optional)</span>
                </label>
                <input
                  id="wedding-city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="Udaipur"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:text-sm focus:border-saffron-600 focus:outline-none"
                />
              </div>

              <div>
                <div className="mb-1 flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-sm font-medium text-stone-700">Wedding Dates</span>
                  <span className="text-xs text-stone-500">Optional — leave blank if TBD</span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="wedding-start-date"
                      className="mb-1 block text-xs font-medium text-stone-600"
                    >
                      Start Date
                    </label>
                    <input
                      id="wedding-start-date"
                      type="date"
                      min={today}
                      value={startDate}
                      onChange={(e) => {
                        const next = e.target.value
                        setStartDate(next)
                        if (endDate && (!next || endDate < next)) {
                          setEndDate('')
                        }
                      }}
                      className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:text-sm focus:border-saffron-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="wedding-end-date"
                      className="mb-1 block text-xs font-medium text-stone-600"
                    >
                      End Date
                    </label>
                    <input
                      id="wedding-end-date"
                      type="date"
                      min={startDate || today}
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      disabled={!startDate}
                      className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:text-sm disabled:bg-stone-100 disabled:text-stone-400"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-stone-700">
                  Cultural Event Template
                </label>
                <div className="grid gap-2 sm:grid-cols-2">
                  {templates.map((tpl) => (
                    <button
                      type="button"
                      key={tpl.id}
                      onClick={() => setCultureTemplate(tpl.id)}
                      className={`rounded-xl border p-3 text-left transition ${
                        cultureTemplate === tpl.id
                          ? 'border-maroon-800 bg-saffron-50'
                          : 'border-stone-200 hover:border-stone-300'
                      }`}
                    >
                      <div className="text-sm font-semibold text-stone-900">{tpl.name}</div>
                      <div className="text-xs text-stone-500">{tpl.region_or_tradition}</div>
                      <div className="mt-1 text-xs text-stone-600">
                        {tpl.events.length === 0
                          ? 'Empty schedule'
                          : `${tpl.events.length} events • ${tpl.checklist.length} checklist items`}
                      </div>
                    </button>
                  ))}
                </div>
                {selectedTemplate && selectedTemplate.events.length > 0 && (
                  <div className="mt-3 rounded-lg bg-stone-50 p-3">
                    <div className="mb-1 text-xs font-medium uppercase tracking-wide text-stone-500">
                      Preset events (editable anytime)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedTemplate.events.map((ev) => (
                        <span
                          key={ev.name}
                          className="rounded-md border border-stone-200 bg-white px-2 py-0.5 text-xs text-stone-700"
                        >
                          {ev.name}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-maroon-800 px-4 py-2 text-sm font-semibold text-white hover:bg-maroon-900 disabled:opacity-60"
                >
                  {submitting ? 'Creating...' : 'Create Wedding'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.title ?? 'wedding'}?`}
        description="This permanently deletes all events, households, RSVPs, checklists, and hotel rooms for this wedding. This cannot be undone."
        confirmLabel="Delete wedding"
        destructive
        loading={deleting}
        onConfirm={confirmDeleteWedding}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
