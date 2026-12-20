import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useState, type FormEvent } from 'react'
import {
  AlertTriangle,
  Check,
  Copy,
  Loader2,
  Pencil,
  Phone,
  Plus,
  Send,
  Trash2,
  Upload,
  Users,
} from 'lucide-react'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { EditHouseholdDialog } from '../../components/EditHouseholdDialog'
import { GuestImportPanel } from '../../components/GuestImportPanel'
import { apiFetch } from '../../lib/api'
import { DIETARY_META, parseAllergies } from '../../lib/dietary'
import type {
  DietaryPref,
  Guest,
  Household,
  HouseholdDetail,
  WeddingEvent,
  WhatsAppBroadcastResult,
  WhatsAppMessageRecord,
  WhatsAppStatus,
} from '../../lib/types'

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

  async function updateHouseholdInvites(hh: HouseholdDetail, next: string[]) {
    setPageError(null)
    try {
      await apiFetch(`/weddings/${weddingId}/households/${hh.id}/invites`, {
        method: 'POST',
        body: JSON.stringify({ event_ids: next }),
      })
      setHouseholds((prev) =>
        prev.map((item) => (item.id === hh.id ? { ...item, invited_event_ids: next } : item)),
      )
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Could not update event invite.')
    }
  }

  function handleToggleInvite(hh: HouseholdDetail, ev: WeddingEvent) {
    const currentlyInvited = hh.invited_event_ids.includes(ev.id)
    if (currentlyInvited) {
      const responseCount = hh.rsvps.filter(
        (r) => r.event_id === ev.id && (r.status === 'attending' || r.status === 'declined'),
      ).length
      if (responseCount > 0) {
        setUninviteTarget({ household: hh, event: ev, responseCount })
        return
      }
      void updateHouseholdInvites(
        hh,
        hh.invited_event_ids.filter((id) => id !== ev.id),
      )
    } else {
      void updateHouseholdInvites(hh, [...hh.invited_event_ids, ev.id])
    }
  }

  async function confirmUninvite() {
    if (!uninviteTarget) return
    setUninviting(true)
    const { household, event } = uninviteTarget
    await updateHouseholdInvites(
      household,
      household.invited_event_ids.filter((id) => id !== event.id),
    )
    setUninviting(false)
    setUninviteTarget(null)
  }

  function handleHouseholdSaved(updated: Household, updatedGuests: Guest[]) {
    setHouseholds((prev) =>
      prev.map((item) =>
        item.id === updated.id ? { ...item, ...updated, guests: updatedGuests } : item,
      ),
    )
    setEditTarget(null)
  }

  async function confirmDeleteHousehold() {
    if (!deleteTarget) return
    setDeleting(true)
    setPageError(null)
    try {
      await apiFetch(`/weddings/${weddingId}/households/${deleteTarget.id}`, { method: 'DELETE' })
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
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-stone-900">Guests &amp; RSVPs</h2>
          <p className="text-sm text-stone-600">
            Group families into households, pick which events each family is invited to, and share
            their personal RSVP link.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {waConfigured && (
            <button
              type="button"
              onClick={handleBroadcastInvites}
              disabled={!hasSendableHousehold || broadcasting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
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
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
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
            className="inline-flex items-center gap-1.5 rounded-lg bg-maroon-800 px-3.5 py-2 text-sm font-semibold text-white hover:bg-maroon-900"
          >
            <Plus className="h-4 w-4" />
            Add Household
          </button>
        </div>
      </div>

      {pageError && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700"
        >
          {pageError}
        </div>
      )}

      {waBanner && (
        <div
          role={waBanner.kind === 'err' ? 'alert' : 'status'}
          className={`rounded-lg border px-4 py-2.5 text-xs ${
            waBanner.kind === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {waBanner.text}
        </div>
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
                className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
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
                className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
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
                className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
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
                className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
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
                className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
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
          <div className="flex flex-wrap gap-2">
            <input
              aria-label="Search household or guest"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search household or guest..."
              className="w-full rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm sm:w-64"
            />
            <select
              aria-label="Filter by family side"
              value={sideFilter}
              onChange={(e) => setSideFilter(e.target.value)}
              className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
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
              className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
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
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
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
              <span className="inline-flex items-center gap-1">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-stone-200 bg-white text-[10px] text-stone-400">
                  —
                </span>
                Not invited
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-saffron-500 bg-saffron-50 text-[10px] font-medium text-saffron-600">
                  ✓
                </span>
                Invited
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded border border-emerald-300 bg-emerald-50 text-[10px] font-medium text-emerald-700">
                  2
                </span>
                Attending count
              </span>
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div className="py-10 text-center text-sm text-stone-500">Loading households...</div>
      ) : households.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white p-10 text-center">
          <Users className="mx-auto h-9 w-9 text-saffron-500" />
          <h3 className="mt-2.5 text-base font-semibold text-stone-900">No households yet</h3>
          <p className="mt-1 text-sm text-stone-600">
            Add your first family or import from Excel, Google Sheets, or CSV to generate personal
            RSVP links.
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => {
                setShowImport(true)
                setShowAdd(false)
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-maroon-800 px-4 py-2 text-sm font-semibold text-white hover:bg-maroon-900"
            >
              <Plus className="h-4 w-4" />
              Add Household
            </button>
          </div>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-stone-300 bg-white p-8 text-center text-sm text-stone-600">
          No households match your search or filter.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-stone-200 bg-white">
          <table className="min-w-full divide-y divide-stone-200 text-left text-sm">
            <thead className="bg-stone-50 text-xs font-semibold uppercase tracking-wide text-stone-500">
              <tr>
                <th className="sticky left-0 z-10 bg-stone-50 px-4 py-3">Household</th>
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
                  <td className="sticky left-0 z-10 bg-white px-4 py-3 group-hover:bg-stone-50">
                    <div className="font-semibold text-stone-900">{hh.name}</div>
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
                        <div className="mt-1 flex flex-wrap gap-1">
                          {Array.from(dietMap.entries()).map(([pref, count]) => {
                            const meta = DIETARY_META[pref]
                            return (
                              <span
                                key={pref}
                                className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-medium ${meta.badgeClass}`}
                              >
                                {count} {meta.shortLabel}
                              </span>
                            )
                          })}
                          {allergyGuests > 0 && (
                            <span className="inline-flex items-center gap-0.5 rounded border border-red-200 bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-700">
                              <AlertTriangle className="h-2.5 w-2.5" />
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
                    const invited = hh.invited_event_ids.includes(ev.id)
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
                              ? `${hh.name} invited to ${ev.name} (${attendingCount} attending). Click to uninvite.`
                              : `Invite ${hh.name} to ${ev.name}`
                          }
                          className={`inline-flex h-7 min-w-[28px] items-center justify-center rounded-md border px-1.5 text-xs font-medium transition ${
                            invited
                              ? attendingCount > 0
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                                : 'border-saffron-500 bg-saffron-50 text-saffron-600'
                              : 'border-stone-200 bg-white text-stone-300 hover:border-stone-400'
                          }`}
                          title={
                            invited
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
                        className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium transition ${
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
                      {waConfigured && (
                        <button
                          type="button"
                          onClick={() => sendHouseholdInvite(hh)}
                          disabled={!hh.phone || sendingId === hh.id}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-xs font-medium text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                          title={!hh.phone ? 'Add a phone number to send' : 'Send WhatsApp invite'}
                        >
                          {sendingId === hh.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Send className="h-3.5 w-3.5" />
                          )}
                          Send
                        </button>
                      )}
                      {(() => {
                        const latest = latestWaByHousehold.get(hh.id)
                        if (!latest) return null
                        return latest.status === 'sent' ? (
                          <span
                            className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-medium text-emerald-700"
                            title={`Sent at ${new Date(latest.sent_at).toLocaleString()}`}
                          >
                            Sent
                          </span>
                        ) : (
                          <span
                            className="rounded-md bg-red-50 px-1.5 py-0.5 text-[10px] font-medium text-red-700"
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
                        className="rounded-md p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                        title="Edit household"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(hh)}
                        aria-label={`Delete ${hh.name}`}
                        className="rounded-md p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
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
