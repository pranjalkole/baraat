import { useState } from 'react'
import { AlertTriangle } from 'lucide-react'
import { COMMON_ALLERGENS, DIETARY_OPTIONS, formatAllergies, parseAllergies } from '../lib/dietary'
import type { DietaryPref } from '../lib/types'

export interface GuestDietaryValue {
  dietary_pref: DietaryPref
  allergies: string
  dietary_notes: string
}

interface GuestDietaryEditorProps {
  idPrefix: string
  guestName: string
  isChild?: boolean
  value: GuestDietaryValue
  disabled?: boolean
  compact?: boolean
  onChange: (next: GuestDietaryValue) => void
}

export function GuestDietaryEditor({
  idPrefix,
  guestName,
  isChild,
  value,
  disabled,
  compact,
  onChange,
}: GuestDietaryEditorProps) {
  const [showAllergies, setShowAllergies] = useState(
    () => Boolean(value.allergies.trim()) || !compact,
  )
  const activeAllergies = parseAllergies(value.allergies)
  const activeLower = new Set(activeAllergies.map((a) => a.toLowerCase()))

  function toggleAllergen(allergen: string) {
    const lower = allergen.toLowerCase()
    const nextList = activeLower.has(lower)
      ? activeAllergies.filter((a) => a.toLowerCase() !== lower)
      : [...activeAllergies, allergen]
    onChange({
      ...value,
      allergies: formatAllergies(nextList) ?? '',
    })
  }

  return (
    <div
      className={`rounded-xl border border-stone-200 bg-stone-50/60 ${compact ? 'p-3' : 'p-3.5'}`}
    >
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <span className="text-sm font-medium text-stone-900">{guestName}</span>
          {isChild && (
            <span className="rounded bg-stone-200/70 px-1.5 py-0.5 text-[10px] font-medium text-stone-600">
              Kid
            </span>
          )}
        </div>
        {compact && !showAllergies && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => setShowAllergies(true)}
            className="inline-flex items-center gap-1 py-1 text-[11px] font-medium text-maroon-800 hover:underline disabled:opacity-50 sm:py-0"
          >
            <AlertTriangle className="h-3 w-3" />
            Add allergy / note
          </button>
        )}
      </div>

      {/* Meal preference quick pills */}
      <div className="flex flex-wrap gap-1.5">
        {DIETARY_OPTIONS.map((opt) => {
          const active = value.dietary_pref === opt.value
          return (
            <button
              key={opt.value}
              type="button"
              disabled={disabled}
              aria-pressed={active}
              onClick={() =>
                onChange({
                  ...value,
                  dietary_pref: active ? 'unspecified' : opt.value,
                })
              }
              className={`rounded-lg border px-3 py-2 text-xs font-medium transition disabled:opacity-50 sm:px-2.5 sm:py-1 ${
                active
                  ? opt.pillActiveClass
                  : 'border-stone-200 bg-white text-stone-700 hover:border-stone-400'
              }`}
            >
              {opt.label}
            </button>
          )
        })}
      </div>

      {/* Allergies & extra note */}
      {showAllergies && (
        <div className="mt-2.5 space-y-2 border-t border-stone-200/70 pt-2.5">
          <div>
            <div className="mb-1 flex items-center gap-1 text-[11px] font-medium text-stone-600">
              <AlertTriangle className="h-3 w-3 text-amber-600" />
              Allergies
            </div>
            <div className="flex flex-wrap gap-1">
              {COMMON_ALLERGENS.map((allergen) => {
                const selected = activeLower.has(allergen.toLowerCase())
                return (
                  <button
                    key={allergen}
                    type="button"
                    disabled={disabled}
                    aria-pressed={selected}
                    onClick={() => toggleAllergen(allergen)}
                    className={`rounded-md border px-2.5 py-1.5 text-xs font-medium transition disabled:opacity-50 sm:px-2 sm:py-0.5 sm:text-[11px] ${
                      selected
                        ? 'border-red-400 bg-red-50 text-red-800'
                        : 'border-stone-200 bg-white text-stone-600 hover:border-stone-300'
                    }`}
                  >
                    {allergen}
                  </button>
                )
              })}
            </div>
            <input
              id={`${idPrefix}-allergies`}
              disabled={disabled}
              value={value.allergies}
              onChange={(e) => onChange({ ...value, allergies: e.target.value })}
              placeholder="Other allergies (comma-separated, e.g. Mustard, Kiwis)"
              className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-base disabled:bg-stone-100 sm:py-1.5 sm:text-xs"
            />
          </div>

          <div>
            <label
              htmlFor={`${idPrefix}-notes`}
              className="mb-1 block text-[11px] font-medium text-stone-600"
            >
              Special notes <span className="font-normal text-stone-400">(optional)</span>
            </label>
            <input
              id={`${idPrefix}-notes`}
              disabled={disabled}
              value={value.dietary_notes}
              onChange={(e) => onChange({ ...value, dietary_notes: e.target.value })}
              placeholder="e.g. No onion/garlic, mild spice, soft food"
              className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-base disabled:bg-stone-100 sm:py-1.5 sm:text-xs"
            />
          </div>
        </div>
      )}
    </div>
  )
}
