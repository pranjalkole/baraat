import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { BedDouble, Plane, Plus, Trash2 } from 'lucide-react'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { apiFetch } from '../../lib/api'
import { formatDateTime } from '../../lib/dates'
import type { HouseholdDetail, RoomDetail } from '../../lib/types'

export const Route = createFileRoute('/weddings/$weddingId/hospitality')({
  component: HospitalityPage,
})

function HospitalityPage() {
  const { weddingId } = Route.useParams()
  const [rooms, setRooms] = useState<RoomDetail[]>([])
  const [households, setHouseholds] = useState<HouseholdDetail[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  const [onlyNeedsRoom, setOnlyNeedsRoom] = useState(false)
  const [saving, setSaving] = useState(false)
  const [hotelName, setHotelName] = useState('')
  const [roomNumber, setRoomNumber] = useState('')
  const [roomType, setRoomType] = useState('double')
  const [capacity, setCapacity] = useState(2)
  const [deleteTarget, setDeleteTarget] = useState<RoomDetail | null>(null)
  const [deleting, setDeleting] = useState(false)

  async function load() {
    try {
      setError(null)
      const [r, h] = await Promise.all([
        apiFetch<RoomDetail[]>(`/weddings/${weddingId}/rooms`),
        apiFetch<HouseholdDetail[]>(`/weddings/${weddingId}/households`),
      ])
      setRooms(r)
      setHouseholds(h)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load hospitality data.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [weddingId])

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
    const exists = room.assigned_household_ids.includes(householdId)
    const next = exists
      ? room.assigned_household_ids.filter((id) => id !== householdId)
      : [...room.assigned_household_ids, householdId]

    try {
      await apiFetch(`/weddings/${weddingId}/rooms/${room.id}/assignments`, {
        method: 'PUT',
        body: JSON.stringify({ household_ids: next }),
      })
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update room assignment.')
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
    for (const room of rooms) {
      for (const hhId of room.assigned_household_ids) {
        const list = map.get(hhId) ?? []
        list.push(room)
        map.set(hhId, list)
      }
    }
    return map
  }, [rooms])

  const arrivals = households
    .filter((h) => h.arrival_at || h.needs_accommodation === 1)
    .sort((a, b) => (a.arrival_at || '9999').localeCompare(b.arrival_at || '9999'))

  const needsRoomCount = households.filter((h) => h.needs_accommodation === 1).length

  if (loading) {
    return <div className="py-10 text-center text-sm text-stone-500">Loading hospitality...</div>
  }

  return (
    <div className="space-y-5">
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700"
        >
          {error}
        </div>
      )}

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
                return (
                  <div key={hh.id} className="rounded-xl border border-stone-200 bg-white p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-semibold text-stone-900">{hh.name}</h3>
                        <p className="text-xs text-stone-500">
                          {hh.guests.length} guest{hh.guests.length === 1 ? '' : 's'} • Side:{' '}
                          <span className="capitalize">{hh.side}</span>
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        {assignedRooms.length > 0 ? (
                          <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                            {assignedRooms.map((r) => `#${r.room_number}`).join(', ')}
                          </span>
                        ) : hh.needs_accommodation === 1 ? (
                          <span className="rounded-full bg-saffron-50 px-2 py-0.5 text-[11px] font-medium text-saffron-600">
                            Needs room
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-stone-600">
                      {arrivalLabel && <span>Arrives: {arrivalLabel}</span>}
                      {hh.arrival_mode && <span className="capitalize">({hh.arrival_mode})</span>}
                      {hh.arrival_notes && <span>Ref: {hh.arrival_notes}</span>}
                      {departureLabel && <span>Departs: {departureLabel}</span>}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </section>

        {/* Hotel Rooms */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <BedDouble className="h-5 w-5 text-maroon-800" />
              <h2 className="text-lg font-bold text-stone-900">Room Blocks</h2>
            </div>
            <button
              type="button"
              onClick={() => setShowAdd((v) => !v)}
              className="inline-flex items-center gap-1 rounded-lg bg-maroon-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-maroon-900"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Room
            </button>
          </div>

          {rooms.length > 0 && needsRoomCount > 0 && (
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
                    className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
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
                    className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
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
                    className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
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
                    className="w-full rounded-lg border border-stone-300 px-3 py-1.5 text-sm"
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

          {rooms.length === 0 ? (
            <div className="rounded-xl border border-dashed border-stone-300 bg-white p-8 text-center">
              <BedDouble className="mx-auto h-8 w-8 text-maroon-800/70" />
              <p className="mt-2 text-sm font-medium text-stone-900">No hotel rooms added yet</p>
              <p className="mt-1 text-xs text-stone-600">
                Add your room block to start assigning out-of-town families.
              </p>
              <button
                type="button"
                onClick={() => setShowAdd(true)}
                className="mt-4 inline-flex items-center gap-1 rounded-lg bg-maroon-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-maroon-900"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Room
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {rooms.map((room) => {
                const over = room.assigned_guest_count > room.capacity
                const full = room.assigned_guest_count === room.capacity
                const pct =
                  room.capacity > 0
                    ? Math.min(100, Math.round((room.assigned_guest_count / room.capacity) * 100))
                    : 0

                const pickerHouseholds = [...households]
                  .filter(
                    (hh) =>
                      !onlyNeedsRoom ||
                      hh.needs_accommodation === 1 ||
                      room.assigned_household_ids.includes(hh.id),
                  )
                  .sort((a, b) => {
                    const aHere = room.assigned_household_ids.includes(a.id) ? 0 : 1
                    const bHere = room.assigned_household_ids.includes(b.id) ? 0 : 1
                    if (aHere !== bHere) return aHere - bHere
                    const aNeeds = a.needs_accommodation === 1 ? 0 : 1
                    const bNeeds = b.needs_accommodation === 1 ? 0 : 1
                    if (aNeeds !== bNeeds) return aNeeds - bNeeds
                    return a.name.localeCompare(b.name)
                  })

                return (
                  <div key={room.id} className="rounded-xl border border-stone-200 bg-white p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-semibold text-stone-900">
                          {room.hotel_name} — #{room.room_number}
                        </h3>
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
                        aria-label={`Delete ${room.hotel_name} room ${room.room_number}`}
                        className="rounded-lg p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                        title="Delete room"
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

                    {pickerHouseholds.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {pickerHouseholds.map((hh) => {
                          const assigned = room.assigned_household_ids.includes(hh.id)
                          const otherRooms = (assignedRoomsByHousehold.get(hh.id) ?? []).filter(
                            (r) => r.id !== room.id,
                          )
                          return (
                            <button
                              key={hh.id}
                              type="button"
                              onClick={() => toggleAssignment(room, hh.id)}
                              title={
                                otherRooms.length > 0
                                  ? `Also assigned to ${otherRooms.map((r) => `#${r.room_number}`).join(', ')}`
                                  : hh.needs_accommodation === 1
                                    ? 'Requested hotel accommodation'
                                    : undefined
                              }
                              className={`rounded-md border px-2 py-0.5 text-xs transition ${
                                assigned
                                  ? 'border-maroon-800 bg-maroon-800 text-white'
                                  : hh.needs_accommodation === 1 && otherRooms.length === 0
                                    ? 'border-saffron-500 bg-saffron-50 text-maroon-900 hover:bg-saffron-100'
                                    : 'border-stone-200 bg-stone-50 text-stone-700 hover:border-stone-400'
                              }`}
                            >
                              {hh.name} ({hh.guests.length})
                              {!assigned && otherRooms.length > 0 && (
                                <span className="ml-1 text-[10px] opacity-75">
                                  · In #{otherRooms[0].room_number}
                                </span>
                              )}
                            </button>
                          )
                        })}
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
