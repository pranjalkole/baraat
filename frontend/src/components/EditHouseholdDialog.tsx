import { useEffect, useRef, useState, type FormEvent } from 'react'
import { X } from 'lucide-react'
import { apiFetch } from '../lib/api'
import { GuestDietaryEditor, type GuestDietaryValue } from './GuestDietaryEditor'
import type { Guest, Household, HouseholdDetail } from '../lib/types'

interface EditHouseholdDialogProps {
  open: boolean
  weddingId: string
  household: HouseholdDetail | null
  initialFocusField?: 'name' | 'phone'
  onSaved: (updated: Household, updatedGuests: Guest[]) => void
  onCancel: () => void
}

export function EditHouseholdDialog({
  open,
  weddingId,
  household,
  initialFocusField = 'name',
  onSaved,
  onCancel,
}: EditHouseholdDialogProps) {
  const [name, setName] = useState('')
  const [side, setSide] = useState<'bride' | 'groom' | 'mutual'>('bride')
  const [vipTier, setVipTier] = useState<'vip' | 'family' | 'standard'>('family')
  const [phone, setPhone] = useState('')
  const [needsAccommodation, setNeedsAccommodation] = useState(false)
  const [guestDietary, setGuestDietary] = useState<Record<string, GuestDietaryValue>>({})
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const nameInputRef = useRef<HTMLInputElement>(null)
  const phoneInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open || !household) return
    setName(household.name)
    setSide(household.side)
    setVipTier(household.vip_tier)
    setPhone(household.phone ?? '')
    setNeedsAccommodation(Boolean(household.needs_accommodation))
    const dMap: Record<string, GuestDietaryValue> = {}
    for (const g of household.guests) {
      dMap[g.id] = {
        dietary_pref: g.dietary_pref ?? 'unspecified',
        allergies: g.allergies ?? '',
        dietary_notes: g.dietary_notes ?? '',
      }
    }
    setGuestDietary(dMap)
    setError(null)
    setSaving(false)

    const raf = requestAnimationFrame(() => {
      if (initialFocusField === 'phone') {
        phoneInputRef.current?.focus()
      } else {
        nameInputRef.current?.focus()
      }
    })
    return () => cancelAnimationFrame(raf)
  }, [open, household, initialFocusField])

  useEffect(() => {
    if (!open) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape' && !saving) onCancel()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, saving, onCancel])

  if (!open || !household) return null

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!household) return

    const trimmedName = name.trim()
    if (!trimmedName) {
      setError('Household name is required.')
      nameInputRef.current?.focus()
      return
    }

    setSaving(true)
    setError(null)
    try {
      const updated = await apiFetch<Household>(
        `/weddings/${weddingId}/households/${household.id}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            name: trimmedName,
            side,
            vip_tier: vipTier,
            phone: phone.trim(),
            needs_accommodation: needsAccommodation,
          }),
        },
      )

      const updatedGuests = await Promise.all(
        household.guests.map(async (g) => {
          const next = guestDietary[g.id]
          if (!next) return g
          const changed =
            next.dietary_pref !== (g.dietary_pref ?? 'unspecified') ||
            next.allergies.trim() !== (g.allergies ?? '').trim() ||
            next.dietary_notes.trim() !== (g.dietary_notes ?? '').trim()
          if (!changed) return g
          return apiFetch<Guest>(`/weddings/${weddingId}/guests/${g.id}/dietary`, {
            method: 'PUT',
            body: JSON.stringify({
              dietary_pref: next.dietary_pref,
              allergies: next.allergies.trim() || null,
              dietary_notes: next.dietary_notes.trim() || null,
            }),
          })
        }),
      )

      onSaved(updated, updatedGuests)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update household.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onCancel()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-household-title"
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-stone-200 bg-white p-6 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 id="edit-household-title" className="text-base font-bold text-stone-900">
              Edit Household
            </h3>
            <p className="mt-0.5 text-xs text-stone-500">
              Update household details or add a phone number for WhatsApp invites.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={saving}
            aria-label="Close dialog"
            className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700 disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="edit-hh-name"
              className="mb-1 block text-xs font-medium text-stone-600"
            >
              Household Name
            </label>
            <input
              ref={nameInputRef}
              id="edit-hh-name"
              required
              disabled={saving}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Sharma Family"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-50"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="edit-hh-side"
                className="mb-1 block text-xs font-medium text-stone-600"
              >
                Side
              </label>
              <select
                id="edit-hh-side"
                disabled={saving}
                value={side}
                onChange={(e) => setSide(e.target.value as typeof side)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-50"
              >
                <option value="bride">Bride</option>
                <option value="groom">Groom</option>
                <option value="mutual">Mutual</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="edit-hh-tier"
                className="mb-1 block text-xs font-medium text-stone-600"
              >
                Priority
              </label>
              <select
                id="edit-hh-tier"
                disabled={saving}
                value={vipTier}
                onChange={(e) => setVipTier(e.target.value as typeof vipTier)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-50"
              >
                <option value="vip">VIP</option>
                <option value="family">Family</option>
                <option value="standard">Standard</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="edit-hh-phone"
              className="mb-1 block text-xs font-medium text-stone-600"
            >
              Phone{' '}
              <span className="font-normal text-stone-400">(optional, with country code)</span>
            </label>
            <input
              ref={phoneInputRef}
              id="edit-hh-phone"
              type="tel"
              disabled={saving}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+919876543210"
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:bg-stone-50"
            />
          </div>

          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              disabled={saving}
              checked={needsAccommodation}
              onChange={(e) => setNeedsAccommodation(e.target.checked)}
              className="h-4 w-4 rounded border-stone-300 text-maroon-800 focus:ring-maroon-800"
            />
            Needs accommodation
          </label>

          {household.guests.length > 0 && (
            <div className="space-y-2 border-t border-stone-100 pt-3">
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                  Dietary Preferences &amp; Allergies
                </h4>
                <p className="text-[11px] text-stone-500">
                  Changes update per-event catering counts automatically.
                </p>
              </div>
              <div className="space-y-2">
                {household.guests.map((g) => (
                  <GuestDietaryEditor
                    key={g.id}
                    idPrefix={`edit-diet-${g.id}`}
                    guestName={g.full_name}
                    isChild={g.is_child === 1}
                    disabled={saving}
                    compact
                    value={
                      guestDietary[g.id] ?? {
                        dietary_pref: 'unspecified',
                        allergies: '',
                        dietary_notes: '',
                      }
                    }
                    onChange={(next) => setGuestDietary((prev) => ({ ...prev, [g.id]: next }))}
                  />
                ))}
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
            >
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onCancel}
              disabled={saving}
              className="rounded-lg border border-stone-300 px-3.5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-maroon-800 px-4 py-2 text-sm font-semibold text-white hover:bg-maroon-900 disabled:opacity-60"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
