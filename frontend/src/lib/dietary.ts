import type { DietaryCounts, DietaryPref, WeddingCateringReport } from './types'

export interface DietaryMeta {
  value: DietaryPref
  label: string
  shortLabel: string
  badgeClass: string
  pillActiveClass: string
}

export const DIETARY_OPTIONS: DietaryMeta[] = [
  {
    value: 'vegetarian',
    label: 'Vegetarian',
    shortLabel: 'Veg',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    pillActiveClass: 'bg-emerald-600 text-white border-emerald-600',
  },
  {
    value: 'jain',
    label: 'Jain',
    shortLabel: 'Jain',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    pillActiveClass: 'bg-amber-600 text-white border-amber-600',
  },
  {
    value: 'vegan',
    label: 'Vegan',
    shortLabel: 'Vegan',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    pillActiveClass: 'bg-teal-600 text-white border-teal-600',
  },
  {
    value: 'eggetarian',
    label: 'Eggetarian',
    shortLabel: 'Egg',
    badgeClass: 'bg-yellow-50 text-yellow-900 border-yellow-300',
    pillActiveClass: 'bg-yellow-100 text-yellow-900 border-yellow-500 ring-1 ring-yellow-300',
  },
  {
    value: 'non_veg',
    label: 'Non-Veg',
    shortLabel: 'Non-Veg',
    badgeClass: 'bg-rose-50 text-rose-800 border-rose-200',
    pillActiveClass: 'bg-rose-700 text-white border-rose-700',
  },
  {
    value: 'other',
    label: 'Other',
    shortLabel: 'Other',
    badgeClass: 'bg-stone-100 text-stone-700 border-stone-300',
    pillActiveClass: 'bg-stone-700 text-white border-stone-700',
  },
]

export const DIETARY_META: Record<DietaryPref, DietaryMeta> = {
  unspecified: {
    value: 'unspecified',
    label: 'Unspecified',
    shortLabel: 'Unspecified',
    badgeClass: 'bg-stone-50 text-stone-500 border-stone-200',
    pillActiveClass: 'bg-stone-600 text-white border-stone-600',
  },
  vegetarian: DIETARY_OPTIONS[0],
  jain: DIETARY_OPTIONS[1],
  vegan: DIETARY_OPTIONS[2],
  eggetarian: DIETARY_OPTIONS[3],
  non_veg: DIETARY_OPTIONS[4],
  other: DIETARY_OPTIONS[5],
}

export const COMMON_ALLERGENS = [
  'Peanuts',
  'Tree nuts',
  'Dairy',
  'Gluten',
  'Shellfish',
  'Soy',
  'Sesame',
  'Eggs',
]

export function parseAllergies(raw: string | null | undefined): string[] {
  if (!raw) return []
  const seen = new Set<string>()
  const out: string[] = []
  for (const part of raw.split(/[,;]/)) {
    const trimmed = part.trim()
    if (!trimmed) continue
    const key = trimmed.toLowerCase()
    if (key === 'none' || key === 'nil' || key === 'n/a' || key === 'na' || key === '-') continue
    if (!seen.has(key)) {
      seen.add(key)
      out.push(trimmed)
    }
  }
  return out
}

export function formatAllergies(list: string[]): string | null {
  const cleaned = parseAllergies(list.join(', '))
  return cleaned.length > 0 ? cleaned.join(', ') : null
}

export function normalizeDietaryPref(raw: string): DietaryPref {
  const v = raw.trim().toLowerCase()
  if (!v || v === 'unspecified' || v === 'none' || v === '-') return 'unspecified'
  if (v === 'vegetarian' || v === 'veg' || v === 'veggie' || v === 'pure veg' || v === 'pure-veg') {
    return 'vegetarian'
  }
  if (v === 'jain' || v === 'jain veg' || v === 'jain vegetarian') return 'jain'
  if (v === 'vegan' || v === 'plant based' || v === 'plant-based') return 'vegan'
  if (v === 'eggetarian' || v === 'egg' || v === 'eggs') return 'eggetarian'
  if (
    v === 'non_veg' ||
    v === 'non-veg' ||
    v === 'non veg' ||
    v === 'nonveg' ||
    v === 'non vegetarian' ||
    v === 'non-vegetarian'
  ) {
    return 'non_veg'
  }
  return 'other'
}

export function emptyDietaryCounts(): DietaryCounts {
  return {
    vegetarian: 0,
    jain: 0,
    vegan: 0,
    eggetarian: 0,
    non_veg: 0,
    other: 0,
    unspecified: 0,
  }
}

export function csvEscape(value: string | number | null | undefined): string {
  const str = String(value ?? '')
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export function buildCateringCsv(report: WeddingCateringReport): string {
  const lines: string[] = []
  lines.push(
    [
      'Event',
      'Date',
      'Venue',
      'Invited',
      'Confirmed Attending',
      'Adults',
      'Kids',
      'Pending',
      'Declined',
      'Jain',
      'Vegetarian',
      'Vegan',
      'Eggetarian',
      'Non-Veg',
      'Other',
      'Unspecified',
      'Guests w/ Allergies',
      'Allergy Breakdown',
    ].join(','),
  )

  for (const ev of report.events) {
    const allergySummary = ev.allergy_breakdown
      .map((a) => `${a.allergen} (${a.count})`)
      .join('; ')
    lines.push(
      [
        ev.event_name,
        ev.starts_at ?? '',
        ev.venue_name ?? '',
        ev.invited_guests,
        ev.attending,
        ev.attending_adults,
        ev.attending_kids,
        ev.pending,
        ev.declined,
        ev.dietary.jain,
        ev.dietary.vegetarian,
        ev.dietary.vegan,
        ev.dietary.eggetarian,
        ev.dietary.non_veg,
        ev.dietary.other,
        ev.dietary.unspecified,
        ev.allergy_guest_count,
        allergySummary,
      ]
        .map(csvEscape)
        .join(','),
    )
  }

  const flaggedRows: string[] = []
  for (const ev of report.events) {
    for (const g of ev.flagged_guests) {
      flaggedRows.push(
        [
          ev.event_name,
          g.household_name,
          g.guest_name,
          g.is_child === 1 ? 'Kid' : 'Adult',
          DIETARY_META[g.dietary_pref]?.label ?? g.dietary_pref,
          g.allergies ?? '',
          g.dietary_notes ?? '',
        ]
          .map(csvEscape)
          .join(','),
      )
    }
  }

  if (flaggedRows.length > 0) {
    lines.push('')
    lines.push('Event,Household,Guest,Age Group,Meal Preference,Allergies,Special Notes')
    lines.push(...flaggedRows)
  }

  return lines.join('\n')
}

export function downloadCateringCsv(weddingTitle: string, report: WeddingCateringReport) {
  const csv = buildCateringCsv(report)
  const slug = weddingTitle
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = `${slug || 'wedding'}-catering-counts.csv`
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
