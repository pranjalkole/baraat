import readXlsxFile, { type CellValue } from 'read-excel-file/browser'
import { normalizeDietaryPref } from './dietary'
import type { DietaryPref } from './types'

export interface ImportGuestRow {
  household_name: string
  guest_name: string
  side: 'bride' | 'groom' | 'mutual'
  phone: string | null
  is_child: boolean
  dietary_pref: DietaryPref
  allergies: string | null
}

export interface ColumnMapping {
  household_name: number | null
  guest_name: number | null
  side: number | null
  phone: number | null
  is_child: number | null
  dietary_pref: number | null
  allergies: number | null
}

export interface ParsedSheet {
  name: string
  rows: string[][]
}

export const SAMPLE_SPREADSHEET_TEXT = [
  'Household Name\tGuest Name\tSide\tPhone\tChild?\tDietary\tAllergies',
  'Patel Family\tKiran Patel\tbride\t+919876543210\tno\tJain\tPeanuts',
  'Patel Family\tAarav Patel\tbride\t\tyes\tVegetarian\t',
  'Mehta Family\tRohan Mehta\tgroom\t+919811122233\tno\tNon-Veg\tDairy',
].join('\n')

function cellToString(value: CellValue | null | undefined): string {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  return String(value).trim()
}

function normalizeGrid(rawRows: string[][]): string[][] {
  const cleaned = rawRows.map((row) => row.map((cell) => cell.trim()))
  const nonEmpty = cleaned.filter((row) => row.some((cell) => cell.length > 0))
  const maxCols = nonEmpty.reduce((max, row) => Math.max(max, row.length), 0)
  return nonEmpty.map((row) => {
    if (row.length >= maxCols) return row
    return [...row, ...Array<string>(maxCols - row.length).fill('')]
  })
}

function detectDelimiter(text: string): '\t' | ',' {
  const sampleLines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .slice(0, 5)
  if (sampleLines.length === 0) return ','

  const tabCount = sampleLines.reduce((sum, line) => sum + (line.split('\t').length - 1), 0)
  const commaCount = sampleLines.reduce((sum, line) => sum + (line.split(',').length - 1), 0)
  return tabCount >= commaCount && tabCount > 0 ? '\t' : ','
}

export function parseDelimitedText(text: string): string[][] {
  const delimiter = detectDelimiter(text)
  const rows: string[][] = []
  let currentRow: string[] = []
  let currentCell = ''
  let inQuotes = false

  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    const next = text[i + 1]

    if (inQuotes) {
      if (char === '"' && next === '"') {
        currentCell += '"'
        i++
      } else if (char === '"') {
        inQuotes = false
      } else {
        currentCell += char
      }
      continue
    }

    if (char === '"') {
      inQuotes = true
    } else if (char === delimiter) {
      currentRow.push(currentCell)
      currentCell = ''
    } else if (char === '\r' && next === '\n') {
      currentRow.push(currentCell)
      rows.push(currentRow)
      currentRow = []
      currentCell = ''
      i++
    } else if (char === '\n' || char === '\r') {
      currentRow.push(currentCell)
      rows.push(currentRow)
      currentRow = []
      currentCell = ''
    } else {
      currentCell += char
    }
  }

  currentRow.push(currentCell)
  rows.push(currentRow)
  return normalizeGrid(rows)
}

export async function readSpreadsheetFile(file: File): Promise<ParsedSheet[]> {
  const lowerName = file.name.toLowerCase()

  if (lowerName.endsWith('.xls') && !lowerName.endsWith('.xlsx')) {
    throw new Error(
      'Legacy .xls files are not supported. In Excel, re-save the file as .xlsx or .csv and upload again.',
    )
  }

  if (lowerName.endsWith('.csv') || lowerName.endsWith('.tsv') || lowerName.endsWith('.txt')) {
    const text = await file.text()
    const rows = parseDelimitedText(text)
    if (rows.length === 0) {
      throw new Error('This file looks empty. Check that it has guest rows and try again.')
    }
    return [{ name: file.name, rows }]
  }

  if (lowerName.endsWith('.xlsx')) {
    const sheets = await readXlsxFile(file)
    const parsed = sheets
      .map((sheet) => ({
        name: sheet.sheet,
        rows: normalizeGrid(sheet.data.map((row) => row.map(cellToString))),
      }))
      .filter((sheet) => sheet.rows.length > 0)

    if (parsed.length === 0) {
      throw new Error('No non-empty sheets were found in this Excel workbook.')
    }
    return parsed
  }

  throw new Error('Unsupported file type. Please upload an .xlsx, .csv, or .tsv file.')
}

export function extractGoogleSheetCsvUrl(rawUrl: string): string | null {
  let url: URL
  try {
    url = new URL(rawUrl.trim())
  } catch {
    return null
  }

  if (!url.hostname.includes('docs.google.com')) return null
  const match = /\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/.exec(url.pathname)
  if (!match) return null

  const sheetId = match[1]
  const gidFromQuery = url.searchParams.get('gid')
  const gidFromHash = /gid=(\d+)/.exec(url.hash)?.[1] ?? null
  const gid = gidFromQuery || gidFromHash

  return `https://docs.google.com/spreadsheets/d/${sheetId}/gviz/tq?tqx=out:csv${
    gid ? `&gid=${encodeURIComponent(gid)}` : ''
  }`
}

const HEADER_PATTERNS: Record<keyof ColumnMapping, RegExp[]> = {
  household_name: [
    /^(household|household\s*name|family|family\s*name|group|group\s*name|invite\s*name)$/,
  ],
  guest_name: [/^(guest|guest\s*name|full\s*name|name|member|member\s*name)$/],
  side: [/^(side|family\s*side|bride\s*[/&-]?\s*groom|party)$/],
  phone: [
    /^(phone|phone\s*number|mobile|mobile\s*number|whatsapp|whatsapp\s*number|contact|contact\s*number|number|tel)$/,
  ],
  is_child: [
    /^(is\s*child|child|child\??|kid|kid\??|is\s*kid|age\s*group|adult\s*[/&-]?\s*kid|type)$/,
  ],
  dietary_pref: [
    /^(diet|dietary|dietary\s*pref(erence)?|food|food\s*pref(erence)?|meal|meal\s*pref(erence)?|veg\s*[/&-]?\s*non[\s-]?veg|jain)$/,
  ],
  allergies: [/^(allerg(y|ies)|food\s*allerg(y|ies)|allergic\s*to)$/],
}

export function getColumnLabel(index: number): string {
  let n = index
  let label = ''
  while (n >= 0) {
    label = String.fromCharCode((n % 26) + 65) + label
    n = Math.floor(n / 26) - 1
  }
  return `Column ${label}`
}

export function detectHeaderAndMapping(rows: string[][]): {
  hasHeader: boolean
  headers: string[]
  mapping: ColumnMapping
} {
  const emptyMapping: ColumnMapping = {
    household_name: null,
    guest_name: null,
    side: null,
    phone: null,
    is_child: null,
    dietary_pref: null,
    allergies: null,
  }
  if (rows.length === 0) {
    return { hasHeader: false, headers: [], mapping: emptyMapping }
  }

  const firstRow = rows[0]
  const mapping: ColumnMapping = { ...emptyMapping }
  let matchedFields = 0

  for (const field of Object.keys(HEADER_PATTERNS) as (keyof ColumnMapping)[]) {
    const patterns = HEADER_PATTERNS[field]
    const idx = firstRow.findIndex((cell) => {
      const normalized = cell.trim().toLowerCase()
      if (!normalized) return false
      return patterns.some((re) => re.test(normalized))
    })
    if (idx !== -1 && !Object.values(mapping).includes(idx)) {
      mapping[field] = idx
      matchedFields++
    }
  }

  const looksLikeDataRow = firstRow.some((cell) => /^\+?[\d\s\-()]{7,}$/.test(cell.trim()))
  const hasHeader =
    !looksLikeDataRow && (matchedFields >= 2 || (firstRow.length === 1 && matchedFields === 1))
  if (!hasHeader) {
    const colCount = firstRow.length
    const fallback: ColumnMapping = {
      household_name: colCount > 0 ? 0 : null,
      guest_name: colCount > 1 ? 1 : null,
      side: colCount > 2 ? 2 : null,
      phone: colCount > 3 ? 3 : null,
      is_child: colCount > 4 ? 4 : null,
      dietary_pref: colCount > 5 ? 5 : null,
      allergies: colCount > 6 ? 6 : null,
    }
    return {
      hasHeader: false,
      headers: firstRow.map((_, idx) => getColumnLabel(idx)),
      mapping: fallback,
    }
  }

  return {
    hasHeader: true,
    headers: firstRow.map((cell, idx) => cell.trim() || getColumnLabel(idx)),
    mapping,
  }
}

function normalizeSide(value: string): 'bride' | 'groom' | 'mutual' {
  const v = value.trim().toLowerCase()
  if (v === 'bride' || v === 'brides' || v === "bride's" || v === 'b') return 'bride'
  if (v === 'groom' || v === 'grooms' || v === "groom's" || v === 'g') return 'groom'
  return 'mutual'
}

function normalizeIsChild(value: string): boolean {
  const v = value.trim().toLowerCase()
  return v === 'true' || v === 'yes' || v === 'y' || v === '1' || v === 'kid' || v === 'child'
}

export function buildImportRows(
  allRows: string[][],
  mapping: ColumnMapping,
  options: {
    hasHeader: boolean
    fillDownHousehold: boolean
    defaultHouseholdToGuest: boolean
  },
): { rows: ImportGuestRow[]; skippedCount: number } {
  const dataRows = options.hasHeader ? allRows.slice(1) : allRows
  const rows: ImportGuestRow[] = []
  let skippedCount = 0
  let lastHousehold = ''

  for (const raw of dataRows) {
    const guestName = mapping.guest_name !== null ? (raw[mapping.guest_name] ?? '').trim() : ''
    let householdName =
      mapping.household_name !== null ? (raw[mapping.household_name] ?? '').trim() : ''

    if (!householdName && options.fillDownHousehold && lastHousehold) {
      householdName = lastHousehold
    }
    if (!householdName && options.defaultHouseholdToGuest && guestName) {
      householdName = guestName
    }

    if (!householdName || !guestName) {
      skippedCount++
      continue
    }

    lastHousehold = householdName

    const sideRaw = mapping.side !== null ? (raw[mapping.side] ?? '') : ''
    const phoneRaw = mapping.phone !== null ? (raw[mapping.phone] ?? '').trim() : ''
    const childRaw = mapping.is_child !== null ? (raw[mapping.is_child] ?? '') : ''
    const dietRaw = mapping.dietary_pref !== null ? (raw[mapping.dietary_pref] ?? '') : ''
    const allergyRaw = mapping.allergies !== null ? (raw[mapping.allergies] ?? '').trim() : ''

    rows.push({
      household_name: householdName,
      guest_name: guestName,
      side: normalizeSide(sideRaw),
      phone: phoneRaw || null,
      is_child: normalizeIsChild(childRaw),
      dietary_pref: normalizeDietaryPref(dietRaw),
      allergies: allergyRaw || null,
    })
  }

  return { rows, skippedCount }
}

export function downloadSampleCsvTemplate() {
  const csv = [
    'Household Name,Guest Name,Side,Phone,Child?,Dietary,Allergies',
    'Patel Family,Kiran Patel,bride,+919876543210,no,Jain,Peanuts',
    'Patel Family,Aarav Patel,bride,,yes,Vegetarian,',
    'Mehta Family,Rohan Mehta,groom,+919811122233,no,Non-Veg,Dairy',
  ].join('\n')

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'baraat-guest-template.csv'
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
