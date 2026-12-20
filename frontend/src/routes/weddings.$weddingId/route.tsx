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
  Sparkles,
  Users,
  UtensilsCrossed,
  X,
} from 'lucide-react'
import { apiFetch } from '../../lib/api'
import { clearAuth, getStoredUser, getToken } from '../../lib/auth'
import { formatDateRange } from '../../lib/dates'
import { formatTemplateName } from '../../lib/labels'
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
  const [loadError, setLoadError] = useState<string | null>(null)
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
    setLoadError(null)
    Promise.all([
      apiFetch<Wedding>(`/weddings/${weddingId}`),
      apiFetch<CulturalTemplate[]>('/templates', { skipAuth: true }).catch(() => []),
    ])
      .then(([w, t]) => {
        setWedding(w)
        setTemplates(t)
      })
      .catch((err) => {
        setLoadError(err instanceof Error ? err.message : 'Could not load this wedding.')
      })
  }, [weddingId, navigate])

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
    <div className="min-h-screen bg-stone-50">
      <header className="border-b border-stone-200 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
        <div className="mx-auto max-w-6xl px-4 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
            <div className="flex min-w-0 items-center gap-3">
              <Link
                to="/"
                title="Back to All weddings"
                aria-label="Baraat — Back to All weddings"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-maroon-800 text-amber-200 transition hover:bg-maroon-900"
              >
                <Sparkles className="h-4 w-4" />
              </Link>
              <div className="min-w-0">
                <div className="flex min-w-0 items-center gap-2">
                  <h1 className="font-display truncate text-xl font-bold tracking-tight text-maroon-900 sm:text-2xl">
                    {wedding?.title ?? (loadError ? 'Wedding unavailable' : 'Loading wedding...')}
                  </h1>
                  {wedding && (
                    <button
                      type="button"
                      onClick={openEditModal}
                      aria-label="Edit wedding details"
                      title="Edit wedding title, city, or dates"
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-stone-200 px-2 py-1 text-xs font-medium text-stone-600 transition hover:border-stone-300 hover:bg-stone-50 hover:text-maroon-800 sm:py-0.5"
                    >
                      <Pencil className="h-3 w-3" />
                      Edit
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-500">
                  <Link
                    to="/"
                    className="inline-flex items-center gap-1 font-medium text-stone-600 transition hover:text-maroon-800"
                  >
                    <ArrowLeft className="h-3 w-3" />
                    All weddings
                  </Link>
                  {wedding && (
                    <span>
                      {[
                        '•',
                        wedding.city,
                        formatDateRange(wedding.start_date, wedding.end_date),
                        templateName ? `Started from ${templateName}` : null,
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
              {user && <span className="hidden text-sm text-stone-600 sm:inline">{user.name}</span>}
              <button
                type="button"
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

          <div className="relative">
            <nav aria-label="Wedding sections" className="-mb-px flex gap-1 overflow-x-auto pr-8">
              {tabs.map((tab) => {
                const Icon = tab.icon
                return (
                  <Link
                    key={tab.label}
                    to={tab.to}
                    params={{ weddingId }}
                    className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium transition ${
                      tab.active
                        ? 'border-maroon-800 text-maroon-800'
                        : 'border-transparent text-stone-600 hover:bg-stone-50/70 hover:text-stone-900'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {tab.label}
                  </Link>
                )
              })}
            </nav>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-white to-transparent sm:hidden"
            />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        {loadError ? (
          <div className="rounded-xl border border-red-200 bg-white p-6 text-center">
            <h2 className="text-base font-semibold text-stone-900">Unable to load this wedding</h2>
            <p className="mt-1 text-sm text-stone-600">{loadError}</p>
            <Link
              to="/"
              className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-maroon-800 px-4 py-2 text-sm font-semibold text-white hover:bg-maroon-900"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to All weddings
            </Link>
          </div>
        ) : (
          <Outlet />
        )}
      </main>

      {showEdit && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !editSaving) setShowEdit(false)
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-wedding-title"
            className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-stone-200 bg-white p-4 shadow-xl sm:p-6"
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h2 id="edit-wedding-title" className="text-base font-bold text-stone-900">
                  Edit Wedding Details
                </h2>
                <p className="mt-0.5 text-xs text-stone-500">
                  Update the title, city, or tentative dates shown across the planner and RSVP
                  links.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowEdit(false)}
                disabled={editSaving}
                aria-label="Close dialog"
                className="-m-1 shrink-0 rounded-lg p-2 text-stone-400 hover:bg-stone-100 hover:text-stone-700 sm:m-0 sm:p-1"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveWedding} className="space-y-3.5">
              {editError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                >
                  {editError}
                </div>
              )}

              <div>
                <label
                  htmlFor="edit-wedding-name"
                  className="mb-1 block text-xs font-medium text-stone-600"
                >
                  Couple / Wedding Title
                </label>
                <input
                  id="edit-wedding-name"
                  required
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:text-sm focus:border-saffron-600 focus:outline-none focus:ring-2 focus:ring-saffron-100"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-wedding-city"
                  className="mb-1 block text-xs font-medium text-stone-600"
                >
                  City <span className="font-normal text-stone-400">(optional)</span>
                </label>
                <input
                  id="edit-wedding-city"
                  value={editCity}
                  onChange={(e) => setEditCity(e.target.value)}
                  placeholder="e.g. Jaipur"
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:text-sm focus:border-saffron-600 focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-wedding-start"
                    className="mb-1 block text-xs font-medium text-stone-600"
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
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:text-sm focus:border-saffron-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-wedding-end"
                    className="mb-1 block text-xs font-medium text-stone-600"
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
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:text-sm disabled:bg-stone-100 disabled:text-stone-400"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowEdit(false)}
                  disabled={editSaving}
                  className="rounded-lg border border-stone-300 px-3.5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="rounded-lg bg-maroon-800 px-4 py-2 text-sm font-semibold text-white hover:bg-maroon-900 disabled:opacity-60"
                >
                  {editSaving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
