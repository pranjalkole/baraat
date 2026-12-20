import type { CulturalTemplate } from './types'

const EVENT_CATEGORY_LABELS: Record<string, string> = {
  pre_wedding: 'Pre-Wedding',
  ceremony: 'Ceremony',
  reception: 'Reception',
  other: 'Other',
}

export function formatEventCategory(category: string): string {
  const known = EVENT_CATEGORY_LABELS[category]
  if (known) return known
  return category
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
}

export function formatTemplateName(
  templateId: string,
  templates: CulturalTemplate[] = [],
): string {
  const match = templates.find((t) => t.id === templateId)
  if (match) return match.name
  return templateId
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase())
}
