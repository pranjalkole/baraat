import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Plus, Trash2, Undo2, X } from 'lucide-react'
import { apiFetch } from '../lib/api'
import { GuestDietaryEditor, type GuestDietaryValue } from './GuestDietaryEditor'
import type {
  Guest,
  Household,
  HouseholdDetail,
  Rsvp,
  SaveHouseholdResponse,
} from '../lib/types'

interface EditHouseholdDialogProps {
  open: boolean
  weddingId: string
  household: HouseholdDetail | null
  initialFocusField?: 'name' | 'phone'
  onSaved: (updated: Household, updatedGuests: Guest[], updatedRsvps?: Rsvp[]) => void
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
  const [guests, setGuests] = useState<Guest[]>([])
  const [removedGuestIds, setRemovedGuestIds] = useState<Set<string>>(() => new Set())
  const [guestDietary, setGuestDietary] = useState<Record<string, GuestDietaryValue>>({})
  const [newGuestName, setNewGuestName] = useState('')
  const [newGuestIsChild, setNewGuestIsChild] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const tempGuestCounterRef = useRef(0)

  const nameInputRef = useRef<HTMLInputElement>(null)
  const phoneInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!open || !household) return
    setName(household.name)
    setSide(household.side)
    setVipTier(household.vip_tier)
    setPhone(household.phone ?? '')
    setNeedsAccommodation(Boolean(household.needs_accommodation))
    setGuests(household.guests)
    setRemovedGuestIds(new Set())
    const dMap: Record<string, GuestDietaryValue> = {}
    for (const g of household.guests) {
      dMap[g.id] = {
        dietary_pref: g.dietary_pref ?? 'unspecified',
        allergies: g.allergies ?? '',
        dietary_notes: g.dietary_notes ?? '',
      }
    }
    setGuestDietary(dMap)
    setNewGuestName('')
    setNewGuestIsChild(false)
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

  const TEMP_PREFIX = '__new__:'

  function handleAddGuest() {
    if (!household) return
    const trimmed = newGuestName.trim()
    if (!trimmed) return
    const tempId = `${TEMP_PREFIX}${++tempGuestCounterRef.current}`
    const draftGuest: Guest = {
      id: tempId,
      household_id: household.id,
      full_name: trimmed,
      is_child: newGuestIsChild ? 1 : 0,
      dietary_pref: 'unspecified',
      allergies: null,
      dietary_notes: null,
      phone: null,
    }
    setGuests((prev) => [...prev, draftGuest])
    setGuestDietary((prev) => ({
      ...prev,
      [tempId]: {
        dietary_pref: 'unspecified',
        allergies: '',
        dietary_notes: '',
      },
    }))
    setNewGuestName('')
    setNewGuestIsChild(false)
    setError(null)
  }

  function handleToggleRemoveGuest(guestId: string) {
    if (guestId.startsWith(TEMP_PREFIX)) {
      setGuests((prev) => prev.filter((g) => g.id !== guestId))
      setGuestDietary((prev) => {
        const next = { ...prev }
        delete next[guestId]
        return next
      })
      return
    }
    setRemovedGuestIds((prev) => {
      const next = new Set(prev)
      if (next.has(guestId)) {
        next.delete(guestId)
      } else {
        next.add(guestId)
      }
      return next
    })
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!household) return

    const trimmedName = name.trim()
    if (!trimmedName) {
      setError('Household name is required.')
      nameInputRef.current?.focus()
      return
    }

    const add_guests = guests
      .filter((g) => g.id.startsWith(TEMP_PREFIX))
      .map((g) => {
        const d = guestDietary[g.id]
        return {
          full_name: g.full_name,
          is_child: g.is_child === 1,
          dietary_pref: d?.dietary_pref ?? 'unspecified',
          allergies: d?.allergies.trim() || null,
          dietary_notes: d?.dietary_notes.trim() || null,
          phone: null,
        }
      })

    const remove_guest_ids = Array.from(removedGuestIds)

    const dietary_updates = guests
      .filter((g) => !g.id.startsWith(TEMP_PREFIX) && !removedGuestIds.has(g.id))
      .map((g) => {
        const next = guestDietary[g.id]
        if (!next) return null
        const changed =
          next.dietary_pref !== (g.dietary_pref ?? 'unspecified') ||
          next.allergies.trim() !== (g.allergies ?? '').trim() ||
          next.dietary_notes.trim() !== (g.dietary_notes ?? '').trim()
        if (!changed) return null
        return {
          guest_id: g.id,
          dietary_pref: next.dietary_pref,
          allergies: next.allergies.trim() || null,
          dietary_notes: next.dietary_notes.trim() || null,
        }
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)

    setSaving(true)
    setError(null)
    try {
      const res = await apiFetch<SaveHouseholdResponse>(
        `/weddings/${weddingId}/households/${household.id}/save`,
        {
          method: 'PUT',
          body: JSON.stringify({
            name: trimmedName,
            side,
            vip_tier: vipTier,
            phone: phone.trim(),
            needs_accommodation: needsAccommodation,
            add_guests,
            remove_guest_ids,
            dietary_updates,
          }),
        },
      )

      onSaved(res.household, res.guests, res.rsvps)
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
        className="max-h-[90dvh] w-full max-w-lg overflow-y-auto rounded-2xl border border-stone-200 bg-white p-4 shadow-xl sm:p-6"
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
            className="-m-1 shrink-0 rounded-lg p-2 text-stone-400 hover:bg-stone-100 hover:text-stone-700 disabled:opacity-50 sm:m-0 sm:p-1"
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
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base disabled:bg-stone-50 sm:text-sm"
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
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base disabled:bg-stone-50 sm:text-sm"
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
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base disabled:bg-stone-50 sm:text-sm"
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
              className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base disabled:bg-stone-50 sm:text-sm"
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

          <div className="space-y-2.5 border-t border-stone-100 pt-3">
            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                Family Members &amp; Dietary ({guests.length - removedGuestIds.size})
              </h4>
              <p className="text-[11px] text-stone-500">
                Add, remove, or update meal preferences. Changes are saved when you click Save
                Changes.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-stone-200 bg-stone-50/70 p-2">
              <input
                type="text"
                disabled={saving}
                value={newGuestName}
                onChange={(e) => setNewGuestName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleAddGuest()
                  }
                }}
                placeholder="Add member name (e.g. Kabir Sharma)"
                className="min-w-[160px] flex-1 rounded-md border border-stone-300 bg-white px-2.5 py-2 text-base sm:py-1.5 sm:text-xs"
              />
              <label className="inline-flex cursor-pointer items-center gap-1 text-xs text-stone-600">
                <input
                  type="checkbox"
                  disabled={saving}
                  checked={newGuestIsChild}
                  onChange={(e) => setNewGuestIsChild(e.target.checked)}
                  className="rounded border-stone-300 text-maroon-800"
                />
                Kid
              </label>
              <button
                type="button"
                disabled={saving || !newGuestName.trim()}
                onClick={handleAddGuest}
                className="inline-flex items-center gap-1 rounded-md bg-maroon-800 px-3 py-2 text-xs font-semibold text-white hover:bg-maroon-900 disabled:opacity-50 sm:px-2.5 sm:py-1.5"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>

            {guests.length > 0 && (
              <div className="space-y-2">
                {guests.map((g) => {
                  const isRemoved = removedGuestIds.has(g.id)
                  const isNew = g.id.startsWith(TEMP_PREFIX)
                  return (
                    <div
                      key={g.id}
                      className={`relative rounded-xl ${
                        isRemoved
                          ? 'opacity-55 ring-1 ring-red-200'
                          : isNew
                            ? 'ring-1 ring-amber-300'
                            : ''
                      }`}
                    >
                      <GuestDietaryEditor
                        idPrefix={`edit-diet-${g.id}`}
                        guestName={
                          isRemoved
                            ? `${g.full_name} (will be removed)`
                            : isNew
                              ? `${g.full_name} (new)`
                              : g.full_name
                        }
                        isChild={g.is_child === 1}
                        disabled={saving || isRemoved}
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
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => handleToggleRemoveGuest(g.id)}
                        aria-label={isRemoved ? `Undo remove ${g.full_name}` : `Remove ${g.full_name}`}
                        title={isRemoved ? `Undo remove ${g.full_name}` : `Remove ${g.full_name}`}
                        className={`absolute right-1.5 top-1.5 rounded p-2 disabled:opacity-40 sm:right-2.5 sm:top-2.5 sm:p-1 ${
                          isRemoved
                            ? 'text-amber-700 hover:bg-amber-50 hover:text-amber-800'
                            : 'text-stone-400 hover:bg-red-50 hover:text-red-600'
                        }`}
                      >
                        {isRemoved ? (
                          <Undo2 className="h-3.5 w-3.5" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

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
