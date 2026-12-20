import { createFileRoute, useBlocker } from '@tanstack/react-router'
import { useEffect, useState, type FormEvent } from 'react'
import {
  AlertTriangle,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Save,
  Send,
  Trash2,
  Upload,
  Users,
} from 'lucide-react'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { EditHouseholdDialog } from '../../components/EditHouseholdDialog'
import { GuestImportPanel } from '../../components/GuestImportPanel'
import { AlertBanner, EmptyState, LoadingSkeleton, PageHeader } from '../../components/ui'
import { apiFetch } from '../../lib/api'
import { DIETARY_META, parseAllergies } from '../../lib/dietary'
import type {
  BatchSetInvitesResponse,
  DietaryPref,
  Guest,
  Household,
  HouseholdDetail,
  Rsvp,
  WeddingEvent,
  WhatsAppBroadcastResult,
  WhatsAppMessageRecord,
  WhatsAppStatus,
} from '../../lib/types'

function sameIdSet(a: string[], b: string[]): boolean {
  if (a.length !== b.length) return false
  const setA = new Set(a)
  for (const id of b) {
    if (!setA.has(id)) return false
  }
  return true
}

function diffCellCount(a: string[], b: string[]): number {
  const setA = new Set(a)
  const setB = new Set(b)
  let diff = 0
  for (const id of setA) {
    if (!setB.has(id)) diff++
  }
  for (const id of setB) {
    if (!setA.has(id)) diff++
  }
  return diff
}

export const Route = createFileRoute('/weddings/$weddingId/guests')({
  component: GuestsPage,
})

function GuestsPage() {
  const { weddingId } = Route.useParams()
  const [households, setHouseholds] = useState<HouseholdDetail[]>([])
  const [events, setEvents] = useState<WeddingEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [pageError, setPageError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [sideFilter, setSideFilter] = useState('all')
  const [dietFilter, setDietFilter] = useState('all')
  const [missingPhoneOnly, setMissingPhoneOnly] = useState(false)
  const [showAdd, setShowAdd] = useState(false)
  const [showImport, setShowImport] = useState(false)
  const [editTarget, setEditTarget] = useState<{
    household: HouseholdDetail
    focus: 'name' | 'phone'
  } | null>(null)
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const [waStatus, setWaStatus] = useState<WhatsAppStatus | null>(null)
  const [waMessages, setWaMessages] = useState<WhatsAppMessageRecord[]>([])
  const [sendingId, setSendingId] = useState<string | null>(null)
  const [broadcasting, setBroadcasting] = useState(false)
  const [waBanner, setWaBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  // Staged invite edits (saved in a single batch transaction)
  const [pendingInvites, setPendingInvites] = useState<Record<string, string[]>>({})
  const [savingChanges, setSavingChanges] = useState(false)
  const [saveBanner, setSaveBanner] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null)

  // Confirm dialogs
  const [deleteTarget, setDeleteTarget] = useState<HouseholdDetail | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [uninviteTarget, setUninviteTarget] = useState<{
    household: HouseholdDetail
    event: WeddingEvent
    responseCount: number
  } | null>(null)
  const [uninviting, setUninviting] = useState(false)

  // Add household form state
  const [hName, setHName] = useState('')
  const [side, setSide] = useState<'bride' | 'groom' | 'mutual'>('bride')
  const [vipTier, setVipTier] = useState<'vip' | 'family' | 'standard'>('family')
  const [phone, setPhone] = useState('')
  const [guestsText, setGuestsText] = useState('')
  const [selectedEvents, setSelectedEvents] = useState<string[]>([])
  const [addError, setAddError] = useState<string | null>(null)

  async function load() {
    try {
      setPageError(null)
      const [hs, evs, status, msgs] = await Promise.all([
        apiFetch<HouseholdDetail[]>(`/weddings/${weddingId}/households`),
        apiFetch<WeddingEvent[]>(`/weddings/${weddingId}/events`),
        apiFetch<WhatsAppStatus>('/whatsapp/status').catch(() => null),
        apiFetch<WhatsAppMessageRecord[]>(`/weddings/${weddingId}/whatsapp/messages`).catch(() => []),
      ])
      setHouseholds(hs)
      setEvents(evs)
      setWaStatus(status)
      setWaMessages(msgs)
      setSelectedEvents((prev) => (prev.length === 0 ? evs.map((e) => e.id) : prev))
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Failed to load guests.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [weddingId])

  async function handleAddHousehold(e: FormEvent) {
    e.preventDefault()
    setAddError(null)
    const guests = guestsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const is_child = /\(kid\)|\(child\)/i.test(line)
        return {
          full_name: line.replace(/\((kid|child)\)/i, '').trim(),
          is_child,
        }
      })

    try {
      await apiFetch(`/weddings/${weddingId}/households`, {
        method: 'POST',
        body: JSON.stringify({
          name: hName,
          side,
          vip_tier: vipTier,
          phone: phone || null,
          guests,
          invited_event_ids: selectedEvents,
        }),
      })
      setHName('')
      setPhone('')
      setGuestsText('')
      setAddError(null)
      setShowAdd(false)
      await load()
    } catch (err) {
      setAddError(err instanceof Error ? err.message : 'Failed to save household.')
    }
  }

  function getEffectiveInvites(hh: HouseholdDetail): string[] {
    return pendingInvites[hh.id] ?? hh.invited_event_ids
  }

  function stageHouseholdInvites(hh: HouseholdDetail, next: string[]) {
    setPageError(null)
    setSaveBanner(null)
    setPendingInvites((prev) => {
      if (sameIdSet(hh.invited_event_ids, next)) {
        if (!(hh.id in prev)) return prev
        const copy = { ...prev }
        delete copy[hh.id]
        return copy
      }
      return { ...prev, [hh.id]: next }
    })
  }

  function handleToggleInvite(hh: HouseholdDetail, ev: WeddingEvent) {
    const effective = getEffectiveInvites(hh)
    const currentlyInvited = effective.includes(ev.id)
    if (currentlyInvited) {
      const responseCount = hh.rsvps.filter(
        (r) => r.event_id === ev.id && (r.status === 'attending' || r.status === 'declined'),
      ).length
      if (responseCount > 0) {
        setUninviteTarget({ household: hh, event: ev, responseCount })
        return
      }
      stageHouseholdInvites(
        hh,
        effective.filter((id) => id !== ev.id),
      )
    } else {
      stageHouseholdInvites(hh, [...effective, ev.id])
    }
  }

  async function confirmUninvite() {
    if (!uninviteTarget) return
    setUninviting(true)
    const { household, event } = uninviteTarget
    const effective = getEffectiveInvites(household)
    stageHouseholdInvites(
      household,
      effective.filter((id) => id !== event.id),
    )
    setUninviting(false)
    setUninviteTarget(null)
  }

  const dirtyHouseholdIds = Object.keys(pendingInvites)
  const dirtyCellCount = dirtyHouseholdIds.reduce((sum, hid) => {
    const hh = households.find((item) => item.id === hid)
    if (!hh) return sum
    return sum + diffCellCount(hh.invited_event_ids, pendingInvites[hid])
  }, 0)
  const hasUnsavedChanges = dirtyCellCount > 0

  const navBlocker = useBlocker({
    shouldBlockFn: () => hasUnsavedChanges,
    withResolver: true,
    enableBeforeUnload: hasUnsavedChanges,
  })

  async function handleSaveChanges() {
    if (!hasUnsavedChanges || savingChanges) return
    setSavingChanges(true)
    setPageError(null)
    setSaveBanner(null)
    try {
      const updates = dirtyHouseholdIds
        .filter((hid) => households.some((h) => h.id === hid))
        .map((household_id) => ({
          household_id,
          event_ids: pendingInvites[household_id],
        }))

      const res = await apiFetch<BatchSetInvitesResponse>(`/weddings/${weddingId}/invites`, {
        method: 'PUT',
        body: JSON.stringify({ updates }),
      })

      setHouseholds((prev) =>
        prev.map((hh) =>
          hh.id in res.invites ? { ...hh, invited_event_ids: res.invites[hh.id] } : hh,
        ),
      )
      setPendingInvites({})
      setSaveBanner({
        kind: 'ok',
        text: `Saved invite changes for ${res.updated_households} household${res.updated_households === 1 ? '' : 's'}.`,
      })
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Could not save invite changes.')
    } finally {
      setSavingChanges(false)
    }
  }

  function handleDiscardChanges() {
    setPendingInvites({})
    setSaveBanner(null)
  }

  function handleHouseholdSaved(updated: Household, updatedGuests: Guest[], updatedRsvps?: Rsvp[]) {
    setHouseholds((prev) =>
      prev.map((item) =>
        item.id === updated.id
          ? {
              ...item,
              ...updated,
              guests: updatedGuests,
              ...(updatedRsvps ? { rsvps: updatedRsvps } : {}),
            }
          : item,
      ),
    )
    setEditTarget(null)
  }

  function buildWhatsAppShareUrl(hh: HouseholdDetail) {
    const rsvpUrl = `${window.location.origin}/rsvp/${hh.rsvp_token}`
    const text = `Hi ${hh.name}! You're invited to our wedding. Please RSVP and share your travel/dietary details here: ${rsvpUrl}`
    const digits = (hh.phone ?? '').replace(/\D/g, '')
    return digits
      ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`
  }

  async function confirmDeleteHousehold() {
    if (!deleteTarget) return
    setDeleting(true)
    setPageError(null)
    try {
      await apiFetch(`/weddings/${weddingId}/households/${deleteTarget.id}`, { method: 'DELETE' })
      setPendingInvites((prev) => {
        if (!(deleteTarget.id in prev)) return prev
        const copy = { ...prev }
        delete copy[deleteTarget.id]
        return copy
      })
      setDeleteTarget(null)
      await load()
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Could not delete household.')
    } finally {
      setDeleting(false)
    }
  }

  async function copyRsvpLink(hh: HouseholdDetail) {
    const url = `${window.location.origin}/rsvp/${hh.rsvp_token}`
    try {
      await navigator.clipboard.writeText(url)
      setCopiedId(hh.id)
      setTimeout(() => setCopiedId(null), 1500)
    } catch {
      setWaBanner({
        kind: 'err',
        text: `Could not copy automatically. Share this link manually: ${url}`,
      })
    }
  }

  async function refreshWaMessages() {
    const msgs = await apiFetch<WhatsAppMessageRecord[]>(
      `/weddings/${weddingId}/whatsapp/messages`,
    ).catch(() => [])
    setWaMessages(msgs)
  }

  async function sendHouseholdInvite(hh: HouseholdDetail) {
    setSendingId(hh.id)
    setWaBanner(null)
    try {
      await apiFetch<WhatsAppMessageRecord>(
        `/weddings/${weddingId}/households/${hh.id}/whatsapp/send`,
        { method: 'POST' },
      )
      setWaBanner({ kind: 'ok', text: `Sent WhatsApp invite to ${hh.name}.` })
    } catch (err) {
      setWaBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : `Failed to send invite to ${hh.name}.`,
      })
    } finally {
      await refreshWaMessages()
      setSendingId(null)
    }
  }

  async function handleBroadcastInvites() {
    setBroadcasting(true)
    setWaBanner(null)
    try {
      const res = await apiFetch<WhatsAppBroadcastResult>(
        `/weddings/${weddingId}/whatsapp/broadcast`,
        { method: 'POST', body: JSON.stringify({}) },
      )
      setWaBanner({
        kind: res.failed > 0 ? 'err' : 'ok',
        text: `Broadcast complete — Sent: ${res.sent}, Failed: ${res.failed}, Skipped (no/invalid phone): ${res.skipped}.`,
      })
    } catch (err) {
      setWaBanner({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Failed to broadcast invites.',
      })
    } finally {
      await refreshWaMessages()
      setBroadcasting(false)
    }
  }

  const latestWaByHousehold = new Map<string, WhatsAppMessageRecord>()
  for (const msg of waMessages) {
    if (!latestWaByHousehold.has(msg.household_id)) {
      latestWaByHousehold.set(msg.household_id, msg)
    }
  }

  const hasSendableHousehold = households.some((hh) => Boolean(hh.phone && hh.phone.trim()))
  const missingPhoneCount = households.filter((hh) => !hh.phone || !hh.phone.trim()).length
  const waConfigured = Boolean(waStatus?.configured)

  const filtered = households.filter((hh) => {
    const matchesSide = sideFilter === 'all' || hh.side === sideFilter
    const matchesMissingPhone = !missingPhoneOnly || !hh.phone || !hh.phone.trim()
    const matchesDiet =
      dietFilter === 'all' ||
      (dietFilter === 'has_allergy'
        ? hh.guests.some((g) => parseAllergies(g.allergies).length > 0)
        : hh.guests.some((g) => (g.dietary_pref ?? 'unspecified') === dietFilter))
    const q = search.trim().toLowerCase()
    const matchesQuery =
      !q ||
      hh.name.toLowerCase().includes(q) ||
      Boolean(hh.phone && hh.phone.toLowerCase().includes(q)) ||
      hh.guests.some(
        (g) =>
          g.full_name.toLowerCase().includes(q) ||
          Boolean(g.allergies && g.allergies.toLowerCase().includes(q)),
      )
    return matchesSide && matchesMissingPhone && matchesDiet && matchesQuery
  })

  return (
    <div className="space-y-6">
      <PageHeader
        title="Guests & RSVPs"
        description="Manage households, event invites, and personal RSVP links."
        actions={
          <>
            {waConfigured && (
              <button
                type="button"
                onClick={handleBroadcastInvites}
                disabled={!hasSendableHousehold || broadcasting}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {broadcasting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                Send WhatsApp Invites
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setShowImport((v) => !v)
                setShowAdd(false)
                setAddError(null)
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-700 transition hover:bg-stone-50"
            >
              <Upload className="h-4 w-4" />
              Import Guests
            </button>
            <button
              type="button"
              onClick={() => {
                setShowAdd((v) => !v)
                setShowImport(false)
                setAddError(null)
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-maroon-800 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-maroon-900"
            >
              <Plus className="h-4 w-4" />
              Add Household
            </button>
          </>
        }
      />

      {pageError && <AlertBanner kind="error">{pageError}</AlertBanner>}

      {saveBanner && (
        <AlertBanner
          kind={saveBanner.kind === 'ok' ? 'success' : 'error'}
          onDismiss={() => setSaveBanner(null)}
          dismissLabel="Dismiss save message"
        >
          {saveBanner.text}
        </AlertBanner>
      )}

      {waBanner && (
        <AlertBanner
          kind={waBanner.kind === 'ok' ? 'success' : 'error'}
          onDismiss={() => setWaBanner(null)}
        >
          {waBanner.text}
        </AlertBanner>
      )}

      {showAdd && (
        <form
          onSubmit={handleAddHousehold}
          className="space-y-3 rounded-xl border border-stone-200 bg-white p-5"
        >
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="hh-name"
                className="mb-1 block text-xs font-medium text-stone-600"
              >
                Household Name
              </label>
              <input
                id="hh-name"
                required
                value={hName}
                onChange={(e) => setHName(e.target.value)}
                placeholder="Sharma Family"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:py-1.5 sm:text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="hh-side"
                className="mb-1 block text-xs font-medium text-stone-600"
              >
                Side
              </label>
              <select
                id="hh-side"
                value={side}
                onChange={(e) => setSide(e.target.value as typeof side)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:py-1.5 sm:text-sm"
              >
                <option value="bride">Bride</option>
                <option value="groom">Groom</option>
                <option value="mutual">Mutual</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="hh-tier"
                className="mb-1 block text-xs font-medium text-stone-600"
              >
                Priority
              </label>
              <select
                id="hh-tier"
                value={vipTier}
                onChange={(e) => setVipTier(e.target.value as typeof vipTier)}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:py-1.5 sm:text-sm"
              >
                <option value="vip">VIP</option>
                <option value="family">Family</option>
                <option value="standard">Standard</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="hh-phone"
                className="mb-1 block text-xs font-medium text-stone-600"
              >
                Phone <span className="font-normal text-stone-400">(optional, with country code)</span>
              </label>
              <input
                id="hh-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+919876543210"
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:py-1.5 sm:text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="hh-guests"
                className="mb-1 block text-xs font-medium text-stone-600"
              >
                Family Members (one per line; add &ldquo;(kid)&rdquo; for children)
              </label>
              <textarea
                id="hh-guests"
                rows={3}
                value={guestsText}
                onChange={(e) => setGuestsText(e.target.value)}
                placeholder={'Rajesh Sharma\nMeera Sharma\nAarav Sharma (kid)'}
                className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:py-1.5 sm:text-sm"
              />
            </div>
          </div>

          {events.length > 0 && (
            <div>
              <span className="mb-1.5 block text-xs font-medium text-stone-600">
                Invite to Events
              </span>
              <div className="flex flex-wrap gap-2">
                {events.map((ev) => {
                  const checked = selectedEvents.includes(ev.id)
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
                          setSelectedEvents((prev) =>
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

          {addError && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800"
            >
              {addError}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setAddError(null)
                setShowAdd(false)
              }}
              className="rounded-lg border border-stone-300 px-3 py-1.5 text-sm text-stone-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-maroon-800 px-4 py-1.5 text-sm font-semibold text-white"
            >
              Save Household
            </button>
          </div>
        </form>
      )}

      {showImport && (
        <GuestImportPanel
          weddingId={weddingId}
          events={events}
          onImported={load}
          onClose={() => setShowImport(false)}
        />
      )}

      {households.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex w-full flex-wrap gap-2 sm:w-auto">
            <input
              aria-label="Search household or guest"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search household or guest..."
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-base sm:w-64 sm:py-1.5 sm:text-sm"
            />
            <select
              aria-label="Filter by family side"
              value={sideFilter}
              onChange={(e) => setSideFilter(e.target.value)}
              className="min-w-[120px] flex-1 rounded-lg border border-stone-300 bg-white px-3 py-2 text-base sm:flex-none sm:py-1.5 sm:text-sm"
            >
              <option value="all">All sides</option>
              <option value="bride">Bride</option>
              <option value="groom">Groom</option>
              <option value="mutual">Mutual</option>
            </select>
            <select
              aria-label="Filter by dietary preference"
              value={dietFilter}
              onChange={(e) => setDietFilter(e.target.value)}
              className="min-w-[120px] flex-1 rounded-lg border border-stone-300 bg-white px-3 py-2 text-base sm:flex-none sm:py-1.5 sm:text-sm"
            >
              <option value="all">All diets</option>
              <option value="jain">Jain</option>
              <option value="vegetarian">Vegetarian</option>
              <option value="vegan">Vegan</option>
              <option value="eggetarian">Eggetarian</option>
              <option value="non_veg">Non-Veg</option>
              <option value="other">Other</option>
              <option value="has_allergy">Has allergies</option>
              <option value="unspecified">Unspecified</option>
            </select>
            {(missingPhoneCount > 0 || missingPhoneOnly) && (
              <button
                type="button"
                aria-pressed={missingPhoneOnly}
                onClick={() => setMissingPhoneOnly((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition sm:py-1.5 ${
                  missingPhoneOnly
                    ? 'border-amber-400 bg-amber-50 text-amber-800'
                    : 'border-stone-300 bg-white text-stone-700 hover:bg-stone-50'
                }`}
              >
                <Phone className="h-3.5 w-3.5" />
                Missing phone ({missingPhoneCount})
              </button>
            )}
          </div>

          {events.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 text-xs text-stone-600">
              <span className="font-medium text-stone-500">Click any event cell to toggle invite:</span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-stone-200 bg-white text-[10px] text-stone-400">
                  —
                </span>
                Not invited
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-saffron-400 bg-saffron-50 text-xs font-medium text-saffron-700">
                  ✓
                </span>
                Invited
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-emerald-300 bg-emerald-50 text-xs font-medium text-emerald-700">
                  2
                </span>
                Attending count
              </span>
            </div>
          )}
        </div>
      )}

      {loading ? (
        <LoadingSkeleton variant="table" count={5} label="Loading households..." />
      ) : households.length === 0 ? (
        <EmptyState
          icon={<Users className="h-5 w-5" />}
          title="No households yet"
          description="Add your first family or import from Excel, Google Sheets, or CSV to generate personal RSVP links."
          actions={
            <>
              <button
                type="button"
                onClick={() => {
                  setShowImport(true)
                  setShowAdd(false)
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 transition hover:bg-stone-50"
              >
                <Upload className="h-4 w-4" />
                Import from Excel / Sheets
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowAdd(true)
                  setShowImport(false)
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-maroon-800 px-4 py-2 text-sm font-semibold text-white transition hover:bg-maroon-900"
              >
                <Plus className="h-4 w-4" />
                Add Household
              </button>
            </>
          }
        />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-600">
          No households match your search or filter.
        </div>
      ) : (
        <>
          {/* Mobile card view */}
          <div className="space-y-3 md:hidden">
            {filtered.map((hh) => {
              const effectiveInvites = getEffectiveInvites(hh)
              const dietMap = new Map<DietaryPref, number>()
              let allergyGuests = 0
              for (const g of hh.guests) {
                const pref = g.dietary_pref ?? 'unspecified'
                if (pref !== 'unspecified') {
                  dietMap.set(pref, (dietMap.get(pref) ?? 0) + 1)
                }
                if (parseAllergies(g.allergies).length > 0) {
                  allergyGuests++
                }
              }
              const latest = latestWaByHousehold.get(hh.id)

              return (
                <div
                  key={hh.id}
                  className="rounded-xl border border-stone-200 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-stone-900">{hh.name}</span>
                        <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] capitalize text-stone-700">
                          {hh.side}
                        </span>
                        {hh.vip_tier === 'vip' && (
                          <span className="rounded-full bg-maroon-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-maroon-800 ring-1 ring-maroon-200">
                            VIP
                          </span>
                        )}
                        {hh.vip_tier === 'family' && (
                          <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-600">
                            Family
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-stone-500">
                        {hh.guests.map((g) => g.full_name).join(', ') || 'No members'} (
                        {hh.guests.length})
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => setEditTarget({ household: hh, focus: 'name' })}
                        aria-label={`Edit ${hh.name}`}
                        className="rounded-lg p-2 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(hh)}
                        aria-label={`Delete ${hh.name}`}
                        className="rounded-lg p-2 text-stone-400 transition hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  {(dietMap.size > 0 || allergyGuests > 0) && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {Array.from(dietMap.entries()).map(([pref, count]) => {
                        const meta = DIETARY_META[pref]
                        return (
                          <span
                            key={pref}
                            className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}
                          >
                            {count} {meta.shortLabel}
                          </span>
                        )
                      })}
                      {allergyGuests > 0 && (
                        <span className="inline-flex items-center gap-0.5 rounded border border-red-200 bg-red-50 px-1.5 py-0.5 text-[11px] font-medium text-red-700">
                          <AlertTriangle className="h-3 w-3" />
                          {allergyGuests} allerg{allergyGuests === 1 ? 'y' : 'ies'}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    {hh.phone && hh.phone.trim() ? (
                      <span className="inline-flex items-center gap-1 text-xs text-stone-500">
                        <Phone className="h-3 w-3 text-stone-400" />
                        {hh.phone}
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setEditTarget({ household: hh, focus: 'phone' })}
                        className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-1 text-xs font-medium text-amber-700 transition hover:bg-amber-100"
                      >
                        <Phone className="h-3 w-3" />
                        Add phone
                      </button>
                    )}
                    {latest &&
                      (latest.status === 'sent' ? (
                        <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700">
                          WA Sent
                        </span>
                      ) : (
                        <span
                          className="rounded-md bg-red-50 px-1.5 py-0.5 text-[11px] font-medium text-red-700"
                          title={latest.error_message || 'Send failed'}
                        >
                          WA Failed
                        </span>
                      ))}
                  </div>

                  {events.length > 0 && (
                    <div className="mt-3 border-t border-stone-100 pt-2.5">
                      <div className="mb-1.5 text-[11px] font-medium text-stone-500">
                        Event invites (tap to toggle)
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {events.map((ev) => {
                          const invited = effectiveInvites.includes(ev.id)
                          const savedInvited = hh.invited_event_ids.includes(ev.id)
                          const isDirtyCell = invited !== savedInvited
                          const attendingCount = hh.rsvps.filter(
                            (r) => r.event_id === ev.id && r.status === 'attending',
                          ).length
                          return (
                            <button
                              key={ev.id}
                              type="button"
                              onClick={() => handleToggleInvite(hh, ev)}
                              aria-label={
                                invited
                                  ? `${hh.name} invited to ${ev.name} (${attendingCount} attending)${isDirtyCell ? ' (unsaved)' : ''}. Tap to uninvite.`
                                  : `Invite ${hh.name} to ${ev.name}${isDirtyCell ? ' (unsaved)' : ''}`
                              }
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                                isDirtyCell ? 'ring-2 ring-amber-400/90 ring-offset-1 ' : ''
                              }${
                                invited
                                  ? attendingCount > 0
                                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                                    : 'border-saffron-400 bg-saffron-50 text-saffron-800'
                                  : 'border-stone-200 bg-stone-50 text-stone-500'
                              }`}
                            >
                              <span>{ev.name}</span>
                              <span className="font-semibold">
                                {invited ? (attendingCount > 0 ? attendingCount : '✓') : '—'}
                              </span>
                            </button>
                          )
                        })}
                      </div>
                    </div>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-stone-100 pt-2.5">
                    <button
                      type="button"
                      onClick={() => copyRsvpLink(hh)}
                      className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                        copiedId === hh.id
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                          : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
                      }`}
                    >
                      {copiedId === hh.id ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedId === hh.id ? 'Copied' : 'Copy Link'}
                    </button>
                    {waConfigured ? (
                      <button
                        type="button"
                        onClick={() => sendHouseholdInvite(hh)}
                        disabled={!hh.phone || sendingId === hh.id}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {sendingId === hh.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Send className="h-3.5 w-3.5" />
                        )}
                        Send
                      </button>
                    ) : (
                      <a
                        href={buildWhatsAppShareUrl(hh)}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Share ${hh.name}'s RSVP link on WhatsApp`}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        WhatsApp
                      </a>
                    )}
                    <a
                      href={`/rsvp/${hh.rsvp_token}?preview=1`}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Preview RSVP page for ${hh.name}`}
                      title="Preview what guests see (read-only)"
                      className="inline-flex items-center justify-center rounded-lg border border-stone-200 bg-white p-2 text-stone-500 transition hover:bg-stone-100 hover:text-maroon-800"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  </div>
                </div>
              )
            })}
          </div>

          {/* Desktop table view */}
          <div className="hidden overflow-x-auto rounded-xl border border-stone-200 bg-white shadow-[0_1px_2px_rgba(0,0,0,0.03)] md:block">
            <table className="min-w-full divide-y divide-stone-200 text-left text-sm">
              <thead className="bg-stone-50 text-xs font-semibold uppercase tracking-wide text-stone-500">
                <tr>
                  <th className="sticky left-0 z-10 max-w-[260px] border-r border-stone-200/70 bg-stone-50 px-4 py-3">
                    Household
                  </th>
                <th className="px-3 py-3">Side</th>
                {events.map((ev) => (
                  <th key={ev.id} className="px-2 py-3 text-center">
                    <span className="line-clamp-2 max-w-[96px]">{ev.name}</span>
                  </th>
                ))}
                <th className="px-4 py-3 text-right">Share RSVP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filtered.map((hh) => (
                <tr key={hh.id} className="group hover:bg-stone-50/70">
                  <td className="sticky left-0 z-10 max-w-[260px] border-r border-stone-100 bg-white px-4 py-3 transition-colors group-hover:bg-stone-50">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-stone-900">{hh.name}</span>
                      {hh.vip_tier === 'vip' && (
                        <span className="rounded-full bg-maroon-50 px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-maroon-800 ring-1 ring-maroon-200">
                          VIP
                        </span>
                      )}
                      {hh.vip_tier === 'family' && (
                        <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-600">
                          Family
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-stone-500">
                      {hh.guests.map((g) => g.full_name).join(', ') || 'No members'} (
                      {hh.guests.length})
                    </div>
                    {(() => {
                      const dietMap = new Map<DietaryPref, number>()
                      let allergyGuests = 0
                      for (const g of hh.guests) {
                        const pref = g.dietary_pref ?? 'unspecified'
                        if (pref !== 'unspecified') {
                          dietMap.set(pref, (dietMap.get(pref) ?? 0) + 1)
                        }
                        if (parseAllergies(g.allergies).length > 0) {
                          allergyGuests++
                        }
                      }
                      if (dietMap.size === 0 && allergyGuests === 0) return null
                      return (
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {Array.from(dietMap.entries()).map(([pref, count]) => {
                            const meta = DIETARY_META[pref]
                            return (
                              <span
                                key={pref}
                                className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[11px] font-medium ${meta.badgeClass}`}
                              >
                                {count} {meta.shortLabel}
                              </span>
                            )
                          })}
                          {allergyGuests > 0 && (
                            <span className="inline-flex items-center gap-0.5 rounded border border-red-200 bg-red-50 px-1.5 py-0.5 text-[11px] font-medium text-red-700">
                              <AlertTriangle className="h-3 w-3" />
                              {allergyGuests} allerg{allergyGuests === 1 ? 'y' : 'ies'}
                            </span>
                          )}
                        </div>
                      )
                    })()}
                    <div className="mt-1">
                      {hh.phone && hh.phone.trim() ? (
                        <span className="inline-flex items-center gap-1 text-xs text-stone-500">
                          <Phone className="h-3 w-3 text-stone-400" />
                          {hh.phone}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setEditTarget({ household: hh, focus: 'phone' })}
                          className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-700 transition hover:bg-amber-100"
                        >
                          <Phone className="h-3 w-3" />
                          Add phone
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs capitalize text-stone-700">
                      {hh.side}
                    </span>
                  </td>
                  {events.map((ev) => {
                    const effectiveInvites = getEffectiveInvites(hh)
                    const invited = effectiveInvites.includes(ev.id)
                    const savedInvited = hh.invited_event_ids.includes(ev.id)
                    const isDirtyCell = invited !== savedInvited
                    const attendingCount = hh.rsvps.filter(
                      (r) => r.event_id === ev.id && r.status === 'attending',
                    ).length
                    return (
                      <td key={ev.id} className="px-2 py-3 text-center">
                        <button
                          type="button"
                          onClick={() => handleToggleInvite(hh, ev)}
                          aria-label={
                            invited
                              ? `${hh.name} invited to ${ev.name} (${attendingCount} attending)${isDirtyCell ? ' (unsaved)' : ''}. Click to uninvite.`
                              : `Invite ${hh.name} to ${ev.name}${isDirtyCell ? ' (unsaved)' : ''}`
                          }
                          className={`inline-flex h-7 min-w-[28px] items-center justify-center rounded-md border px-1.5 text-xs font-medium transition ${
                            isDirtyCell ? 'ring-2 ring-amber-400/90 ring-offset-1 ' : ''
                          }${
                              invited
                                ? attendingCount > 0
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                                  : 'border-saffron-400 bg-saffron-50 text-saffron-700'
                                : 'border-stone-200 bg-white text-stone-300 hover:border-stone-400 hover:text-stone-500'
                          }`}
                          title={
                            isDirtyCell
                              ? `Unsaved change — click Save Changes to apply`
                              : invited
                                ? `Invited (${attendingCount} attending) — click to uninvite`
                                : 'Click to invite household'
                          }
                        >
                          {invited ? (attendingCount > 0 ? attendingCount : '✓') : '—'}
                        </button>
                      </td>
                    )
                  })}
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => copyRsvpLink(hh)}
                        className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-medium transition ${
                          copiedId === hh.id
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                            : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-100'
                        }`}
                        title="Copy personal RSVP link"
                      >
                        {copiedId === hh.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedId === hh.id ? 'Copied' : 'Copy Link'}
                      </button>
                      <a
                        href={`/rsvp/${hh.rsvp_token}?preview=1`}
                        target="_blank"
                        rel="noreferrer"
                        aria-label={`Preview RSVP page for ${hh.name}`}
                        title="Preview what guests see (read-only)"
                        className="inline-flex items-center gap-1 rounded-md border border-stone-200 bg-white p-1.5 text-stone-500 transition hover:bg-stone-100 hover:text-maroon-800"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                      {waConfigured ? (
                        <button
                          type="button"
                          onClick={() => sendHouseholdInvite(hh)}
                          disabled={!hh.phone || sendingId === hh.id}
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
                          title={!hh.phone ? 'Add a phone number to send' : 'Send WhatsApp invite'}
                        >
                          {sendingId === hh.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Send className="h-3.5 w-3.5" />
                          )}
                          Send
                        </button>
                      ) : (
                        <a
                          href={buildWhatsAppShareUrl(hh)}
                          target="_blank"
                          rel="noreferrer"
                          aria-label={`Share ${hh.name}'s RSVP link on WhatsApp`}
                          title="Open WhatsApp with a pre-filled invite message"
                          className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800 transition hover:bg-emerald-100"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          WhatsApp
                        </a>
                      )}
                      {(() => {
                        const latest = latestWaByHousehold.get(hh.id)
                        if (!latest) return null
                        return latest.status === 'sent' ? (
                          <span
                            className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[11px] font-medium text-emerald-700"
                            title={`Sent at ${new Date(latest.sent_at).toLocaleString()}`}
                          >
                            Sent
                          </span>
                        ) : (
                          <span
                            className="rounded-md bg-red-50 px-1.5 py-0.5 text-[11px] font-medium text-red-700"
                            title={latest.error_message || 'Send failed'}
                          >
                            Failed
                          </span>
                        )
                      })()}
                      <button
                        type="button"
                        onClick={() => setEditTarget({ household: hh, focus: 'name' })}
                        aria-label={`Edit ${hh.name}`}
                        className="rounded-md p-1.5 text-stone-400 transition hover:bg-stone-100 hover:text-stone-700"
                        title="Edit household"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(hh)}
                        aria-label={`Delete ${hh.name}`}
                        className="rounded-md p-1.5 text-stone-400 transition hover:bg-red-50 hover:text-red-600"
                        title="Delete household"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </>
      )}

      {hasUnsavedChanges && (
        <div
          role="status"
          className="sticky bottom-3 z-30 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50/95 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] text-sm text-amber-950 shadow-lg backdrop-blur sm:bottom-4 sm:pb-3"
        >
          <span>
            You have{' '}
            <strong className="tabular-nums">
              {dirtyCellCount} unsaved invite change{dirtyCellCount === 1 ? '' : 's'}
            </strong>{' '}
            across <span className="tabular-nums">{dirtyHouseholdIds.length}</span> household
            {dirtyHouseholdIds.length === 1 ? '' : 's'}.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={savingChanges}
              onClick={handleDiscardChanges}
              className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-900 transition hover:bg-amber-100 disabled:opacity-50"
            >
              Discard
            </button>
            <button
              type="button"
              disabled={savingChanges}
              onClick={() => void handleSaveChanges()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-800 disabled:opacity-60"
            >
              {savingChanges ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              {savingChanges ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      )}

      <EditHouseholdDialog
        open={Boolean(editTarget)}
        weddingId={weddingId}
        household={editTarget?.household ?? null}
        initialFocusField={editTarget?.focus ?? 'name'}
        onSaved={handleHouseholdSaved}
        onCancel={() => setEditTarget(null)}
      />

      <ConfirmDialog
        open={navBlocker.status === 'blocked'}
        title="Leave with unsaved invite changes?"
        description={`You have ${dirtyCellCount} unsaved invite change${dirtyCellCount === 1 ? '' : 's'}. If you leave this tab now, your changes will be discarded.`}
        confirmLabel="Discard & leave"
        destructive
        onConfirm={() => navBlocker.proceed?.()}
        onCancel={() => navBlocker.reset?.()}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.name ?? 'household'}?`}
        description={`This removes ${deleteTarget?.guests.length ?? 0} guest${deleteTarget?.guests.length === 1 ? '' : 's'}, their RSVPs, and any room assignments. This cannot be undone.`}
        confirmLabel="Delete household"
        destructive
        loading={deleting}
        onConfirm={confirmDeleteHousehold}
        onCancel={() => setDeleteTarget(null)}
      />

      <ConfirmDialog
        open={Boolean(uninviteTarget)}
        title={`Uninvite ${uninviteTarget?.household.name ?? 'household'} from ${uninviteTarget?.event.name ?? 'event'}?`}
        description={`This household already has ${uninviteTarget?.responseCount ?? 0} saved RSVP response${uninviteTarget?.responseCount === 1 ? '' : 's'} for this event. Removing their invite will hide the event from their RSVP link.`}
        confirmLabel="Uninvite"
        destructive
        loading={uninviting}
        onConfirm={confirmUninvite}
        onCancel={() => setUninviteTarget(null)}
      />
    </div>
  )
}
