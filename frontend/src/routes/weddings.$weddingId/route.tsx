import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from '@tanstack/react-router'
import { useEffect, useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  BedDouble,
  Calendar,
  CheckSquare,
  LayoutDashboard,
  LogOut,
  Pencil,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react'
import { BaraatMonogram } from '../../components/editorial'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { OfflineStatusBanner } from '../../components/OfflineStatusBanner'
import { apiFetch, isNetworkError } from '../../lib/api'
import { clearAuth, getStoredUser, getToken } from '../../lib/auth'
import { formatDateRange } from '../../lib/dates'
import { formatTemplateName } from '../../lib/labels'
import { clearSnapshots, getSnapshot, saveSnapshot } from '../../lib/offlineDb'
import { resetSyncAuthFlag } from '../../lib/offlineSync'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import type { CulturalTemplate, Wedding } from '../../lib/types'

export const Route = createFileRoute('/weddings/$weddingId')({
  component: WeddingLayout,
})

function WeddingLayout() {
  const { weddingId } = Route.useParams()
  const navigate = useNavigate()
  const user = getStoredUser()
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const [wedding, setWedding] = useState<Wedding | null>(null)
  const [templates, setTemplates] = useState<CulturalTemplate[]>([])
  const [weddingCachedAt, setWeddingCachedAt] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [showSignOutConfirm, setShowSignOutConfirm] = useState(false)
  const { pendingCount } = useOnlineStatus()
  const [showEdit, setShowEdit] = useState(false)
  const [editTitle, setEditTitle] = useState('')
  const [editCity, setEditCity] = useState('')
  const [editStartDate, setEditStartDate] = useState('')
  const [editEndDate, setEditEndDate] = useState('')
  const [editSaving, setEditSaving] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)

  useEffect(() => {
    if (!showEdit) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !editSaving) setShowEdit(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [showEdit, editSaving])

  function openEditModal() {
    if (!wedding) return
    setEditTitle(wedding.title)
    setEditCity(wedding.city ?? '')
    setEditStartDate(wedding.start_date ?? '')
    setEditEndDate(wedding.end_date ?? '')
    setEditError(null)
    setShowEdit(true)
  }

  async function handleSaveWedding(e: FormEvent) {
    e.preventDefault()
    if (!wedding) return
    const trimmedTitle = editTitle.trim()
    if (!trimmedTitle) {
      setEditError('Wedding title is required.')
      return
    }
    if (editEndDate && !editStartDate) {
      setEditError('Please select a start date before setting an end date.')
      return
    }
    if (editStartDate && editEndDate && editEndDate < editStartDate) {
      setEditError('End date cannot be earlier than start date.')
      return
    }

    setEditSaving(true)
    setEditError(null)
    try {
      const updated = await apiFetch<Wedding>(`/weddings/${weddingId}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: trimmedTitle,
          city: editCity.trim(),
          start_date: editStartDate,
          end_date: editEndDate,
        }),
      })
      setWedding(updated)
      setShowEdit(false)
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Could not update wedding details.')
    } finally {
      setEditSaving(false)
    }
  }

  useEffect(() => {
    if (!getToken()) {
      navigate({ to: '/login' })
      return
    }
    resetSyncAuthFlag()
    let cancelled = false
    setLoadError(null)

    async function loadWorkspace() {
      try {
        const [w, t] = await Promise.all([
          apiFetch<Wedding>(`/weddings/${weddingId}`),
          apiFetch<CulturalTemplate[]>('/templates', { skipAuth: true }).catch(() => []),
        ])
        if (cancelled) return
        setWedding(w)
        setTemplates(t)
        const snap = await saveSnapshot(weddingId, 'wedding', w)
        if (t.length > 0) {
          await saveSnapshot(weddingId, 'templates', t)
        }
        setWeddingCachedAt(snap.updatedAt)
      } catch (err) {
        if (cancelled) return
        if (isNetworkError(err)) {
          const [cachedWedding, cachedTemplates] = await Promise.all([
            getSnapshot<Wedding>(weddingId, 'wedding').catch(() => null),
            getSnapshot<CulturalTemplate[]>(weddingId, 'templates').catch(() => null),
          ])
          if (cancelled) return
          if (cachedWedding) {
            setWedding(cachedWedding.data)
            setTemplates(cachedTemplates?.data ?? [])
            setWeddingCachedAt(cachedWedding.updatedAt)
            return
          }
        }
        setLoadError(err instanceof Error ? err.message : 'Could not load this wedding.')
      }
    }

    void loadWorkspace()
    return () => {
      cancelled = true
    }
  }, [weddingId, navigate])

  async function performSignOut() {
    await clearSnapshots()
    clearAuth()
    navigate({ to: '/login' })
  }

  const templateName = wedding ? formatTemplateName(wedding.culture_template, templates) : null

  const base = `/weddings/${weddingId}`
  const tabs = [
    {
      label: 'Overview',
      to: '/weddings/$weddingId' as const,
      active: pathname === base || pathname === `${base}/`,
      icon: LayoutDashboard,
    },
    {
      label: 'Events',
      to: '/weddings/$weddingId/events' as const,
      active: pathname.startsWith(`${base}/events`),
      icon: Calendar,
    },
    {
      label: 'Guests & RSVPs',
      to: '/weddings/$weddingId/guests' as const,
      active: pathname.startsWith(`${base}/guests`),
      icon: Users,
    },
    {
      label: 'Catering',
      to: '/weddings/$weddingId/catering' as const,
      active: pathname.startsWith(`${base}/catering`),
      icon: UtensilsCrossed,
    },
    {
      label: 'Hospitality',
      to: '/weddings/$weddingId/hospitality' as const,
      active: pathname.startsWith(`${base}/hospitality`),
      icon: BedDouble,
    },
    {
      label: 'Checklists',
      to: '/weddings/$weddingId/checklists' as const,
      active: pathname.startsWith(`${base}/checklists`),
      icon: CheckSquare,
    },
  ]

  return (
    <div className="min-h-screen bg-ivory text-ink">
      <header className="bg-royal-gradient border-b border-gold/40 text-ivory">
        <div className="mx-auto max-w-6xl px-5 pt-4 sm:px-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4">
            <div className="flex min-w-0 items-center gap-3.5">
              <Link
                to="/"
                title="Back to Portfolio"
                aria-label="Baraat — Back to Portfolio"
                className="shrink-0 text-gold transition hover:text-gold-light"
              >
                <BaraatMonogram size={40} />
              </Link>
              <div className="min-w-0">
                <div className="flex min-w-0 items-center gap-2.5">
                  <h1 className="font-display truncate text-2xl font-medium tracking-wide text-ivory sm:text-3xl">
                    {wedding?.title ?? (loadError ? 'Wedding unavailable' : 'Loading wedding…')}
                  </h1>
                  {wedding && (
                    <button
                      type="button"
                      onClick={openEditModal}
                      aria-label="Edit wedding details"
                      title="Edit wedding title, city, or dates"
                      className="inline-flex shrink-0 items-center gap-1 rounded-[2px] border border-gold/40 px-2 py-1 text-[10px] font-medium uppercase tracking-[0.12em] text-gold-light transition hover:border-gold hover:bg-gold/10 hover:text-ivory"
                    >
                      <Pencil className="h-3 w-3" />
                      Edit
                    </button>
                  )}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] tracking-wide text-ivory/75">
                  <Link
                    to="/"
                    className="inline-flex items-center gap-1 text-gold-light transition hover:text-ivory"
                  >
                    <ArrowLeft className="h-3 w-3" />
                    Portfolio
                  </Link>
                  {wedding && (
                    <span>
                      {[
                        '•',
                        wedding.city,
                        formatDateRange(wedding.start_date, wedding.end_date),
                        templateName ? templateName : null,
                      ]
                        .filter(Boolean)
                        .join(' • ')
                        .replace(/^• • /, '• ')}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {user && (
                <span className="hidden text-xs tracking-wide text-ivory/80 sm:inline">
                  {user.name}
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  if (pendingCount > 0) {
                    setShowSignOutConfirm(true)
                  } else {
                    void performSignOut()
                  }
                }}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[3px] border border-gold/40 px-3.5 py-1.5 text-[11px] font-medium uppercase tracking-[0.14em] text-ivory transition hover:border-gold hover:bg-gold/10"
              >
                <LogOut className="h-3.5 w-3.5 text-gold" />
                Sign Out
              </button>
            </div>
          </div>

          <div className="relative">
            <nav aria-label="Wedding sections" className="-mb-px flex gap-1 overflow-x-auto pr-8">
              {tabs.map((tab) => {
                const Icon = tab.icon
                return (
                  <Link
                    key={tab.label}
                    to={tab.to}
                    params={{ weddingId }}
                    className={`inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-[11px] font-medium uppercase tracking-[0.14em] transition ${
                      tab.active
                        ? 'border-gold text-gold-light'
                        : 'border-transparent text-ivory/70 hover:text-ivory'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {tab.label}
                  </Link>
                )
              })}
            </nav>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-burgundy-900 to-transparent sm:hidden"
            />
          </div>
        </div>
      </header>

      <OfflineStatusBanner cachedAt={weddingCachedAt} />

      <main className="mx-auto max-w-6xl px-5 py-8 sm:px-6">
        {loadError ? (
          <div className="rounded-[4px] border border-rose-300 bg-ivory-light p-8 text-center">
            <h2 className="font-display text-2xl font-medium text-ink">
              Unable to load this wedding
            </h2>
            <p className="mt-1.5 text-sm text-ink-muted">{loadError}</p>
            <Link
              to="/"
              className="mt-5 inline-flex min-h-[44px] items-center gap-2 rounded-[3px] bg-burgundy-900 px-5 py-2.5 text-xs font-medium uppercase tracking-[0.16em] text-ivory hover:bg-burgundy-800"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-gold" />
              Back to Portfolio
            </Link>
          </div>
        ) : (
          <Outlet />
        )}
      </main>

      {showEdit && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-burgundy-950/65 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !editSaving) setShowEdit(false)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-wedding-title"
            className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-t-[6px] border border-gold/65 bg-ivory-light p-5 sm:rounded-[4px] sm:p-7"
          >
            <div className="mb-5 flex items-start justify-between gap-3 border-b border-gold/25 pb-4">
              <div>
                <p className="editorial-kicker text-[10px] text-gold-dark">Celebration Details</p>
                <h2
                  id="edit-wedding-title"
                  className="font-display mt-1 text-3xl font-medium text-ink"
                >
                  Edit <span className="italic">Wedding</span>
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowEdit(false)}
                disabled={editSaving}
                aria-label="Close dialog"
                className="flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-[3px] text-ink-muted hover:bg-ivory-warm hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveWedding} className="space-y-4">
              {editError && (
                <div
                  role="alert"
                  className="rounded-[3px] border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900"
                >
                  {editError}
                </div>
              )}

              <div>
                <label
                  htmlFor="edit-wedding-name"
                  className="editorial-kicker mb-1.5 block text-[10px] text-ink-soft"
                >
                  Couple / Wedding Title
                </label>
                <input
                  id="edit-wedding-name"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="min-h-[44px] w-full rounded-[3px] border border-gold/55 bg-white px-3.5 py-2 text-base text-ink sm:text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-wedding-city"
                  className="editorial-kicker mb-1.5 block text-[10px] text-ink-soft"
                >
                  City <span className="normal-case tracking-normal text-ink-subtle">(optional)</span>
                </label>
                <input
                  id="edit-wedding-city"
                  value={editCity}
                  onChange={(e) => setEditCity(e.target.value)}
                  placeholder="e.g. Jaipur"
                  className="min-h-[44px] w-full rounded-[3px] border border-gold/55 bg-white px-3.5 py-2 text-base text-ink sm:text-sm"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-wedding-start"
                    className="editorial-kicker mb-1.5 block text-[10px] text-ink-soft"
                  >
                    Start Date
                  </label>
                  <input
                    id="edit-wedding-start"
                    type="date"
                    value={editStartDate}
                    onChange={(e) => {
                      const next = e.target.value
                      setEditStartDate(next)
                      if (editEndDate && (!next || editEndDate < next)) {
                        setEditEndDate('')
                      }
                    }}
                    className="min-h-[44px] w-full rounded-[3px] border border-gold/55 bg-white px-3 py-2 text-base text-ink sm:text-sm"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-wedding-end"
                    className="editorial-kicker mb-1.5 block text-[10px] text-ink-soft"
                  >
                    End Date
                  </label>
                  <input
                    id="edit-wedding-end"
                    type="date"
                    min={editStartDate || undefined}
                    disabled={!editStartDate}
                    value={editEndDate}
                    onChange={(e) => setEditEndDate(e.target.value)}
                    className="min-h-[44px] w-full rounded-[3px] border border-gold/55 bg-white px-3 py-2 text-base text-ink disabled:bg-ivory-warm disabled:text-ink-subtle sm:text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEdit(false)}
                  disabled={editSaving}
                  className="min-h-[44px] rounded-[3px] border border-gold/55 px-4 py-2 text-xs font-medium uppercase tracking-[0.14em] text-ink hover:bg-ivory-warm"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="min-h-[44px] rounded-[3px] bg-burgundy-900 px-5 py-2 text-xs font-medium uppercase tracking-[0.16em] text-ivory hover:bg-burgundy-800 disabled:opacity-60"
                >
                  {editSaving ? 'Saving…' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={showSignOutConfirm}
        title="Unsynced offline changes"
        description={`You have ${pendingCount} offline update${pendingCount === 1 ? '' : 's'} waiting to sync. They will remain queued on this device until you sign back in, while cached guest data will be cleared for privacy.`}
        confirmLabel="Sign out anyway"
        destructive
        onConfirm={() => {
          setShowSignOutConfirm(false)
          void performSignOut()
        }}
        onCancel={() => setShowSignOutConfirm(false)}
      />
    </div>
  )
}
