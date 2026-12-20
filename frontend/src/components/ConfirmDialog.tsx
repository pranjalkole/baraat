import { useEffect } from 'react'
import { X } from 'lucide-react'

interface ConfirmDialogProps {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  destructive?: boolean
  loading?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  loading = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  useEffect(() => {
    if (!open) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !loading) onCancel()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, loading, onCancel])

  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-burgundy-950/60 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onCancel()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-desc"
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-[4px] border border-gold/60 bg-ivory-light p-5 sm:p-7"
      >
        <div className="flex items-start justify-between gap-3">
          <h3
            id="confirm-dialog-title"
            className="font-display text-2xl font-medium text-ink"
          >
            {title}
          </h3>
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            aria-label="Close dialog"
            className="-m-1 shrink-0 rounded-[3px] p-2 text-ink-muted hover:bg-ivory-warm hover:text-ink disabled:opacity-50 sm:m-0 sm:p-1"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <p id="confirm-dialog-desc" className="mt-2.5 text-sm leading-relaxed text-ink-soft">
          {description}
        </p>
        <div className="mt-6 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="min-h-[44px] rounded-[3px] border border-gold/55 bg-transparent px-4 py-2 text-xs font-medium uppercase tracking-[0.14em] text-ink transition hover:bg-ivory-warm disabled:opacity-50 sm:min-h-0"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={loading}
            className={`min-h-[44px] rounded-[3px] px-5 py-2 text-xs font-medium uppercase tracking-[0.14em] text-ivory transition disabled:opacity-60 sm:min-h-0 ${
              destructive
                ? 'bg-rose-800 hover:bg-rose-900'
                : 'bg-burgundy-900 hover:bg-burgundy-800'
            }`}
          >
            {loading ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  )
}
