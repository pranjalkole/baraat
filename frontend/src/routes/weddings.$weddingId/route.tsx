import { createFileRoute, Link, Outlet, useNavigate, useRouterState } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  BedDouble,
  Calendar,
  CheckSquare,
  LayoutDashboard,
  LogOut,
  Users,
  UtensilsCrossed,
} from 'lucide-react'
import { apiFetch } from '../../lib/api'
import { clearAuth, getStoredUser, getToken } from '../../lib/auth'
import { formatDateRange } from '../../lib/dates'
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

  const templateName = wedding
    ? templates.find((t) => t.id === wedding.culture_template)?.name ??
      wedding.culture_template.replace(/_/g, ' ')
    : null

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
      label: 'Checklists',
      to: '/weddings/$weddingId/checklists' as const,
      active: pathname.startsWith(`${base}/checklists`),
      icon: CheckSquare,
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
  ]

  return (
    <div className="min-h-screen bg-stone-50">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto max-w-6xl px-4 pt-3">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
            <div className="min-w-0">
              <div className="mb-1 flex items-center gap-1.5 text-xs text-stone-500">
                <Link
                  to="/"
                  className="inline-flex items-center gap-1 font-medium text-stone-600 transition hover:text-maroon-800"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  All weddings
                </Link>
                {wedding && (
                  <>
                    <span aria-hidden="true">/</span>
                    <span className="truncate text-stone-500">{wedding.title}</span>
                  </>
                )}
              </div>
              <h1 className="truncate text-lg font-bold text-maroon-900 sm:text-xl">
                {wedding?.title ?? (loadError ? 'Wedding unavailable' : 'Loading wedding...')}
              </h1>
              {wedding && (
                <p className="text-xs text-stone-500">
                  {[
                    wedding.city,
                    formatDateRange(wedding.start_date, wedding.end_date),
                    templateName ? `${templateName} template` : null,
                  ]
                    .filter(Boolean)
                    .join(' • ')}
                </p>
              )}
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

          <nav aria-label="Wedding sections" className="-mb-px flex gap-1 overflow-x-auto">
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
                      : 'border-transparent text-stone-600 hover:border-stone-300 hover:text-stone-900'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </Link>
              )
            })}
          </nav>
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
    </div>
  )
}
