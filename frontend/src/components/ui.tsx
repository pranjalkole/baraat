import type { ReactNode } from 'react'
import { X } from 'lucide-react'

interface PageHeaderProps {
  title: string
  italicAccent?: string
  description?: string
  actions?: ReactNode
}

export function PageHeader({ title, italicAccent, description, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-gold/30 pb-5">
      <div className="min-w-0">
        <h2 className="font-display text-3xl font-medium tracking-tight text-ink sm:text-4xl">
          {title}
          {italicAccent && (
            <span className="ml-2 italic text-burgundy-800">{italicAccent}</span>
          )}
        </h2>
        {description && (
          <p className="mt-1 max-w-2xl text-sm text-ink-muted">{description}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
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
  error: 'border-rose-300 bg-rose-50/90 text-rose-900',
  success: 'border-emerald-300 bg-emerald-50/90 text-emerald-900',
  warning: 'border-gold/70 bg-ivory-light text-ink',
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
      className={`flex items-center justify-between gap-2 rounded-[4px] border px-4 py-3 text-sm ${BANNER_STYLES[kind]}`}
    >
      <div className="min-w-0 flex-1">{children}</div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label={dismissLabel}
          className="shrink-0 rounded-[3px] p-2 -mr-1 opacity-70 transition hover:bg-black/5 hover:opacity-100 sm:mr-0 sm:p-1"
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
    <div className="rounded-[4px] border border-dashed border-gold/60 bg-ivory-light px-6 py-12 text-center">
      <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-[4px] border border-gold/45 bg-ivory text-gold-dark">
        {icon}
      </div>
      <h3 className="font-display mt-4 text-2xl font-medium text-ink">{title}</h3>
      <p className="mx-auto mt-1.5 max-w-md text-sm text-ink-muted">{description}</p>
      {actions && <div className="mt-6 flex flex-wrap justify-center gap-2.5">{actions}</div>}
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
        <div className="h-32 animate-pulse rounded-[4px] border border-gold/30 bg-burgundy-900/90" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {items.map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-[4px] border border-gold/35 bg-ivory-light p-4"
            >
              <div className="h-2.5 w-20 rounded-[2px] bg-champagne" />
              <div className="mt-4 h-7 w-16 rounded-[2px] bg-champagne" />
            </div>
          ))}
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-44 animate-pulse rounded-[4px] border border-gold/30 bg-ivory-light p-5"
            >
              <div className="h-4 w-32 rounded-[2px] bg-champagne" />
              <div className="mt-2 h-3 w-20 rounded-[2px] bg-ivory-warm" />
              <div className="mt-6 h-6 w-24 rounded-[2px] bg-champagne" />
              <div className="mt-3 h-1.5 w-full rounded-[2px] bg-ivory-warm" />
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
            className="h-36 animate-pulse rounded-[4px] border border-gold/35 bg-ivory-light p-5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="h-5 w-36 rounded-[2px] bg-champagne" />
              <div className="h-5 w-16 rounded-[2px] bg-ivory-warm" />
            </div>
            <div className="mt-6 h-3 w-28 rounded-[2px] bg-ivory-warm" />
            <div className="mt-2 h-3 w-40 rounded-[2px] bg-ivory-warm" />
          </div>
        ))}
        <span className="sr-only">{label}</span>
      </div>
    )
  }

  if (variant === 'table') {
    return (
      <div
        className="overflow-hidden rounded-[4px] border border-gold/35 bg-ivory-light"
        role="status"
        aria-label={label}
      >
        <div className="h-10 border-b border-gold/25 bg-ivory-warm/70" />
        <div className="divide-y divide-gold/15">
          {items.map((i) => (
            <div key={i} className="flex animate-pulse items-center justify-between gap-4 px-4 py-4">
              <div className="min-w-0 flex-1 space-y-2">
                <div className="h-4 w-36 max-w-full rounded-[2px] bg-champagne" />
                <div className="h-3 w-52 max-w-full rounded-[2px] bg-ivory-warm" />
              </div>
              <div className="flex shrink-0 gap-2">
                <div className="h-7 w-7 rounded-[2px] bg-ivory-warm" />
                <div className="h-7 w-7 rounded-[2px] bg-ivory-warm" />
                <div className="hidden h-7 w-20 rounded-[2px] bg-ivory-warm sm:block" />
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
          className="animate-pulse rounded-[4px] border border-gold/35 bg-ivory-light p-4"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 space-y-2">
              <div className="h-4 w-44 rounded-[2px] bg-champagne" />
              <div className="h-3 w-64 max-w-full rounded-[2px] bg-ivory-warm" />
            </div>
            <div className="h-6 w-14 rounded-[2px] bg-ivory-warm" />
          </div>
        </div>
      ))}
      <span className="sr-only">{label}</span>
    </div>
  )
}
