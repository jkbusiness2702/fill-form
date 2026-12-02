import { configureStore } from '@reduxjs/toolkit';
import { TypedUseSelectorHook, useDispatch, useSelector } from 'react-redux';
import templatesReducer, { setTemplates } from './templatesSlice';
import recordsReducer, { setRecords } from './recordsSlice';
import settingsReducer, { setAliasesState, setAuditLogsState, updateSettings } from './settingsSlice';
import { uploadSyncData, downloadSyncData } from '../utils/syncService';
import { INITIAL_TEMPLATES } from '../utils/sampleData';

export const store = configureStore({
  reducer: {
    templates: templatesReducer,
    records: recordsReducer,
    settings: settingsReducer
  }
});

export type RootState = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;

export const useAppDispatch: () => AppDispatch = useDispatch;
export const useAppSelector: TypedUseSelectorHook<RootState> = useSelector;

// Synchronization Management
let isInitialSyncLoading = true;
let syncTimeout: any = null;
let lastSyncValues = getSyncValues();

function getSyncValues() {
  const state = store.getState();
  return {
    templates: state.templates.items,
    records: state.records.items,
    aliases: state.settings.customAliasesMap,
    settings: state.settings.settings,
    auditLogs: state.settings.auditLogs
  };
}

// Prevent uploading during first startup while we pull the server's state
export function setSyncLoading(loading: boolean) {
  isInitialSyncLoading = loading;
}

store.subscribe(() => {
  const currentSyncValues = getSyncValues();
  const hasSyncableChanges =
    currentSyncValues.templates !== lastSyncValues.templates ||
    currentSyncValues.records !== lastSyncValues.records ||
    currentSyncValues.aliases !== lastSyncValues.aliases ||
    currentSyncValues.settings !== lastSyncValues.settings ||
    currentSyncValues.auditLogs !== lastSyncValues.auditLogs;
  lastSyncValues = currentSyncValues;

  if (isInitialSyncLoading || !hasSyncableChanges) return;

  if (syncTimeout) clearTimeout(syncTimeout);
  syncTimeout = setTimeout(() => {
    uploadSyncData(getSyncValues());
  }, 1500); // 1.5s debounce to prevent spamming
});

/**
 * Initialize cloud sync by pulling the server's state and updating Redux
 */
export async function initializeCloudSync() {
  try {
    setSyncLoading(true);
    const data = await downloadSyncData();
    if (data) {
      if (data.templates && Array.isArray(data.templates) && data.templates.length > 0) {
        const merged = [...data.templates];
        for (const initTpl of INITIAL_TEMPLATES) {
          const idx = merged.findIndex((t: any) => t.id === initTpl.id);
          if (idx < 0) {
            merged.unshift(initTpl);
          } else if (initTpl.id === 'tpl-gujarat-job-card') {
            merged[idx] = { ...initTpl };
          }
        }
        store.dispatch(setTemplates(merged));
      }
      if (data.records && Array.isArray(data.records)) {
        store.dispatch(setRecords(data.records));
      }
      if (data.aliases) {
        store.dispatch(setAliasesState(data.aliases));
      }
      if (data.settings) {
        store.dispatch(updateSettings(data.settings));
      }
      if (data.auditLogs && Array.isArray(data.auditLogs)) {
        store.dispatch(setAuditLogsState(data.auditLogs));
      }
      console.log('Successfully synchronized state with the cloud server!');
    }
  } catch (error) {
    console.error('Initial state synchronization failed:', error);
  } finally {
    setSyncLoading(false);
  }
}
