import { RefreshCw, WifiOff, X } from 'lucide-react'
import { useRegisterSW } from 'virtual:pwa-register/react'

export function PwaPrompt() {
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError(error) {
      console.error('Service worker registration error:', error)
    },
  })

  if (!offlineReady && !needRefresh) {
    return null
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex max-w-sm items-start gap-3 rounded-[4px] border border-gold/65 bg-burgundy-950 px-4 py-3 text-ivory shadow-lg"
    >
      <div className="mt-0.5 shrink-0 text-gold">
        {needRefresh ? <RefreshCw className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}
      </div>
      <div className="min-w-0 flex-1 text-xs leading-relaxed">
        {needRefresh ? (
          <>
            <p className="font-medium text-ivory">Update ready</p>
            <p className="mt-0.5 text-ivory/75">
              Reload when convenient between guest check-ins to use the latest version.
            </p>
            <div className="mt-2.5 flex items-center gap-2">
              <button
                type="button"
                onClick={() => void updateServiceWorker(true)}
                className="inline-flex items-center gap-1.5 rounded-[3px] bg-gold px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-burgundy-950 transition hover:bg-gold-light"
              >
                <RefreshCw className="h-3 w-3" />
                Reload
              </button>
              <button
                type="button"
                onClick={() => setNeedRefresh(false)}
                className="rounded-[3px] border border-gold/40 px-2.5 py-1.5 text-[11px] text-ivory/80 hover:border-gold hover:text-ivory"
              >
                Later
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="font-medium text-ivory">Ready for offline use</p>
            <p className="mt-0.5 text-ivory/75">
              Baraat is cached on this device for low-connectivity check-in desks.
            </p>
          </>
        )}
      </div>
      <button
        type="button"
        onClick={() => {
          setOfflineReady(false)
          setNeedRefresh(false)
        }}
        aria-label="Dismiss notification"
        className="-mr-1 -mt-1 shrink-0 rounded p-1 text-ivory/60 hover:bg-white/10 hover:text-ivory"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  )
}
