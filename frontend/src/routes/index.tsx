import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, Calendar, LogOut, MapPin, Plus, Snowflake, Trash2, X } from 'lucide-react'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { BaraatMonogram, OrnamentDivider } from '../components/editorial'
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
    <div className="min-h-screen bg-ivory text-ink">
      <header className="bg-royal-gradient border-b border-gold/40 text-ivory">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <BaraatMonogram size={36} className="text-gold" />
            <div>
              <h1 className="font-display text-2xl font-medium tracking-wide text-ivory">
                Baraat
              </h1>
              <p className="editorial-kicker text-[9px] text-gold/85">Host Portfolio</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            {user && (
              <span className="hidden text-xs tracking-wide text-ivory/80 sm:inline">
                {user.name}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
                clearAuth()
                navigate({ to: '/login' })
              }}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-[3px] border border-gold/45 px-3.5 py-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-ivory transition hover:border-gold hover:bg-gold/10"
            >
              <LogOut className="h-3.5 w-3.5 text-gold" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-5 py-10 sm:px-6 sm:py-12">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4 border-b border-gold/30 pb-6">
          <div>
            <p className="editorial-kicker text-gold-dark">Your Celebrations</p>
            <h2 className="font-display mt-1 text-4xl font-medium tracking-tight text-ink">
              Wedding <span className="italic text-burgundy-800">Portfolio</span>
            </h2>
            <p className="mt-1 text-sm text-ink-muted">
              Manage multiple weddings, each with its own tradition blueprint, guest registry, and
              room blocks.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setCreateError(null)
              setShowCreate(true)
            }}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-[3px] border border-burgundy-900 bg-burgundy-900 px-5 py-2.5 text-xs font-medium uppercase tracking-[0.16em] text-ivory transition hover:bg-burgundy-800"
          >
            <Plus className="h-4 w-4 text-gold" />
            New Wedding
          </button>
        </div>

        {error && (
          <div className="mb-6">
            <AlertBanner kind="error">{error}</AlertBanner>
          </div>
        )}

        {loading ? (
          <LoadingSkeleton variant="cards" count={3} label="Loading weddings…" />
        ) : weddings.length === 0 ? (
          <EmptyState
            icon={<BaraatMonogram size={24} className="text-gold-dark" />}
            title="No weddings yet"
            description="Begin by creating your first celebration and selecting a tradition blueprint with curated rituals and checklists."
            actions={
              <button
                type="button"
                onClick={() => setShowCreate(true)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[3px] bg-burgundy-900 px-5 py-2.5 text-xs font-medium uppercase tracking-[0.16em] text-ivory transition hover:bg-burgundy-800"
              >
                <Plus className="h-4 w-4 text-gold" />
                Create Wedding
              </button>
            }
          />
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {weddings.map((w) => {
              const tplLabel = formatTemplateName(w.culture_template, templates)
              const dateLabel = formatDateRange(w.start_date, w.end_date)
              const winter = isWinterShaadiSeason(w.start_date, w.end_date)
              return (
                <article
                  key={w.id}
                  className="group relative flex flex-col justify-between rounded-[4px] border border-gold/45 bg-ivory-light p-6 transition duration-200 hover:border-burgundy-800/70 hover:bg-white"
                >
                  <Link
                    to="/weddings/$weddingId"
                    params={{ weddingId: w.id }}
                    className="block flex-1"
                  >
                    <div className="mb-4 flex items-start justify-between gap-2 pr-8">
                      <span className="editorial-kicker rounded-[2px] border border-gold/45 bg-ivory px-2.5 py-1 text-[10px] text-gold-dark">
                        {tplLabel}
                      </span>
                      {winter && (
                        <span
                          className="inline-flex items-center gap-1 rounded-[2px] border border-sky-200 bg-sky-50/70 px-2 py-0.5 text-[10px] uppercase tracking-[0.1em] text-sky-800"
                          title="Peak winter shaadi season (Nov–Feb)"
                        >
                          <Snowflake className="h-3 w-3" />
                          Winter
                        </span>
                      )}
                    </div>

                    <h3 className="font-display text-3xl font-medium leading-tight tracking-tight text-ink transition group-hover:text-burgundy-800">
                      {w.title}
                    </h3>

                    <OrnamentDivider tone="dark" width="w-20" className="my-4 !justify-start" />

                    <div className="space-y-1.5 text-sm text-ink-soft">
                      {w.city && (
                        <div className="flex items-center gap-2">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-gold-dark" />
                          <span>{w.city}</span>
                        </div>
                      )}
                      {dateLabel && (
                        <div className="flex items-center gap-2">
                          <Calendar className="h-3.5 w-3.5 shrink-0 text-gold-dark" />
                          <span>{dateLabel}</span>
                        </div>
                      )}
                    </div>

                    <div className="mt-6 flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.15em] text-burgundy-800">
                      <span>Open Workspace</span>
                      <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-0.5" />
                    </div>
                  </Link>

                  <button
                    type="button"
                    onClick={() => setDeleteTarget(w)}
                    aria-label={`Delete ${w.title}`}
                    title="Delete wedding"
                    className="absolute right-3 top-3 flex min-h-[36px] min-w-[36px] items-center justify-center rounded-[3px] text-ink-subtle transition hover:bg-rose-50 hover:text-rose-800"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </article>
              )
            })}
          </div>
        )}
      </main>

      {showCreate && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-burgundy-950/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) setShowCreate(false)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-wedding-title"
            className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-[6px] border border-gold/65 bg-ivory-light p-5 sm:rounded-[4px] sm:p-7"
          >
            <div className="mb-5 flex items-start justify-between gap-3 border-b border-gold/30 pb-4">
              <div>
                <p className="editorial-kicker text-[10px] text-gold-dark">New Celebration</p>
                <h3
                  id="create-wedding-title"
                  className="font-display mt-1 text-3xl font-medium text-ink"
                >
                  Create a <span className="italic">Wedding</span>
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                aria-label="Close modal"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-[3px] text-ink-muted hover:bg-ivory-warm hover:text-ink"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-5">
              {createError && <AlertBanner kind="error">{createError}</AlertBanner>}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="wedding-title"
                    className="editorial-kicker mb-1.5 block text-[10px] text-ink-soft"
                  >
                    Couple / Wedding Title
                  </label>
                  <input
                    id="wedding-title"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Riya & Arjun"
                    className="min-h-[44px] w-full rounded-[3px] border border-gold/55 bg-white px-3.5 py-2 text-base text-ink sm:text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="wedding-city"
                    className="editorial-kicker mb-1.5 block text-[10px] text-ink-soft"
                  >
                    City <span className="normal-case tracking-normal text-ink-subtle">(optional)</span>
                  </label>
                  <input
                    id="wedding-city"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="Udaipur"
                    className="min-h-[44px] w-full rounded-[3px] border border-gold/55 bg-white px-3.5 py-2 text-base text-ink sm:text-sm"
                  />
                </div>
              </div>

              <div>
                <div className="mb-1.5 flex flex-wrap items-baseline justify-between gap-2">
                  <span className="editorial-kicker text-[10px] text-ink-soft">Wedding Dates</span>
                  <span className="text-xs text-ink-muted">Optional — leave blank if TBD</span>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="wedding-start-date"
                      className="mb-1 block text-xs text-ink-muted"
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
                      className="min-h-[44px] w-full rounded-[3px] border border-gold/55 bg-white px-3 py-2 text-base text-ink sm:text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="wedding-end-date"
                      className="mb-1 block text-xs text-ink-muted"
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
                      className="min-h-[44px] w-full rounded-[3px] border border-gold/55 bg-white px-3 py-2 text-base text-ink disabled:bg-ivory-warm disabled:text-ink-subtle sm:text-sm"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="editorial-kicker mb-2.5 block text-[10px] text-ink-soft">
                  Tradition Blueprint
                </label>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {templates.map((tpl) => {
                    const active = cultureTemplate === tpl.id
                    return (
                      <button
                        type="button"
                        key={tpl.id}
                        onClick={() => setCultureTemplate(tpl.id)}
                        className={`rounded-[3px] border p-3.5 text-left transition ${
                          active
                            ? 'border-burgundy-900 bg-burgundy-900 text-ivory'
                            : 'border-gold/40 bg-white text-ink hover:border-gold-dark'
                        }`}
                      >
                        <div className="font-display text-xl font-medium leading-tight">
                          {tpl.name}
                        </div>
                        <div
                          className={`mt-0.5 text-xs ${
                            active ? 'text-gold-light' : 'text-ink-muted'
                          }`}
                        >
                          {tpl.region_or_tradition}
                        </div>
                        <div
                          className={`mt-1.5 text-[11px] uppercase tracking-[0.12em] ${
                            active ? 'text-ivory/80' : 'text-ink-subtle'
                          }`}
                        >
                          {tpl.events.length === 0
                            ? 'Blank schedule'
                            : `${tpl.events.length} rituals · ${tpl.checklist.length} tasks`}
                        </div>
                      </button>
                    )
                  })}
                </div>
                {selectedTemplate && selectedTemplate.events.length > 0 && (
                  <div className="mt-4 rounded-[3px] border border-gold/40 bg-ivory p-4">
                    <div className="editorial-kicker mb-3 text-[10px] text-gold-dark">
                      Auto-Generated Ritual Sequence (editable anytime)
                    </div>
                    <ol className="relative space-y-2 before:absolute before:bottom-1.5 before:left-[5px] before:top-1.5 before:w-px before:bg-gold/55">
                      {selectedTemplate.events.map((ev) => (
                        <li key={ev.name} className="relative flex items-center gap-3 pl-5 text-sm">
                          <span
                            aria-hidden="true"
                            className="absolute left-[2px] h-[7px] w-[7px] rotate-45 border border-gold-dark bg-ivory-light"
                          />
                          <span className="font-display text-lg font-medium text-ink">
                            {ev.name}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </div>

              <div className="flex justify-end gap-2.5 border-t border-gold/25 pt-4">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  className="min-h-[44px] rounded-[3px] border border-gold/55 px-4 py-2 text-xs font-medium uppercase tracking-[0.14em] text-ink hover:bg-ivory-warm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="min-h-[44px] rounded-[3px] bg-burgundy-900 px-6 py-2 text-xs font-medium uppercase tracking-[0.16em] text-ivory transition hover:bg-burgundy-800 disabled:opacity-60"
                >
                  {submitting ? 'Creating…' : 'Create Wedding'}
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
