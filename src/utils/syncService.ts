// Cross-device synchronization service
import { FormTemplate, FilledFormRecord, AppSettings, AuditLogEntry } from '../types';

export type SyncState = 'synced' | 'syncing' | 'offline';

export interface SyncPayload {
  templates: FormTemplate[];
  records: FilledFormRecord[];
  aliases: Record<string, string[]>;
  settings: AppSettings;
  auditLogs: AuditLogEntry[];
}

let onSyncStateChangeCallbacks: ((state: SyncState) => void)[] = [];
let currentSyncState: SyncState = 'synced';

export function registerSyncStateListener(callback: (state: SyncState) => void) {
  onSyncStateChangeCallbacks.push(callback);
  callback(currentSyncState);
  return () => {
    onSyncStateChangeCallbacks = onSyncStateChangeCallbacks.filter(c => c !== callback);
  };
}

function updateSyncState(state: SyncState) {
  currentSyncState = state;
  onSyncStateChangeCallbacks.forEach(cb => cb(state));
}

export function getSyncState(): SyncState {
  return currentSyncState;
}

/**
 * Upload local changes to the server
 */
export async function uploadSyncData(payload: Partial<SyncPayload>): Promise<boolean> {
  updateSyncState('syncing');
  try {
    const response = await fetch('/api/sync-data', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    if (response.ok) {
      updateSyncState('synced');
      return true;
    } else {
      console.warn('Sync server returned error response', response.status);
      updateSyncState('offline');
      return false;
    }
  } catch (error) {
    console.error('Failed to sync with cloud server', error);
    updateSyncState('offline');
    return false;
  }
}

/**
 * Download synced data from the server
 */
export async function downloadSyncData(): Promise<SyncPayload | null> {
  updateSyncState('syncing');
  try {
    const response = await fetch('/api/sync-data');
    if (response.ok) {
      const data = await response.json();
      updateSyncState('synced');
      return data;
    } else {
      console.warn('Sync server returned error response', response.status);
      updateSyncState('offline');
      return null;
    }
  } catch (error) {
    console.error('Failed to sync download from cloud server', error);
    updateSyncState('offline');
    return null;
  }
}
