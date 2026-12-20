import { useMemo, useRef, useState } from 'react'
import {
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  Link2,
  Loader2,
  Upload,
  X,
} from 'lucide-react'
import { apiFetch } from '../lib/api'
import {
  SAMPLE_SPREADSHEET_TEXT,
  buildImportRows,
  detectHeaderAndMapping,
  downloadSampleCsvTemplate,
  extractGoogleSheetCsvUrl,
  getColumnLabel,
  parseDelimitedText,
  readSpreadsheetFile,
  type ColumnMapping,
  type ParsedSheet,
} from '../lib/spreadsheetImport'
import type { ImportGuestsResponse, WeddingEvent } from '../lib/types'

type SourceTab = 'file' | 'paste' | 'gsheet'

interface GuestImportPanelProps {
  weddingId: string
  events: WeddingEvent[]
  onImported: () => Promise<void>
  onClose: () => void
}

const FIELD_META: { key: keyof ColumnMapping; label: string; required?: boolean }[] = [
  { key: 'household_name', label: 'Household Name', required: true },
  { key: 'guest_name', label: 'Guest Name', required: true },
  { key: 'side', label: 'Side (bride / groom / mutual)' },
  { key: 'phone', label: 'Phone / WhatsApp' },
  { key: 'is_child', label: 'Child / Kid?' },
  { key: 'dietary_pref', label: 'Dietary (Jain / Veg / Non-Veg)' },
  { key: 'allergies', label: 'Allergies' },
]

export function GuestImportPanel({ weddingId, events, onImported, onClose }: GuestImportPanelProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [tab, setTab] = useState<SourceTab>('file')
  const [sheets, setSheets] = useState<ParsedSheet[]>([])
  const [activeSheetIdx, setActiveSheetIdx] = useState(0)
  const [pasteText, setPasteText] = useState('')
  const [sheetUrl, setSheetUrl] = useState('')
  const [loadingSource, setLoadingSource] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [sourceError, setSourceError] = useState<string | null>(null)

  // Mapping & options
  const [hasHeader, setHasHeader] = useState(true)
  const [mapping, setMapping] = useState<ColumnMapping>({
    household_name: null,
    guest_name: null,
    side: null,
    phone: null,
    is_child: null,
    dietary_pref: null,
    allergies: null,
  })
  const [fillDownHousehold, setFillDownHousehold] = useState(true)
  const [defaultHouseholdToGuest, setDefaultHouseholdToGuest] = useState(true)
  const [inviteEventIds, setInviteEventIds] = useState<string[]>(() => events.map((ev) => ev.id))

  // Import state
  const [importing, setImporting] = useState(false)
  const [importError, setImportError] = useState<string | null>(null)
  const [importStatus, setImportStatus] = useState<string | null>(null)

  const currentSheet = sheets[activeSheetIdx] ?? null
  const allRows = currentSheet?.rows ?? []
  const colCount = allRows[0]?.length ?? 0

  const columnOptions = useMemo(() => {
    const first = allRows[0] ?? []
    return Array.from({ length: colCount }, (_, idx) => ({
      index: idx,
      label: hasHeader ? first[idx]?.trim() || getColumnLabel(idx) : getColumnLabel(idx),
    }))
  }, [allRows, colCount, hasHeader])

  const preview = useMemo(
    () =>
      buildImportRows(allRows, mapping, {
        hasHeader,
        fillDownHousehold,
        defaultHouseholdToGuest,
      }),
    [allRows, mapping, hasHeader, fillDownHousehold, defaultHouseholdToGuest],
  )

  function applyLoadedSheets(loaded: ParsedSheet[], initialIdx = 0) {
    setSheets(loaded)
    setActiveSheetIdx(initialIdx)
    setImportError(null)
    setImportStatus(null)
    const target = loaded[initialIdx]
    if (target) {
      const detected = detectHeaderAndMapping(target.rows)
      setHasHeader(detected.hasHeader)
      setMapping(detected.mapping)
    }
  }

  function handleSelectSheet(idx: number) {
    setActiveSheetIdx(idx)
    const target = sheets[idx]
    if (target) {
      const detected = detectHeaderAndMapping(target.rows)
      setHasHeader(detected.hasHeader)
      setMapping(detected.mapping)
    }
  }

  async function handleFileSelected(file: File | undefined) {
    if (!file) return
    setLoadingSource(true)
    setSourceError(null)
    setImportStatus(null)
    try {
      const loaded = await readSpreadsheetFile(file)
      applyLoadedSheets(loaded)
    } catch (err) {
      setSourceError(err instanceof Error ? err.message : 'Could not read this file.')
      setSheets([])
    } finally {
      setLoadingSource(false)
    }
  }

  function handleParsePaste(text: string) {
    setPasteText(text)
    setSourceError(null)
    setImportStatus(null)
    if (!text.trim()) {
      setSheets([])
      return
    }
    const rows = parseDelimitedText(text)
    if (rows.length === 0) {
      setSheets([])
      return
    }
    applyLoadedSheets([{ name: 'Pasted rows', rows }])
  }

  async function handleFetchGoogleSheet() {
    setSourceError(null)
    setImportStatus(null)
    const csvUrl = extractGoogleSheetCsvUrl(sheetUrl)
    if (!csvUrl) {
      setSourceError(
        'Please paste a valid Google Sheets URL (for example: https://docs.google.com/spreadsheets/d/...).',
      )
      return
    }

    setLoadingSource(true)
    try {
      const res = await fetch(csvUrl)
      if (!res.ok) {
        throw new Error('blocked')
      }
      const text = await res.text()
      if (text.trim().startsWith('<!DOCTYPE') || text.trim().startsWith('<html')) {
        throw new Error('private')
      }
      const rows = parseDelimitedText(text)
      if (rows.length === 0) {
        throw new Error('empty')
      }
      applyLoadedSheets([{ name: 'Google Sheet', rows }])
    } catch (err) {
      const kind = err instanceof Error ? err.message : ''
      if (kind === 'empty') {
        setSourceError('That Google Sheet tab appears to be empty.')
      } else {
        setSourceError(
          'Could not fetch this Google Sheet. Make sure sharing is set to "Anyone with the link can view", or download it as .xlsx/.csv and use the Upload or Paste tab instead.',
        )
      }
      setSheets([])
    } finally {
      setLoadingSource(false)
    }
  }

  async function handleConfirmImport() {
    if (preview.rows.length === 0) return
    setImporting(true)
    setImportError(null)
    setImportStatus(null)
    try {
      const res = await apiFetch<ImportGuestsResponse>(`/weddings/${weddingId}/guests/import`, {
        method: 'POST',
        body: JSON.stringify({
          rows: preview.rows,
          invite_event_ids: inviteEventIds,
        }),
      })
      const parts = [
        `${res.households_created} new ${res.households_created === 1 ? 'household' : 'households'}`,
      ]
      if (res.households_merged > 0) {
        parts.push(`merged into ${res.households_merged} existing`)
      }
      parts.push(`added ${res.guests_created} ${res.guests_created === 1 ? 'guest' : 'guests'}`)
      const skippedSuffix =
        res.guests_skipped > 0
          ? ` (skipped ${res.guests_skipped} duplicate ${res.guests_skipped === 1 ? 'guest' : 'guests'})`
          : ''
      setImportStatus(`Imported ${parts.join(', ')}${skippedSuffix}.`)
      setSheets([])
      setPasteText('')
      setSheetUrl('')
      await onImported()
    } catch (err) {
      setImportError(err instanceof Error ? err.message : 'Failed to import guests.')
    } finally {
      setImporting(false)
    }
  }

  const canImport = preview.rows.length > 0 && mapping.guest_name !== null && !importing

  return (
    <div className="space-y-4 rounded-xl border border-stone-200 bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-bold text-stone-900">Import guests from a spreadsheet</h3>
          <p className="text-xs text-stone-600">
            Upload an Excel (.xlsx) or CSV file, paste directly from Excel or Google Sheets, or load
            a shared Google Sheet link.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close import panel"
          className="rounded-lg p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Step Indicator */}
      <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-stone-500">
        <span
          className={`rounded-full px-2 py-0.5 ${
            !currentSheet ? 'bg-maroon-800 text-white' : 'bg-emerald-50 text-emerald-700'
          }`}
        >
          1. Choose source
        </span>
        <span aria-hidden="true">→</span>
        <span
          className={`rounded-full px-2 py-0.5 ${
            currentSheet && !importStatus
              ? 'bg-maroon-800 text-white'
              : importStatus
                ? 'bg-emerald-50 text-emerald-700'
                : 'bg-stone-100 text-stone-500'
          }`}
        >
          2. Match columns &amp; preview
        </span>
        <span aria-hidden="true">→</span>
        <span
          className={`rounded-full px-2 py-0.5 ${
            importStatus ? 'bg-emerald-600 text-white' : 'bg-stone-100 text-stone-500'
          }`}
        >
          3. Import
        </span>
      </div>

      {/* Source Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-lg bg-stone-100 p-1 text-xs font-medium">
        <button
          type="button"
          onClick={() => {
            setTab('file')
            setSourceError(null)
          }}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${
            tab === 'file' ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <FileSpreadsheet className="h-3.5 w-3.5" />
          Upload Excel / CSV
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('paste')
            setSourceError(null)
          }}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${
            tab === 'paste'
              ? 'bg-white text-stone-900 shadow-xs'
              : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <ClipboardPaste className="h-3.5 w-3.5" />
          Paste from Excel / Sheets
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('gsheet')
            setSourceError(null)
          }}
          className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 transition ${
            tab === 'gsheet'
              ? 'bg-white text-stone-900 shadow-xs'
              : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <Link2 className="h-3.5 w-3.5" />
          Google Sheets Link
        </button>
      </div>

      {/* Tab Body */}
      {tab === 'file' && (
        <div className="space-y-2.5">
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setDragging(true)
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              setDragging(false)
              void handleFileSelected(e.dataTransfer.files?.[0])
            }}
            onClick={() => fileInputRef.current?.click()}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-7 text-center transition ${
              dragging
                ? 'border-maroon-800 bg-saffron-50'
                : 'border-stone-300 bg-stone-50/70 hover:border-saffron-500'
            }`}
          >
            {loadingSource ? (
              <Loader2 className="h-7 w-7 animate-spin text-maroon-800" />
            ) : (
              <Upload className="h-7 w-7 text-saffron-600" />
            )}
            <p className="mt-2 text-sm font-medium text-stone-800">
              {loadingSource
                ? 'Reading spreadsheet...'
                : 'Drop an .xlsx or .csv file here, or click to browse'}
            </p>
            <p className="mt-0.5 text-xs text-stone-500">
              Columns can be in any order — you&apos;ll confirm them before importing.
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.csv,.tsv,.txt"
              className="hidden"
              onChange={(e) => {
                void handleFileSelected(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </div>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={downloadSampleCsvTemplate}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-maroon-800 hover:underline"
            >
              <Download className="h-3.5 w-3.5" />
              Download sample template (.csv)
            </button>
          </div>
        </div>
      )}

      {tab === 'paste' && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="paste-sheet-input" className="text-xs text-stone-600">
              Select cells in Excel or Google Sheets, copy (Ctrl/Cmd+C), and paste below. Both tab
              and comma-separated rows work.
            </label>
            <button
              type="button"
              onClick={() => handleParsePaste(SAMPLE_SPREADSHEET_TEXT)}
              className="rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100"
            >
              Load example
            </button>
          </div>
          <textarea
            id="paste-sheet-input"
            rows={5}
            value={pasteText}
            onChange={(e) => handleParsePaste(e.target.value)}
            placeholder={SAMPLE_SPREADSHEET_TEXT}
            className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-base sm:text-xs"
          />
        </div>
      )}

      {tab === 'gsheet' && (
        <div className="space-y-2">
          <label htmlFor="gsheet-url" className="block text-xs text-stone-600">
            Paste a Google Sheets link shared as{' '}
            <span className="font-medium text-stone-800">
              &ldquo;Anyone with the link can view&rdquo;
            </span>
            . For private sheets, use the Upload or Paste tab instead.
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="gsheet-url"
              type="url"
              value={sheetUrl}
              onChange={(e) => setSheetUrl(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/..."
              className="flex-1 rounded-lg border border-stone-300 px-3 py-2 text-base sm:text-sm"
            />
            <button
              type="button"
              onClick={() => void handleFetchGoogleSheet()}
              disabled={!sheetUrl.trim() || loadingSource}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-maroon-800 px-4 py-2 text-sm font-semibold text-white hover:bg-maroon-900 disabled:opacity-50"
            >
              {loadingSource && <Loader2 className="h-4 w-4 animate-spin" />}
              Load Sheet
            </button>
          </div>
        </div>
      )}

      {sourceError && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
        >
          {sourceError}
        </div>
      )}

      {/* Mapping & Preview */}
      {currentSheet && allRows.length > 0 && (
        <div className="space-y-4 border-t border-stone-200 pt-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              {sheets.length > 1 && (
                <div className="flex items-center gap-1.5 text-xs">
                  <label htmlFor="sheet-select" className="font-medium text-stone-700">
                    Sheet tab:
                  </label>
                  <select
                    id="sheet-select"
                    value={activeSheetIdx}
                    onChange={(e) => handleSelectSheet(Number(e.target.value))}
                    className="rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-base sm:py-1 sm:text-xs"
                  >
                    {sheets.map((s, idx) => (
                      <option key={s.name} value={idx}>
                        {s.name} ({s.rows.length} rows)
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-stone-700">
                <input
                  type="checkbox"
                  checked={hasHeader}
                  onChange={(e) => setHasHeader(e.target.checked)}
                  className="rounded border-stone-300 text-maroon-800"
                />
                First row is column headers
              </label>
            </div>
            <span className="text-xs font-medium text-stone-600">
              {preview.rows.length} valid guest{preview.rows.length === 1 ? '' : 's'}
              {preview.skippedCount > 0 && (
                <span className="text-amber-700"> • {preview.skippedCount} skipped</span>
              )}
            </span>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            {FIELD_META.map((field) => (
              <div key={field.key}>
                <label
                  htmlFor={`map-${field.key}`}
                  className="mb-1 block text-xs font-medium text-stone-600"
                >
                  {field.label}
                  {field.required && <span className="ml-0.5 text-rose-600">*</span>}
                </label>
                <select
                  id={`map-${field.key}`}
                  value={mapping[field.key] ?? ''}
                  onChange={(e) => {
                    const val = e.target.value === '' ? null : Number(e.target.value)
                    setMapping((prev) => ({ ...prev, [field.key]: val }))
                  }}
                  className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-base sm:py-1.5 sm:text-xs"
                >
                  <option value="">— Skip —</option>
                  {columnOptions.map((col) => (
                    <option key={col.index} value={col.index}>
                      {col.label}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-stone-600">
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={fillDownHousehold}
                onChange={(e) => setFillDownHousehold(e.target.checked)}
                className="rounded border-stone-300 text-maroon-800"
              />
              Fill down blank household names from row above
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={defaultHouseholdToGuest}
                onChange={(e) => setDefaultHouseholdToGuest(e.target.checked)}
                className="rounded border-stone-300 text-maroon-800"
              />
              Use guest name if household is blank
            </label>
          </div>

          {events.length > 0 && (
            <div>
              <span className="mb-1.5 block text-xs font-medium text-stone-600">
                Invite newly created households to events
              </span>
              <div className="flex flex-wrap gap-2">
                {events.map((ev) => {
                  const checked = inviteEventIds.includes(ev.id)
                  return (
                    <label
                      key={ev.id}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs ${
                        checked
                          ? 'border-maroon-800 bg-saffron-50 text-maroon-900'
                          : 'border-stone-200 bg-white text-stone-600'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setInviteEventIds((prev) =>
                            checked ? prev.filter((id) => id !== ev.id) : [...prev, ev.id],
                          )
                        }
                      />
                      {ev.name}
                    </label>
                  )
                })}
              </div>
            </div>
          )}

          {/* Preview table */}
          {preview.rows.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-stone-200">
              <table className="min-w-full divide-y divide-stone-200 text-left text-xs">
                <thead className="bg-stone-50 font-semibold text-stone-500">
                  <tr>
                    <th className="px-3 py-2">Household</th>
                    <th className="px-3 py-2">Guest</th>
                    <th className="px-3 py-2">Side</th>
                    <th className="px-3 py-2">Phone</th>
                    <th className="px-3 py-2">Child</th>
                    <th className="px-3 py-2">Dietary</th>
                    <th className="px-3 py-2">Allergies</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 bg-white">
                  {preview.rows.slice(0, 5).map((row, i) => (
                    <tr key={`${row.household_name}-${row.guest_name}-${i}`}>
                      <td className="px-3 py-1.5 font-medium text-stone-900">
                        {row.household_name}
                      </td>
                      <td className="px-3 py-1.5 text-stone-700">{row.guest_name}</td>
                      <td className="px-3 py-1.5 capitalize text-stone-600">{row.side}</td>
                      <td className="px-3 py-1.5 text-stone-600">{row.phone || '—'}</td>
                      <td className="px-3 py-1.5 text-stone-600">{row.is_child ? 'Yes' : 'No'}</td>
                      <td className="px-3 py-1.5 capitalize text-stone-600">
                        {row.dietary_pref === 'unspecified'
                          ? '—'
                          : row.dietary_pref.replace('_', '-')}
                      </td>
                      <td className="px-3 py-1.5 text-stone-600">{row.allergies || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {preview.rows.length > 5 && (
                <div className="border-t border-stone-100 bg-stone-50 px-3 py-1.5 text-[11px] text-stone-500">
                  Showing first 5 of {preview.rows.length} rows ready to import.
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {importError && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
        >
          {importError}
        </div>
      )}
      {importStatus && (
        <div
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800"
        >
          {importStatus}
        </div>
      )}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-700 hover:bg-stone-50"
        >
          Close
        </button>
        {currentSheet && (
          <button
            type="button"
            onClick={() => void handleConfirmImport()}
            disabled={!canImport}
            className="inline-flex items-center gap-1.5 rounded-lg bg-maroon-800 px-4 py-1.5 text-sm font-semibold text-white hover:bg-maroon-900 disabled:opacity-50"
          >
            {importing && <Loader2 className="h-4 w-4 animate-spin" />}
            Import {preview.rows.length} {preview.rows.length === 1 ? 'Guest' : 'Guests'}
          </button>
        )}
      </div>
    </div>
  )
}
