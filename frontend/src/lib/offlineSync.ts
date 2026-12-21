import { ApiClientError, apiFetch, isNetworkError } from './api'
import {
  enqueueOutboxItem,
  listOutbox,
  removeOutboxItem,
  updateOutboxItem,
  type OutboxItem,
  type OutboxMutation,
} from './offlineDb'
import type { Household, HouseholdDetail, RoomDetail } from './types'

export interface SyncState {
  isOnline: boolean
  isSyncing: boolean
  authRequired: boolean
  items: OutboxItem[]
  pendingCount: number
  failedItems: OutboxItem[]
  lastSyncedAt: string | null
}

type Listener = (state: SyncState) => void

const listeners = new Set<Listener>()
let initialized = false
let syncInFlight: Promise<void> | null = null
let activeRetryTimer: number | null = null

let state: SyncState = {
  isOnline: typeof navigator === 'undefined' ? true : navigator.onLine,
  isSyncing: false,
  authRequired: false,
  items: [],
  pendingCount: 0,
  failedItems: [],
  lastSyncedAt: null,
}

function emit() {
  for (const listener of listeners) {
    listener(state)
  }
}

function setItems(items: OutboxItem[]) {
  const failedItems = items.filter((item) => item.status === 'failed')
  state = {
    ...state,
    items,
    pendingCount: items.length,
    failedItems,
  }
  emit()
}

export async function refreshOutboxState(): Promise<OutboxItem[]> {
  try {
    const items = await listOutbox()
    setItems(items)
    return items
  } catch {
    return state.items
  }
}

function scheduleRetry() {
  if (activeRetryTimer !== null) return
  if (!state.isOnline || state.authRequired) return
  const hasPending = state.items.some((item) => item.status === 'pending')
  if (!hasPending) return

  activeRetryTimer = window.setTimeout(() => {
    activeRetryTimer = null
    void syncOutbox()
  }, 15_000)
}

function ensureInitialized() {
  if (initialized || typeof window === 'undefined') return
  initialized = true

  window.addEventListener('online', () => {
    state = { ...state, isOnline: true }
    emit()
    void syncOutbox()
  })

  window.addEventListener('offline', () => {
    if (activeRetryTimer !== null) {
      window.clearTimeout(activeRetryTimer)
      activeRetryTimer = null
    }
    state = { ...state, isOnline: false }
    emit()
  })

  void refreshOutboxState().then(() => {
    if (navigator.onLine) {
      void syncOutbox()
    }
  })
}

export function subscribeSyncState(listener: Listener): () => void {
  ensureInitialized()
  listeners.add(listener)
  listener(state)
  return () => {
    listeners.delete(listener)
  }
}

export function getSyncState(): SyncState {
  ensureInitialized()
  return state
}

export async function queueMutation(
  weddingId: string,
  label: string,
  mutation: OutboxMutation,
): Promise<OutboxItem> {
  ensureInitialized()
  const item = await enqueueOutboxItem({ weddingId, label, mutation })
  await refreshOutboxState()
  return item
}

export async function retryFailedItem(id: number): Promise<void> {
  const items = await listOutbox()
  const target = items.find((item) => item.id === id)
  if (!target) return
  await updateOutboxItem({
    ...target,
    status: 'pending',
    lastError: null,
  })
  await refreshOutboxState()
  void syncOutbox()
}

export async function discardOutboxItem(id: number): Promise<void> {
  await removeOutboxItem(id)
  await refreshOutboxState()
}

export function resetSyncAuthFlag() {
  state = { ...state, authRequired: false }
  emit()
}

async function applyMutationToServer(item: OutboxItem): Promise<void> {
  const { weddingId, mutation } = item

  if (mutation.kind === 'room_assignment_delta') {
    const rooms = await apiFetch<RoomDetail[]>(`/weddings/${weddingId}/rooms`, {
      skipAuthRedirect: true,
    })
    const room = rooms.find((r) => r.id === mutation.roomId)
    if (!room) {
      throw new ApiClientError('This room was removed while you were offline.', 404)
    }

    const nextSet = new Set(room.assigned_household_ids)
    if (mutation.addHouseholdId) nextSet.add(mutation.addHouseholdId)
    if (mutation.removeHouseholdId) nextSet.delete(mutation.removeHouseholdId)

    await apiFetch(`/weddings/${weddingId}/rooms/${mutation.roomId}/assignments`, {
      method: 'PUT',
      skipAuthRedirect: true,
      body: JSON.stringify({ household_ids: Array.from(nextSet) }),
    })
    return
  }

  if (mutation.kind === 'household_check_in') {
    await apiFetch<Household>(
      `/weddings/${weddingId}/households/${mutation.householdId}/check-in`,
      {
        method: 'PATCH',
        skipAuthRedirect: true,
        body: JSON.stringify({
          checked_in: mutation.checkedIn,
          check_in_notes: mutation.checkInNotes,
        }),
      },
    )
  }
}

export async function syncOutbox(): Promise<void> {
  ensureInitialized()
  if (syncInFlight) return syncInFlight
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    state = { ...state, isOnline: false }
    emit()
    return
  }

  syncInFlight = (async () => {
    const allItems = await listOutbox()
    const pendingItems = allItems.filter((item) => item.status === 'pending')
    if (pendingItems.length === 0) {
      setItems(allItems)
      return
    }

    state = { ...state, isSyncing: true, authRequired: false }
    emit()

    let syncedAny = false
    for (const item of pendingItems) {
      try {
        await applyMutationToServer(item)
        if (item.id !== undefined) {
          await removeOutboxItem(item.id)
        }
        syncedAny = true
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401) {
          state = { ...state, authRequired: true, isSyncing: false }
          await refreshOutboxState()
          return
        }

        if (isNetworkError(err)) {
          state = { ...state, isOnline: false, isSyncing: false }
          await refreshOutboxState()
          scheduleRetry()
          return
        }

        const message =
          err instanceof Error ? err.message : 'Server rejected this offline change.'
        await updateOutboxItem({
          ...item,
          status: 'failed',
          retryCount: item.retryCount + 1,
          lastError: message,
        })
      }
    }

    state = {
      ...state,
      isSyncing: false,
      lastSyncedAt: syncedAny ? new Date().toISOString() : state.lastSyncedAt,
    }
    await refreshOutboxState()
    scheduleRetry()
  })().finally(() => {
    syncInFlight = null
  })

  return syncInFlight
}

export function applyOutboxOverlay(
  rooms: RoomDetail[],
  households: HouseholdDetail[],
  items: OutboxItem[],
): {
  rooms: RoomDetail[]
  households: HouseholdDetail[]
  pendingRoomIds: Set<string>
  pendingHouseholdIds: Set<string>
} {
  const householdMap = new Map<string, HouseholdDetail>()
  const nextHouseholds = households.map((hh) => {
    const clone = { ...hh }
    householdMap.set(clone.id, clone)
    return clone
  })

  const roomMap = new Map<string, RoomDetail>()
  const nextRooms = rooms.map((room) => {
    const clone = { ...room, assigned_household_ids: [...room.assigned_household_ids] }
    roomMap.set(clone.id, clone)
    return clone
  })

  const pendingRoomIds = new Set<string>()
  const pendingHouseholdIds = new Set<string>()

  for (const item of items) {
    const { mutation } = item
    if (mutation.kind === 'room_assignment_delta') {
      const room = roomMap.get(mutation.roomId)
      pendingRoomIds.add(mutation.roomId)
      if (mutation.addHouseholdId) pendingHouseholdIds.add(mutation.addHouseholdId)
      if (mutation.removeHouseholdId) pendingHouseholdIds.add(mutation.removeHouseholdId)

      if (room) {
        const set = new Set(room.assigned_household_ids)
        if (mutation.addHouseholdId) set.add(mutation.addHouseholdId)
        if (mutation.removeHouseholdId) set.delete(mutation.removeHouseholdId)
        room.assigned_household_ids = Array.from(set)
      }
    } else if (mutation.kind === 'household_check_in') {
      pendingHouseholdIds.add(mutation.householdId)
      const hh = householdMap.get(mutation.householdId)
      if (hh) {
        hh.checked_in_at = mutation.checkedIn ? hh.checked_in_at ?? item.createdAt : null
        if (mutation.checkInNotes !== null) {
          hh.check_in_notes = mutation.checkInNotes || null
        }
      }
    }
  }

  // Recompute assigned_guest_count for rooms after applying deltas
  for (const room of nextRooms) {
    room.assigned_guest_count = room.assigned_household_ids.reduce((sum, hhId) => {
      return sum + (householdMap.get(hhId)?.guests.length ?? 0)
    }, 0)
  }

  return {
    rooms: nextRooms,
    households: nextHouseholds,
    pendingRoomIds,
    pendingHouseholdIds,
  }
}

export function formatRelativeCacheTime(iso: string | null): string | null {
  if (!iso) return null
  const ms = Date.now() - new Date(iso).getTime()
  if (Number.isNaN(ms) || ms < 0) return 'just now'
  const sec = Math.floor(ms / 1000)
  if (sec < 60) return 'just now'
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min}m ago`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr}h ago`
  const days = Math.floor(hr / 24)
  return `${days}d ago`
}
