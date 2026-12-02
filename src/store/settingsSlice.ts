import { createSlice, PayloadAction } from '@reduxjs/toolkit';
import { AppSettings, AuditLogEntry, PhysicalUnit } from '../types';
import { 
  loadSettings, 
  saveSettings, 
  loadCustomAliases, 
  saveCustomAliases,
  loadAuditLogs,
  saveAuditLogs
} from '../utils/storage';

interface SettingsState {
  settings: AppSettings;
  customAliasesMap: Record<string, string[]>;
  auditLogs: AuditLogEntry[];
  showSettingsModal: boolean;
}

const initialState: SettingsState = {
  settings: loadSettings(),
  customAliasesMap: loadCustomAliases(),
  auditLogs: loadAuditLogs(),
  showSettingsModal: false
};

export const settingsSlice = createSlice({
  name: 'settings',
  initialState,
  reducers: {
    setAliasesState: (state, action: PayloadAction<Record<string, string[]>>) => {
      state.customAliasesMap = action.payload;
      saveCustomAliases(state.customAliasesMap);
    },
    setAuditLogsState: (state, action: PayloadAction<AuditLogEntry[]>) => {
      state.auditLogs = action.payload;
      saveAuditLogs(state.auditLogs);
    },
    updateSettings: (state, action: PayloadAction<AppSettings>) => {
      state.settings = action.payload;
      saveSettings(state.settings);
    },
    setDefaultUnit: (state, action: PayloadAction<PhysicalUnit>) => {
      state.settings.defaultUnit = action.payload;
      saveSettings(state.settings);
    },
    addAuditLog: (state, action: PayloadAction<{ action: string; details: string; templateId?: string }>) => {
      const entry: AuditLogEntry = {
        id: 'log-' + Date.now().toString(36) + '-' + Math.random().toString(36).substring(2, 5),
        timestamp: new Date().toISOString(),
        action: action.payload.action,
        details: action.payload.details,
        templateId: action.payload.templateId
      };
      state.auditLogs.unshift(entry);
      if (state.auditLogs.length > 200) state.auditLogs.pop();
      saveAuditLogs(state.auditLogs);
    },
    clearAuditLogs: (state) => {
      state.auditLogs = [];
      saveAuditLogs([]);
    },
    addAliases: (state, action: PayloadAction<{ fieldId: string; rawKey: string }[]>) => {
      const map = { ...state.customAliasesMap };
      action.payload.forEach(({ fieldId, rawKey }) => {
        const clean = rawKey.trim();
        if (!clean) return;
        if (!map[fieldId]) map[fieldId] = [];
        if (!map[fieldId].includes(clean)) {
          map[fieldId].push(clean);
        }
      });
      state.customAliasesMap = map;
      saveCustomAliases(map);
    },
    removeAlias: (state, action: PayloadAction<{ fieldId: string; alias: string }>) => {
      const { fieldId, alias } = action.payload;
      if (state.customAliasesMap[fieldId]) {
        state.customAliasesMap[fieldId] = state.customAliasesMap[fieldId].filter(a => a !== alias);
        saveCustomAliases(state.customAliasesMap);
      }
    },
    setShowSettingsModal: (state, action: PayloadAction<boolean>) => {
      state.showSettingsModal = action.payload;
    }
  }
});

export const {
  setAliasesState,
  setAuditLogsState,
  updateSettings,
  setDefaultUnit,
  addAuditLog,
  clearAuditLogs,
  addAliases,
  removeAlias,
  setShowSettingsModal
} = settingsSlice.actions;

export default settingsSlice.reducer;
