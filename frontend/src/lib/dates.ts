export function getLocalTodayISO(): string {
  const now = new Date()
  const year = now.getFullYear()
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function parseDateOnly(iso: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim())
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2]) - 1
  const day = Number(match[3])
  return new Date(year, month, day)
}

function parseDateTime(iso: string): Date | null {
  const trimmed = iso.trim()
  const match = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(trimmed)
  if (match) {
    return new Date(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      Number(match[4]),
      Number(match[5]),
    )
  }
  const dateOnly = parseDateOnly(trimmed)
  if (dateOnly) return dateOnly
  const parsed = new Date(trimmed)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

export function formatDateRange(start: string | null, end: string | null): string | null {
  if (!start && !end) return null

  const startDate = start ? parseDateOnly(start) : null
  const endDate = end ? parseDateOnly(end) : null

  const fullFmt = new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
  const dayMonthFmt = new Intl.DateTimeFormat('en-IN', {
    day: 'numeric',
    month: 'short',
  })

  if (startDate && endDate && start !== end) {
    if (
      startDate.getFullYear() === endDate.getFullYear() &&
      startDate.getMonth() === endDate.getMonth()
    ) {
      return `${startDate.getDate()}–${fullFmt.format(endDate)}`
    }
    if (startDate.getFullYear() === endDate.getFullYear()) {
      return `${dayMonthFmt.format(startDate)} – ${fullFmt.format(endDate)}`
    }
    return `${fullFmt.format(startDate)} – ${fullFmt.format(endDate)}`
  }

  if (startDate) return fullFmt.format(startDate)
  if (endDate) return fullFmt.format(endDate)
  return start || end || null
}

export function formatDateTime(iso: string | null): string | null {
  if (!iso) return null
  const date = parseDateTime(iso)
  if (!date) return iso.replace('T', ' ')

  const hasTime = /[T ]\d{2}:\d{2}/.test(iso)
  if (!hasTime) {
    return new Intl.DateTimeFormat('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(date)
  }

  const datePart = new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  }).format(date)
  const timePart = new Intl.DateTimeFormat('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
  }).format(date)

  return `${datePart} · ${timePart}`
}

/**
 * Returns true if a wedding's start or end date falls in peak South Asian
 * winter shaadi season (November through February).
 */
export function isWinterShaadiSeason(start: string | null, end: string | null): boolean {
  const dates = [start, end].filter((d): d is string => Boolean(d))
  if (dates.length === 0) return false
  for (const iso of dates) {
    const parsed = parseDateOnly(iso)
    if (!parsed) continue
    const month = parsed.getMonth() // 0 = Jan, 1 = Feb, 10 = Nov, 11 = Dec
    if (month === 10 || month === 11 || month === 0 || month === 1) {
      return true
    }
  }
  return false
}
