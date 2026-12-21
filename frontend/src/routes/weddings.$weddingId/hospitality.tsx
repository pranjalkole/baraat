import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  BedDouble,
  CheckCircle2,
  Clock,
  CloudDownload,
  Plane,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { AlertBanner, EmptyState, LoadingSkeleton, PageHeader } from '../../components/ui'
import { apiFetch, isNetworkError } from '../../lib/api'
import { formatDateTime } from '../../lib/dates'
import { getSnapshot, saveSnapshot } from '../../lib/offlineDb'
import {
  applyOutboxOverlay,
  formatRelativeCacheTime,
  queueMutation,
} from '../../lib/offlineSync'
import { useOnlineStatus } from '../../lib/useOnlineStatus'
import type { Household, HouseholdDetail, RoomDetail } from '../../lib/types'

export const Route = createFileRoute('/weddings/$weddingId/hospitality')({
  component: HospitalityPage,
})

function HospitalityPage() {
  const { weddingId } = Route.useParams()
  const { isOnline, items: outboxItems, lastSyncedAt } = useOnlineStatus()
  const [rooms, setRooms] = useState<RoomDetail[]>([])
  const [households, setHouseholds] = useState<HouseholdDetail[]>([])
  const [cachedAt, setCachedAt] = useState<string | null>(null)
  const [cachingOffline, setCachingOffline] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [onlyNeedsRoom, setOnlyNeedsRoom] = useState(false)
  const [saving, setSaving] = useState(false)
  const [hotelName, setHotelName] = useState('')
  const [roomNumber, setRoomNumber] = useState('')
  const [roomType, setRoomType] = useState('double')
  const [capacity, setCapacity] = useState(2)
  const [deleteTarget, setDeleteTarget] = useState<RoomDetail | null>(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(
    async (options?: { manualCache?: boolean }) => {
      try {
        setError(null)
        if (options?.manualCache) setCachingOffline(true)
        const [r, h] = await Promise.all([
          apiFetch<RoomDetail[]>(`/weddings/${weddingId}/rooms`),
          apiFetch<HouseholdDetail[]>(`/weddings/${weddingId}/households`),
        ])
        setRooms(r)
        setHouseholds(h)
        const [roomSnap] = await Promise.all([
          saveSnapshot(weddingId, 'rooms', r),
          saveSnapshot(weddingId, 'households', h),
        ])
        setCachedAt(roomSnap.updatedAt)
      } catch (err) {
        if (isNetworkError(err)) {
          const [cachedRooms, cachedHouseholds] = await Promise.all([
            getSnapshot<RoomDetail[]>(weddingId, 'rooms').catch(() => null),
            getSnapshot<HouseholdDetail[]>(weddingId, 'households').catch(() => null),
          ])
          if (cachedRooms && cachedHouseholds) {
            setRooms(cachedRooms.data)
            setHouseholds(cachedHouseholds.data)
            setCachedAt(cachedRooms.updatedAt)
            return
          }
          setError('You are offline and no saved hospitality snapshot was found for this wedding.')
        } else {
          setError(err instanceof Error ? err.message : 'Failed to load hospitality data.')
        }
      } finally {
        setLoading(false)
        if (options?.manualCache) setCachingOffline(false)
      }
    },
    [weddingId],
  )

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    if (lastSyncedAt && isOnline) {
      void load()
    }
  }, [lastSyncedAt, isOnline, load])

  const weddingOutboxItems = useMemo(
    () => outboxItems.filter((item) => item.weddingId === weddingId),
    [outboxItems, weddingId],
  )

  const {
    rooms: displayRooms,
    households: displayHouseholds,
    pendingRoomIds,
    pendingHouseholdIds,
  } = useMemo(
    () => applyOutboxOverlay(rooms, households, weddingOutboxItems),
    [rooms, households, weddingOutboxItems],
  )

  async function handleAddRoom(e: FormEvent) {
    e.preventDefault()
    setSaving(true)
    setError(null)
    try {
      await apiFetch(`/weddings/${weddingId}/rooms`, {
        method: 'POST',
        body: JSON.stringify({
          hotel_name: hotelName,
          room_number: roomNumber,
          room_type: roomType,
          capacity: Number(capacity),
        }),
      })
      setHotelName('')
      setRoomNumber('')
      setCapacity(2)
      setShowAdd(false)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add room.')
    } finally {
      setSaving(false)
    }
  }

  async function toggleAssignment(room: RoomDetail, householdId: string) {
    setError(null)
    const hh = displayHouseholds.find((h) => h.id === householdId)
    const exists = room.assigned_household_ids.includes(householdId)
    const next = exists
      ? room.assigned_household_ids.filter((id) => id !== householdId)
      : [...room.assigned_household_ids, householdId]

    const label = exists
      ? `Unassign ${hh?.name ?? 'household'} from #${room.room_number}`
      : `Assign ${hh?.name ?? 'household'} to #${room.room_number}`

    if (!isOnline) {
      await queueMutation(weddingId, label, {
        kind: 'room_assignment_delta',
        roomId: room.id,
        ...(exists ? { removeHouseholdId: householdId } : { addHouseholdId: householdId }),
      })
      return
    }

    try {
      await apiFetch(`/weddings/${weddingId}/rooms/${room.id}/assignments`, {
        method: 'PUT',
        body: JSON.stringify({ household_ids: next }),
      })
      await load()
    } catch (err) {
      if (isNetworkError(err)) {
        await queueMutation(weddingId, label, {
          kind: 'room_assignment_delta',
          roomId: room.id,
          ...(exists ? { removeHouseholdId: householdId } : { addHouseholdId: householdId }),
        })
      } else {
        setError(err instanceof Error ? err.message : 'Could not update room assignment.')
      }
    }
  }

  async function toggleCheckIn(hh: HouseholdDetail) {
    setError(null)
    const nextCheckedIn = !hh.checked_in_at
    const label = nextCheckedIn ? `Check in ${hh.name}` : `Undo check-in for ${hh.name}`

    if (!isOnline) {
      await queueMutation(weddingId, label, {
        kind: 'household_check_in',
        householdId: hh.id,
        checkedIn: nextCheckedIn,
        checkInNotes: hh.check_in_notes,
      })
      return
    }

    try {
      const updated = await apiFetch<Household>(
        `/weddings/${weddingId}/households/${hh.id}/check-in`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            checked_in: nextCheckedIn,
            check_in_notes: hh.check_in_notes,
          }),
        },
      )
      setHouseholds((prev) => {
        const nextList = prev.map((item) =>
          item.id === hh.id
            ? {
                ...item,
                checked_in_at: updated.checked_in_at,
                check_in_notes: updated.check_in_notes,
              }
            : item,
        )
        void saveSnapshot(weddingId, 'households', nextList)
        return nextList
      })
    } catch (err) {
      if (isNetworkError(err)) {
        await queueMutation(weddingId, label, {
          kind: 'household_check_in',
          householdId: hh.id,
          checkedIn: nextCheckedIn,
          checkInNotes: hh.check_in_notes,
        })
      } else {
        setError(err instanceof Error ? err.message : 'Could not update check-in status.')
      }
    }
  }

  async function confirmDeleteRoom() {
    if (!deleteTarget) return
    setDeleting(true)
    setError(null)
    try {
      await apiFetch(`/weddings/${weddingId}/rooms/${deleteTarget.id}`, { method: 'DELETE' })
      setDeleteTarget(null)
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete room.')
    } finally {
      setDeleting(false)
    }
  }

  const assignedRoomsByHousehold = useMemo(() => {
    const map = new Map<string, RoomDetail[]>()
    for (const room of displayRooms) {
      for (const hhId of room.assigned_household_ids) {
        const list = map.get(hhId) ?? []
        list.push(room)
        map.set(hhId, list)
      }
    }
    return map
  }, [displayRooms])

  const normalizedQuery = searchQuery.trim().toLowerCase()

  const arrivals = useMemo(() => {
    return displayHouseholds
      .filter((h) => h.arrival_at || h.needs_accommodation === 1 || h.checked_in_at)
      .filter((h) => {
        if (!normalizedQuery) return true
        const assignedRooms = assignedRoomsByHousehold.get(h.id) ?? []
        return (
          h.name.toLowerCase().includes(normalizedQuery) ||
          (h.phone ?? '').toLowerCase().includes(normalizedQuery) ||
          h.guests.some((g) => g.full_name.toLowerCase().includes(normalizedQuery)) ||
          assignedRooms.some((r) => r.room_number.toLowerCase().includes(normalizedQuery))
        )
      })
      .sort((a, b) => (a.arrival_at || '9999').localeCompare(b.arrival_at || '9999'))
  }, [displayHouseholds, normalizedQuery, assignedRoomsByHousehold])

  const filteredRooms = useMemo(() => {
    if (!normalizedQuery) return displayRooms
    return displayRooms.filter((room) => {
      const assignedMatches = room.assigned_household_ids.some((id) => {
        const hh = displayHouseholds.find((h) => h.id === id)
        if (!hh) return false
        return (
          hh.name.toLowerCase().includes(normalizedQuery) ||
          hh.guests.some((g) => g.full_name.toLowerCase().includes(normalizedQuery))
        )
      })
      return (
        room.room_number.toLowerCase().includes(normalizedQuery) ||
        room.hotel_name.toLowerCase().includes(normalizedQuery) ||
        assignedMatches
      )
    })
  }, [displayRooms, displayHouseholds, normalizedQuery])

  const checkedInCount = displayHouseholds.filter((h) => Boolean(h.checked_in_at)).length
  const needsRoomCount = displayHouseholds.filter((h) => h.needs_accommodation === 1).length
  const unassignedNeedsRoomCount = displayHouseholds.filter(
    (h) => h.needs_accommodation === 1 && (assignedRoomsByHousehold.get(h.id) ?? []).length === 0,
  ).length
  const totalCapacity = displayRooms.reduce((sum, r) => sum + r.capacity, 0)
  const totalAssignedGuests = displayRooms.reduce((sum, r) => sum + r.assigned_guest_count, 0)
  const cacheTimeLabel = formatRelativeCacheTime(cachedAt)

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Hospitality & Room Blocks"
          description="Track guest arrivals, travel modes, and hotel room assignments in one place."
        />
        <LoadingSkeleton variant="dashboard" count={4} label="Loading hospitality..." />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Hospitality & Room Blocks"
        description="Track guest arrivals, check-ins, travel modes, and hotel room assignments — works offline at low-connectivity venues."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void load({ manualCache: true })}
              disabled={!isOnline || cachingOffline}
              title={
                isOnline
                  ? 'Refresh and save the latest hospitality data for offline use'
                  : 'Reconnect to refresh the offline snapshot'
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-2 text-xs font-medium text-stone-700 transition hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <CloudDownload className="h-3.5 w-3.5 text-emerald-700" />
              {cachingOffline
                ? 'Saving…'
                : cacheTimeLabel
                  ? `Cached ${cacheTimeLabel}`
                  : 'Save for Offline'}
            </button>
            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              disabled={!isOnline}
              title={isOnline ? 'Add a hotel room' : 'Reconnect to add or delete rooms'}
              className="inline-flex items-center gap-1.5 rounded-lg bg-maroon-800 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-maroon-900 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Plus className="h-4 w-4" />
              Add Room
            </button>
          </div>
        }
      />

      {/* Compact Hospitality Summary Bar */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="text-xs font-medium text-stone-500">Checked In</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-emerald-800">
            {checkedInCount}
            <span className="text-sm font-normal text-stone-500"> / {arrivals.length}</span>
          </div>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="text-xs font-medium text-stone-500">Hotel Rooms</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-stone-900">
            {displayRooms.length}
          </div>
        </div>
        <div className="rounded-xl border border-stone-200 bg-white px-4 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)]">
          <div className="text-xs font-medium text-stone-500">Beds Assigned</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-stone-900">
            {totalAssignedGuests}
            <span className="text-sm font-normal text-stone-500"> / {totalCapacity}</span>
          </div>
        </div>
        <div
          className={`rounded-xl border px-4 py-3 shadow-[0_1px_2px_rgba(0,0,0,0.03)] ${
            unassignedNeedsRoomCount > 0
              ? 'border-saffron-200 bg-saffron-50/70'
              : 'border-emerald-200 bg-emerald-50/50'
          }`}
        >
          <div className="text-xs font-medium text-stone-600">Still Unassigned</div>
          <div
            className={`mt-1 text-xl font-bold tabular-nums ${
              unassignedNeedsRoomCount > 0 ? 'text-maroon-900' : 'text-emerald-800'
            }`}
          >
            {unassignedNeedsRoomCount}
          </div>
        </div>
      </div>

      {/* Desk Quick Search */}
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search family, guest name, phone, or room #…"
          aria-label="Search arrivals and rooms"
          className="w-full rounded-xl border border-stone-200 bg-white py-2.5 pl-9 pr-9 text-base text-stone-900 shadow-[0_1px_2px_rgba(0,0,0,0.03)] placeholder:text-stone-400 sm:text-sm"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => setSearchQuery('')}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {error && <AlertBanner kind="error">{error}</AlertBanner>}

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Arrivals & Travel */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <Plane className="h-5 w-5 text-saffron-600" />
            <h2 className="text-lg font-bold text-stone-900">Arrivals &amp; Travel</h2>
          </div>
          {arrivals.length === 0 ? (
            <div className="rounded-xl border border-dashed border-stone-300 bg-white p-6 text-sm text-stone-600">
              No arrival details yet. When guests share their flight, train, or stay needs via their
              RSVP link, they will appear here automatically.
            </div>
          ) : (
            <div className="space-y-2.5">
              {arrivals.map((hh) => {
                const assignedRooms = assignedRoomsByHousehold.get(hh.id) ?? []
                const arrivalLabel = formatDateTime(hh.arrival_at)
                const departureLabel = formatDateTime(hh.departure_at)
                const isCheckedIn = Boolean(hh.checked_in_at)
                const isPendingSync = pendingHouseholdIds.has(hh.id)
                return (
                  <div
                    key={hh.id}
                    className={`rounded-xl border p-4 transition ${
                      isCheckedIn
                        ? 'border-emerald-200 bg-emerald-50/30'
                        : 'border-stone-200 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-stone-900">{hh.name}</h3>
                          {isPendingSync && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-saffron-100 px-2 py-0.5 text-[10px] font-medium text-saffron-900">
                              <Clock className="h-2.5 w-2.5" />
                              Pending sync
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-stone-500">
                          {hh.guests.length} guest{hh.guests.length === 1 ? '' : 's'} • Side:{' '}
                          <span className="capitalize">{hh.side}</span>
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => void toggleCheckIn(hh)}
                          className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                            isCheckedIn
                              ? 'border border-emerald-300 bg-emerald-100 text-emerald-900 hover:bg-emerald-200/70'
                              : 'border border-stone-300 bg-white text-stone-800 hover:border-maroon-800 hover:bg-maroon-50 hover:text-maroon-900'
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          {isCheckedIn ? 'Checked In' : 'Check In'}
                        </button>
                        {assignedRooms.length > 0 ? (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                            {assignedRooms.map((r) => `#${r.room_number}`).join(', ')}
                          </span>
                        ) : hh.needs_accommodation === 1 ? (
                          <span className="rounded-full bg-saffron-50 px-2 py-0.5 text-[11px] font-medium text-saffron-700 ring-1 ring-saffron-200/70">
                            Unassigned
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-stone-600">
                      {arrivalLabel && <span>Arrives: {arrivalLabel}</span>}
                      {hh.arrival_mode && <span className="capitalize">({hh.arrival_mode})</span>}
                      {hh.arrival_notes && <span>Ref: {hh.arrival_notes}</span>}
                      {departureLabel && <span>Departs: {departureLabel}</span>}
                      {hh.checked_in_at && (
                        <span className="text-emerald-800">
                          Checked in: {formatDateTime(hh.checked_in_at) ?? 'Just now'}
                        </span>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        {/* Hotel Rooms */}
        <section className="space-y-3">
          <div className="flex items-center gap-2">
            <BedDouble className="h-5 w-5 text-maroon-800" />
            <h2 className="text-lg font-bold text-stone-900">Room Blocks</h2>
          </div>

          {displayRooms.length > 0 && needsRoomCount > 0 && (
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-stone-600">
              <input
                type="checkbox"
                checked={onlyNeedsRoom}
                onChange={(e) => setOnlyNeedsRoom(e.target.checked)}
                className="rounded border-stone-300 text-maroon-800"
              />
              Show only households needing rooms ({needsRoomCount}) in pickers
            </label>
          )}

          {showAdd && (
            <form
              onSubmit={handleAddRoom}
              className="space-y-3 rounded-xl border border-stone-200 bg-white p-4"
            >
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label htmlFor="room-hotel" className="mb-1 block text-xs font-medium text-stone-600">
                    Hotel Name
                  </label>
                  <input
                    id="room-hotel"
                    required
                    value={hotelName}
                    onChange={(e) => setHotelName(e.target.value)}
                    placeholder="The Grand Palace"
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:py-1.5 sm:text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="room-number" className="mb-1 block text-xs font-medium text-stone-600">
                    Room #
                  </label>
                  <input
                    id="room-number"
                    required
                    value={roomNumber}
                    onChange={(e) => setRoomNumber(e.target.value)}
                    placeholder="e.g. 401"
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:py-1.5 sm:text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="room-type" className="mb-1 block text-xs font-medium text-stone-600">
                    Room Type
                  </label>
                  <select
                    id="room-type"
                    value={roomType}
                    onChange={(e) => setRoomType(e.target.value)}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:py-1.5 sm:text-sm"
                  >
                    <option value="single">Single</option>
                    <option value="double">Double</option>
                    <option value="suite">Suite</option>
                    <option value="family">Family Room</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="room-cap" className="mb-1 block text-xs font-medium text-stone-600">
                    Guest Capacity
                  </label>
                  <input
                    id="room-cap"
                    type="number"
                    min={1}
                    value={capacity}
                    onChange={(e) => setCapacity(Number(e.target.value))}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-base sm:py-1.5 sm:text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="rounded-lg border border-stone-300 px-3 py-1 text-xs text-stone-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-maroon-800 px-3 py-1 text-xs font-semibold text-white disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Room'}
                </button>
              </div>
            </form>
          )}

          {filteredRooms.length === 0 ? (
            <EmptyState
              icon={<BedDouble className="h-5 w-5" />}
              title={
                displayRooms.length === 0 ? 'No hotel rooms added yet' : 'No matching rooms found'
              }
              description={
                displayRooms.length === 0
                  ? 'Add your room block to start assigning out-of-town families.'
                  : 'Try clearing your search to view all hotel rooms.'
              }
              actions={
                displayRooms.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => setShowAdd(true)}
                    disabled={!isOnline}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-maroon-800 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-maroon-900 disabled:opacity-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Room
                  </button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-3">
              {filteredRooms.map((room) => {
                const over = room.assigned_guest_count > room.capacity
                const full = room.assigned_guest_count === room.capacity
                const pct =
                  room.capacity > 0
                    ? Math.min(100, Math.round((room.assigned_guest_count / room.capacity) * 100))
                    : 0
                const isPendingRoom = pendingRoomIds.has(room.id)

                const assignedHouseholds = room.assigned_household_ids
                  .map((id) => displayHouseholds.find((h) => h.id === id))
                  .filter((h): h is HouseholdDetail => Boolean(h))

                const availableHouseholds = [...displayHouseholds]
                  .filter(
                    (hh) =>
                      !room.assigned_household_ids.includes(hh.id) &&
                      (!onlyNeedsRoom || hh.needs_accommodation === 1),
                  )
                  .sort((a, b) => {
                    const aNeeds = a.needs_accommodation === 1 ? 0 : 1
                    const bNeeds = b.needs_accommodation === 1 ? 0 : 1
                    if (aNeeds !== bNeeds) return aNeeds - bNeeds
                    return a.name.localeCompare(b.name)
                  })

                return (
                  <div key={room.id} className="rounded-xl border border-stone-200 bg-white p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-semibold text-stone-900">
                            {room.hotel_name} — #{room.room_number}
                          </h3>
                          {isPendingRoom && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-saffron-100 px-2 py-0.5 text-[10px] font-medium text-saffron-900">
                              <Clock className="h-2.5 w-2.5" />
                              Pending sync
                            </span>
                          )}
                        </div>
                        <p className="text-xs capitalize text-stone-500">
                          {room.room_type} •{' '}
                          <span
                            className={
                              over
                                ? 'font-semibold text-rose-600'
                                : full
                                  ? 'font-medium text-amber-700'
                                  : ''
                            }
                          >
                            {room.assigned_guest_count}/{room.capacity} guests assigned
                            {over ? ' (over capacity)' : ''}
                          </span>
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(room)}
                        disabled={!isOnline}
                        aria-label={`Delete ${room.hotel_name} room ${room.room_number}`}
                        className="rounded-lg p-2 text-stone-400 hover:bg-red-50 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-40 sm:p-1"
                        title={isOnline ? 'Delete room' : 'Reconnect to delete rooms'}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-stone-100">
                      <div
                        className={`h-full rounded-full transition-all ${
                          over ? 'bg-rose-500' : full ? 'bg-amber-500' : 'bg-emerald-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>

                    {assignedHouseholds.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {assignedHouseholds.map((hh) => (
                          <span
                            key={hh.id}
                            className="inline-flex items-center gap-1 rounded-md bg-maroon-800 px-2 py-0.5 text-xs font-medium text-white"
                          >
                            <span>
                              {hh.name} ({hh.guests.length})
                            </span>
                            <button
                              type="button"
                              onClick={() => toggleAssignment(room, hh.id)}
                              aria-label={`Remove ${hh.name} from room ${room.room_number}`}
                              title="Unassign household"
                              className="-m-0.5 rounded p-1.5 text-white/80 hover:bg-white/15 hover:text-white sm:m-0 sm:p-0.5"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    {displayHouseholds.length > 0 && (
                      <div className="mt-3">
                        <select
                          aria-label={`Assign a household to ${room.hotel_name} room ${room.room_number}`}
                          value=""
                          onChange={(e) => {
                            if (e.target.value) {
                              void toggleAssignment(room, e.target.value)
                            }
                          }}
                          disabled={availableHouseholds.length === 0}
                          className="w-full rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-2 text-base text-stone-700 disabled:text-stone-400 sm:py-1.5 sm:text-xs"
                        >
                          <option value="">
                            {availableHouseholds.length === 0
                              ? onlyNeedsRoom
                                ? 'No unassigned families requesting rooms'
                                : 'All households already assigned here'
                              : '+ Assign household to this room…'}
                          </option>
                          {availableHouseholds.map((hh) => {
                            const otherRooms = (assignedRoomsByHousehold.get(hh.id) ?? []).filter(
                              (r) => r.id !== room.id,
                            )
                            const needsTag =
                              hh.needs_accommodation === 1 && otherRooms.length === 0
                                ? ' [Needs room]'
                                : ''
                            const inTag =
                              otherRooms.length > 0
                                ? ` · In #${otherRooms.map((r) => r.room_number).join(', #')}`
                                : ''
                            return (
                              <option key={hh.id} value={hh.id}>
                                {hh.name} ({hh.guests.length} guest{hh.guests.length === 1 ? '' : 's'})
                                {needsTag}
                                {inTag}
                              </option>
                            )
                          })}
                        </select>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.hotel_name ?? ''} #${deleteTarget?.room_number ?? ''}?`}
        description="Any households assigned to this room will be unassigned. You can reassign them to another room anytime."
        confirmLabel="Delete room"
        destructive
        loading={deleting}
        onConfirm={confirmDeleteRoom}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  )
}
