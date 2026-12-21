import { useEffect, useState } from 'react'
import {
  discardOutboxItem,
  getSyncState,
  retryFailedItem,
  subscribeSyncState,
  syncOutbox,
  type SyncState,
} from './offlineSync'

export function useOnlineStatus(): SyncState & {
  syncNow: () => Promise<void>
  retryItem: (id: number) => Promise<void>
  discardItem: (id: number) => Promise<void>
} {
  const [syncState, setSyncState] = useState<SyncState>(() => getSyncState())

  useEffect(() => {
    return subscribeSyncState(setSyncState)
  }, [])

  return {
    ...syncState,
    syncNow: syncOutbox,
    retryItem: retryFailedItem,
    discardItem: discardOutboxItem,
  }
}
