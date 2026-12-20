import type { ReactNode } from 'react'
import { X } from 'lucide-react'

interface PageHeaderProps {
  title: string
  description?: string
  actions?: ReactNode
}

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-xl font-bold tracking-tight text-stone-900">{title}</h2>
        {description && (
          <p className="mt-0.5 max-w-2xl text-sm text-stone-600">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

interface AlertBannerProps {
  kind: 'error' | 'success' | 'warning'
  children: ReactNode
  onDismiss?: () => void
  dismissLabel?: string
}

const BANNER_STYLES: Record<AlertBannerProps['kind'], string> = {
  error: 'border-red-200 bg-red-50 text-red-800',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  warning: 'border-amber-200 bg-amber-50 text-amber-900',
}

export function AlertBanner({
  kind,
  children,
  onDismiss,
  dismissLabel = 'Dismiss message',
}: AlertBannerProps) {
  return (
    <div
      role={kind === 'error' ? 'alert' : 'status'}
      className={`flex items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-sm ${BANNER_STYLES[kind]}`}
    >
      <div className="min-w-0 flex-1">{children}</div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={dismissLabel}
          className="shrink-0 rounded-md p-2 -mr-1 opacity-70 transition hover:bg-black/5 hover:opacity-100 sm:mr-0 sm:p-1"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  )
}

interface EmptyStateProps {
  icon: ReactNode
  title: string
  description: string
  actions?: ReactNode
}

export function EmptyState({ icon, title, description, actions }: EmptyStateProps) {
  return (
    <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-10 text-center">
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-saffron-50 text-saffron-700 ring-1 ring-saffron-200/70">
        {icon}
      </div>
      <h3 className="mt-3 text-base font-semibold text-stone-900">{title}</h3>
      <p className="mx-auto mt-1 max-w-md text-sm text-stone-600">{description}</p>
      {actions && <div className="mt-5 flex flex-wrap justify-center gap-2">{actions}</div>}
    </div>
  )
}

interface LoadingSkeletonProps {
  variant?: 'cards' | 'rows' | 'dashboard' | 'table'
  count?: number
  label?: string
}

export function LoadingSkeleton({
  variant = 'rows',
  count = 4,
  label = 'Loading…',
}: LoadingSkeletonProps) {
  const items = Array.from({ length: count }, (_, i) => i)

  if (variant === 'dashboard') {
    return (
      <div className="space-y-6" role="status" aria-label={label}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-xl border border-stone-200 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
            >
              <div className="h-3 w-20 rounded bg-stone-200" />
              <div className="mt-3 h-7 w-16 rounded bg-stone-200" />
            </div>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-44 animate-pulse rounded-xl border border-stone-200 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
            >
              <div className="h-4 w-32 rounded bg-stone-200" />
              <div className="mt-2 h-3 w-20 rounded bg-stone-100" />
              <div className="mt-6 h-6 w-24 rounded bg-stone-200" />
              <div className="mt-3 h-2 w-full rounded-full bg-stone-100" />
            </div>
          ))}
        </div>
        <span className="sr-only">{label}</span>
      </div>
    )
  }

  if (variant === 'cards') {
    return (
      <div
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
        role="status"
        aria-label={label}
      >
        {items.map((i) => (
          <div
            key={i}
            className="h-32 animate-pulse rounded-xl border border-stone-200 bg-white p-5 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="h-5 w-36 rounded bg-stone-200" />
              <div className="h-5 w-16 rounded-full bg-stone-100" />
            </div>
            <div className="mt-5 h-3 w-28 rounded bg-stone-100" />
            <div className="mt-2 h-3 w-40 rounded bg-stone-100" />
          </div>
        ))}
        <span className="sr-only">{label}</span>
      </div>
    )
  }

  if (variant === 'table') {
    return (
      <div
        className="overflow-hidden rounded-xl border border-stone-200 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
        role="status"
        aria-label={label}
      >
        <div className="h-10 border-b border-stone-200 bg-stone-50" />
        <div className="divide-y divide-stone-100">
          {items.map((i) => (
            <div key={i} className="flex animate-pulse items-center justify-between gap-4 px-4 py-4">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="h-4 w-36 max-w-full rounded bg-stone-200" />
                <div className="h-3 w-52 max-w-full rounded bg-stone-100" />
              </div>
              <div className="flex shrink-0 gap-2">
                <div className="h-7 w-7 rounded bg-stone-100" />
                <div className="h-7 w-7 rounded bg-stone-100" />
                <div className="hidden h-7 w-20 rounded bg-stone-100 sm:block" />
              </div>
            </div>
          ))}
        </div>
        <span className="sr-only">{label}</span>
      </div>
    )
  }

  return (
    <div className="space-y-3" role="status" aria-label={label}>
      {items.map((i) => (
        <div
          key={i}
          className="animate-pulse rounded-xl border border-stone-200 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 space-y-2">
              <div className="h-4 w-44 rounded bg-stone-200" />
              <div className="h-3 w-64 max-w-full rounded bg-stone-100" />
            </div>
            <div className="h-6 w-14 rounded bg-stone-100" />
          </div>
        </div>
      ))}
      <span className="sr-only">{label}</span>
    </div>
  )
}
