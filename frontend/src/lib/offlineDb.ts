const DB_NAME = 'baraat-offline'
const DB_VERSION = 1
const SNAPSHOTS_STORE = 'snapshots'
const OUTBOX_STORE = 'outbox'

export type SnapshotResource = 'wedding' | 'templates' | 'rooms' | 'households'

export interface SnapshotRecord<T = unknown> {
  key: string
  weddingId: string
  resource: SnapshotResource
  data: T
  updatedAt: string
}

export type OutboxMutation =
  | {
      kind: 'room_assignment_delta'
      roomId: string
      addHouseholdId?: string
      removeHouseholdId?: string
    }
  | {
      kind: 'household_check_in'
      householdId: string
      checkedIn: boolean
      checkInNotes: string | null
    }

export type OutboxStatus = 'pending' | 'failed'

export interface OutboxItem {
  id?: number
  weddingId: string
  label: string
  mutation: OutboxMutation
  createdAt: string
  status: OutboxStatus
  retryCount: number
  lastError: string | null
}

let dbPromise: Promise<IDBDatabase> | null = null

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise

  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this browser.'))
      return
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION)

    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(SNAPSHOTS_STORE)) {
        db.createObjectStore(SNAPSHOTS_STORE, { keyPath: 'key' })
      }
      if (!db.objectStoreNames.contains(OUTBOX_STORE)) {
        const store = db.createObjectStore(OUTBOX_STORE, {
          keyPath: 'id',
          autoIncrement: true,
        })
        store.createIndex('by_wedding', 'weddingId', { unique: false })
      }
    }

    request.onsuccess = () => {
      const db = request.result
      db.onversionchange = () => {
        db.close()
        dbPromise = null
      }
      resolve(db)
    }

    request.onerror = () => {
      dbPromise = null
      reject(request.error ?? new Error('Could not open offline database.'))
    }
  })

  return dbPromise
}

function makeSnapshotKey(weddingId: string, resource: SnapshotResource): string {
  return `${weddingId}:${resource}`
}

function wrapRequest<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('IndexedDB operation failed.'))
  })
}

export async function saveSnapshot<T>(
  weddingId: string,
  resource: SnapshotResource,
  data: T,
): Promise<SnapshotRecord<T>> {
  const db = await openDb()
  const record: SnapshotRecord<T> = {
    key: makeSnapshotKey(weddingId, resource),
    weddingId,
    resource,
    data,
    updatedAt: new Date().toISOString(),
  }
  const tx = db.transaction(SNAPSHOTS_STORE, 'readwrite')
  await wrapRequest(tx.objectStore(SNAPSHOTS_STORE).put(record))
  return record
}

export async function getSnapshot<T>(
  weddingId: string,
  resource: SnapshotResource,
): Promise<SnapshotRecord<T> | null> {
  const db = await openDb()
  const tx = db.transaction(SNAPSHOTS_STORE, 'readonly')
  const record = await wrapRequest(
    tx.objectStore(SNAPSHOTS_STORE).get(makeSnapshotKey(weddingId, resource)),
  )
  return (record as SnapshotRecord<T> | undefined) ?? null
}

export async function clearSnapshots(): Promise<void> {
  try {
    const db = await openDb()
    const tx = db.transaction(SNAPSHOTS_STORE, 'readwrite')
    await wrapRequest(tx.objectStore(SNAPSHOTS_STORE).clear())
  } catch {
    // Best-effort cleanup on sign-out.
  }
}

export async function enqueueOutboxItem(
  input: Omit<OutboxItem, 'id' | 'createdAt' | 'status' | 'retryCount' | 'lastError'>,
): Promise<OutboxItem> {
  const db = await openDb()
  const item: OutboxItem = {
    ...input,
    createdAt: new Date().toISOString(),
    status: 'pending',
    retryCount: 0,
    lastError: null,
  }
  const tx = db.transaction(OUTBOX_STORE, 'readwrite')
  const id = await wrapRequest(tx.objectStore(OUTBOX_STORE).add(item))
  return { ...item, id: Number(id) }
}

export async function listOutbox(weddingId?: string): Promise<OutboxItem[]> {
  const db = await openDb()
  const tx = db.transaction(OUTBOX_STORE, 'readonly')
  const store = tx.objectStore(OUTBOX_STORE)
  const items = weddingId
    ? await wrapRequest(store.index('by_wedding').getAll(weddingId))
    : await wrapRequest(store.getAll())
  return (items as OutboxItem[]).sort((a, b) => (a.id ?? 0) - (b.id ?? 0))
}

export async function updateOutboxItem(item: OutboxItem): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(OUTBOX_STORE, 'readwrite')
  await wrapRequest(tx.objectStore(OUTBOX_STORE).put(item))
}

export async function removeOutboxItem(id: number): Promise<void> {
  const db = await openDb()
  const tx = db.transaction(OUTBOX_STORE, 'readwrite')
  await wrapRequest(tx.objectStore(OUTBOX_STORE).delete(id))
}

export async function clearOutbox(): Promise<void> {
  try {
    const db = await openDb()
    const tx = db.transaction(OUTBOX_STORE, 'readwrite')
    await wrapRequest(tx.objectStore(OUTBOX_STORE).clear())
  } catch {
    // Best-effort cleanup.
  }
}
