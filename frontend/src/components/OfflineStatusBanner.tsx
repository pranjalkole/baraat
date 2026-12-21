import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  CloudOff,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { useOnlineStatus } from '../lib/useOnlineStatus'
import { formatRelativeCacheTime } from '../lib/offlineSync'

export function OfflineStatusBanner({ cachedAt }: { cachedAt?: string | null }) {
  const {
    isOnline,
    isSyncing,
    authRequired,
    items,
    pendingCount,
    failedItems,
    syncNow,
    retryItem,
    discardItem,
  } = useOnlineStatus()
  const [expanded, setExpanded] = useState(false)

  if (isOnline && pendingCount === 0 && !authRequired) {
    return null
  }

  const cacheLabel = formatRelativeCacheTime(cachedAt ?? null)
  const isErrorTone = failedItems.length > 0 || authRequired

  return (
    <div
      role="status"
      aria-live="polite"
      className={`border-b ${
        isErrorTone
          ? 'border-rose-300 bg-rose-50/95 text-rose-950'
          : 'border-gold/55 bg-saffron-50 text-ink'
      }`}
    >
      <div className="mx-auto max-w-6xl px-5 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5 text-xs sm:text-sm">
            {isErrorTone ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-rose-700" />
            ) : !isOnline ? (
              <CloudOff className="h-4 w-4 shrink-0 text-gold-dark" />
            ) : (
              <RefreshCw
                className={`h-4 w-4 shrink-0 text-gold-dark ${isSyncing ? 'animate-spin' : ''}`}
              />
            )}
            <span className="min-w-0">
              {authRequired ? (
                <>
                  <strong className="font-semibold">Session expired.</strong>{' '}
                  {pendingCount} offline update{pendingCount === 1 ? '' : 's'} are safely stored on
                  this device.{' '}
                  <Link to="/login" className="font-semibold underline underline-offset-2">
                    Sign in to resume sync
                  </Link>
                  .
                </>
              ) : !isOnline ? (
                <>
                  <strong className="font-semibold">Offline mode</strong>
                  {cacheLabel ? ` — showing data saved ${cacheLabel}` : ''}. Check-ins and room
                  assignments are queued locally
                  {pendingCount > 0
                    ? ` (${pendingCount} waiting to sync).`
                    : ' and will sync when reconnected.'}
                </>
              ) : isSyncing ? (
                <>
                  Syncing {pendingCount} pending update{pendingCount === 1 ? '' : 's'}…
                </>
              ) : failedItems.length > 0 ? (
                <>
                  <strong className="font-semibold">
                    {failedItems.length} offline update{failedItems.length === 1 ? '' : 's'} need
                    attention
                  </strong>
                  {pendingCount > failedItems.length
                    ? ` (${pendingCount - failedItems.length} still pending).`
                    : '.'}
                </>
              ) : (
                <>
                  {pendingCount} offline update{pendingCount === 1 ? '' : 's'} waiting to sync.
                </>
              )}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {isOnline && !authRequired && pendingCount > 0 && (
              <button
                type="button"
                onClick={() => void syncNow()}
                disabled={isSyncing}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[3px] border border-gold-dark/50 bg-white px-3 py-1 text-xs font-medium text-ink transition hover:bg-ivory-warm disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                {isSyncing ? 'Syncing…' : 'Sync now'}
              </button>
            )}
            {pendingCount > 0 && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                aria-expanded={expanded}
                className="inline-flex min-h-[34px] items-center gap-1 rounded-[3px] px-2 py-1 text-xs font-medium text-ink-soft hover:bg-black/5"
              >
                Details
                {expanded ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </button>
            )}
          </div>
        </div>

        {expanded && items.length > 0 && (
          <ul className="mt-3 divide-y divide-gold/25 rounded-[4px] border border-gold/35 bg-white/90 text-xs">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium text-ink">{item.label}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider ${
                        item.status === 'failed'
                          ? 'bg-rose-100 text-rose-800'
                          : 'bg-saffron-100 text-saffron-900'
                      }`}
                    >
                      {item.status === 'failed' ? 'Needs review' : 'Queued'}
                    </span>
                  </div>
                  {item.lastError && (
                    <p className="mt-0.5 text-[11px] text-rose-700">{item.lastError}</p>
                  )}
                </div>
                {item.id !== undefined && (
                  <div className="flex shrink-0 items-center gap-1.5">
                    {item.status === 'failed' && isOnline && !authRequired && (
                      <button
                        type="button"
                        onClick={() => void retryItem(item.id!)}
                        className="inline-flex items-center gap-1 rounded border border-stone-300 px-2 py-1 text-[11px] font-medium text-stone-700 hover:bg-stone-50"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Retry
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void discardItem(item.id!)}
                      className="inline-flex items-center gap-1 rounded border border-rose-200 px-2 py-1 text-[11px] font-medium text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3 w-3" />
                      Discard
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
