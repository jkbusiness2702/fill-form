import { FormTemplate, FilledFormRecord, AppSettings, AuditLogEntry } from '../types';
import { INITIAL_TEMPLATES } from './sampleData';

const STORAGE_KEYS = {
  TEMPLATES: 'smartform_templates_v1',
  RECORDS: 'smartform_records_v1',
  ALIASES: 'smartform_aliases_v1',
  SETTINGS: 'smartform_settings_v1',
  AUDIT_LOGS: 'smartform_audit_logs_v1'
};

export const DEFAULT_SETTINGS: AppSettings = {
  defaultUnit: 'mm',
  defaultDpi: 96,
  autoDetectClipboardOnFocus: true,
  rememberAliases: true,
  enableAuditLogging: true,
  snapToGrid: true,
  gridSizeMm: 5,
  printPageMarginMm: 0,
  pdfCompress: true
};

/**
 * Load all form templates from localStorage with fallback to INITIAL_TEMPLATES
 */
export function loadTemplates(): FormTemplate[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.TEMPLATES);
    if (!raw) {
      saveTemplates(INITIAL_TEMPLATES);
      return INITIAL_TEMPLATES;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      // Ensure newly added built-in templates (like tpl-gujarat-job-card) are merged and up to date
      let changed = false;
      const merged = [...parsed];

      for (const initTpl of INITIAL_TEMPLATES) {
        const idx = merged.findIndex((t: FormTemplate) => t.id === initTpl.id);
        if (idx < 0) {
          // Only add the template if it does not exist in localStorage yet
          merged.unshift(initTpl);
          changed = true;
        } else if (initTpl.id === 'tpl-gujarat-job-card') {
          // FORCE OVERWRITE the Gujarat Job Card template with the fresh code-defined version
          // to completely eliminate localStorage caching issues.
          merged[idx] = { ...initTpl };
          changed = true;
        } else if (initTpl.isBuiltIn) {
          // ALWAYS ensure all built-in template fields are present and synchronized in the local copy
          const existingFields = [...merged[idx].fields];
          let fieldAddedOrUpdated = false;
          
          for (const initField of initTpl.fields) {
            const fIdx = existingFields.findIndex((f: any) => f.id === initField.id);
            if (fIdx < 0) {
              // Field is missing, add it
              existingFields.push(initField);
              fieldAddedOrUpdated = true;
            } else {
              // If it's a static text field, ensure the content is updated to match current code
              if (initField.type === 'static-text' && existingFields[fIdx].content !== initField.content) {
                existingFields[fIdx] = initField;
                fieldAddedOrUpdated = true;
              }
            }
          }
          
          // Prune obsolete fields that were replaced by the custom 7-item list
          const obsoleteIds = [
            'jc-p2-chk-sc', 'jc-p2-lbl-sc', 
            'jc-p2-chk-st', 'jc-p2-lbl-st',
            'jc-p2-chk-nomadic', 'jc-p2-lbl-nomadic',
            'jc-p2-chk-denotified', 'jc-p2-lbl-denotified',
            'jc-p2-chk-kutumb', 'jc-p2-lbl-kutumb',
            'jc-p2-chk-female-head', 'jc-p2-lbl-female-head',
            'jc-p2-chk-disabled-head', 'jc-p2-lbl-disabled-head',
            'jc-p2-chk-land-reform', 'jc-p2-lbl-land-reform',
            'jc-p2-chk-housing', 'jc-p2-lbl-housing',
            'jc-p2-chk-farmer', 'jc-p2-lbl-farmer',
            'jc-p2-chk-forest', 'jc-p2-lbl-forest'
          ];
          
          const filteredFields = existingFields.filter(f => {
            if (obsoleteIds.includes(f.id)) {
              fieldAddedOrUpdated = true;
              return false;
            }
            return true;
          });
          
          if (fieldAddedOrUpdated || merged[idx].pageCount !== initTpl.pageCount) {
            merged[idx] = {
              ...merged[idx],
              pageCount: initTpl.pageCount,
              fields: filteredFields,
              updatedAt: new Date().toISOString()
            };
            changed = true;
          }
        }
      }

      if (changed) {
        saveTemplates(merged);
        return merged;
      }
      return parsed;
    }
    saveTemplates(INITIAL_TEMPLATES);
    return INITIAL_TEMPLATES;
  } catch (e) {
    console.error('Failed to load templates from localStorage', e);
    return INITIAL_TEMPLATES;
  }
}

/**
 * Save templates array
 */
export function saveTemplates(templates: FormTemplate[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.TEMPLATES, JSON.stringify(templates));
  } catch (e) {
    console.error('Failed to save templates', e);
  }
}

/**
 * Load filled form history
 */
export function loadRecords(): FilledFormRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.RECORDS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.error('Failed to load records', e);
    return [];
  }
}

/**
 * Save filled form history
 */
export function saveRecords(records: FilledFormRecord[]): void {
  try {
    // Keep max 100 most recent records to prevent quota overflow
    const trimmed = records.slice(0, 100);
    localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(trimmed));
  } catch (e) {
    console.error('Failed to save records', e);
  }
}

/**
 * Load learned custom aliases map { fieldId: ["Alias1", "Alias2"] }
 */
export function loadCustomAliases(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ALIASES);
    if (!raw) return {};
    return JSON.parse(raw) || {};
  } catch (e) {
    return {};
  }
}

/**
 * Save custom aliases map
 */
export function saveCustomAliases(aliases: Record<string, string[]>): void {
  try {
    localStorage.setItem(STORAGE_KEYS.ALIASES, JSON.stringify(aliases));
  } catch (e) {
    console.error('Failed to save aliases', e);
  }
}

/**
 * Add a new alias mapping to memory
 */
export function rememberAlias(fieldId: string, rawKey: string): void {
  const current = loadCustomAliases();
  const list = current[fieldId] || [];
  if (!list.includes(rawKey.trim())) {
    list.push(rawKey.trim());
    current[fieldId] = list;
    saveCustomAliases(current);
  }
}

/**
 * Load Settings
 */
export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch (e) {
    return DEFAULT_SETTINGS;
  }
}

/**
 * Save Settings
 */
export function saveSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  } catch (e) {
    console.error('Failed to save settings', e);
  }
}

/**
 * Load Audit Logs
 */
export function loadAuditLogs(): AuditLogEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.AUDIT_LOGS);
    if (!raw) return [];
    return JSON.parse(raw) || [];
  } catch (e) {
    return [];
  }
}

/**
 * Save Audit Logs
 */
export function saveAuditLogs(logs: AuditLogEntry[]): void {
  try {
    localStorage.setItem(STORAGE_KEYS.AUDIT_LOGS, JSON.stringify(logs.slice(0, 200)));
  } catch (e) {
    console.error('Failed to save audit logs', e);
  }
}

/**
 * Append Audit Log
 */
export function logAuditEvent(action: string, details: string, level: 'info' | 'success' | 'warning' | 'error' = 'info'): void {
  try {
    const logs = loadAuditLogs();
    const newEntry: AuditLogEntry = {
      id: 'log-' + Date.now() + '-' + Math.random().toString(36).substring(2, 6),
      timestamp: new Date().toISOString(),
      action,
      details,
      level
    };
    const updated = [newEntry, ...logs].slice(0, 200); // keep 200 items
    localStorage.setItem(STORAGE_KEYS.AUDIT_LOGS, JSON.stringify(updated));
  } catch (e) {
    // silent fallback
  }
}

/**
 * Export full backup as JSON
 */
export function exportFullBackup(): string {
  const backup = {
    version: '1.0',
    exportedAt: new Date().toISOString(),
    templates: loadTemplates(),
    records: loadRecords(),
    aliases: loadCustomAliases(),
    settings: loadSettings(),
    auditLogs: loadAuditLogs()
  };
  return JSON.stringify(backup, null, 2);
}

/**
 * Restore from JSON backup
 */
export function restoreBackup(jsonString: string): boolean {
  try {
    const data = JSON.parse(jsonString);
    if (data.templates && Array.isArray(data.templates)) {
      saveTemplates(data.templates);
    }
    if (data.records && Array.isArray(data.records)) {
      saveRecords(data.records);
    }
    if (data.aliases) {
      saveCustomAliases(data.aliases);
    }
    if (data.settings) {
      saveSettings(data.settings);
    }
    logAuditEvent('SYSTEM_RESTORE', 'Restored system state from backup JSON', 'success');
    return true;
  } catch (e) {
    console.error('Restore failed', e);
    return false;
  }
}
