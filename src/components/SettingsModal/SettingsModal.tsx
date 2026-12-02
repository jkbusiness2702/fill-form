import React, { useState, useEffect } from 'react';
import { AppSettings, PhysicalUnit, AuditLogEntry, TestSuiteResult } from '../../types';
import { runComprehensiveTestSuite } from '../../utils/testSuite';
import { 
  Settings, 
  ShieldCheck, 
  Bookmark, 
  Trash2, 
  Activity, 
  CheckCircle2, 
  XCircle, 
  Play, 
  RotateCcw,
  X,
  FileCheck
} from 'lucide-react';

interface SettingsModalProps {
  settings: AppSettings;
  auditLogs: AuditLogEntry[];
  customAliasesMap: Record<string, string[]>;
  onUpdateSettings: (settings: AppSettings) => void;
  onClearLogs: () => void;
  onRemoveAlias: (fieldId: string, alias: string) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  auditLogs,
  customAliasesMap,
  onUpdateSettings,
  onClearLogs,
  onRemoveAlias,
  onClose
}) => {
  const [activeTab, setActiveTab] = useState<'general' | 'aliases' | 'audit' | 'diagnostics'>('general');
  const [testResult, setTestResult] = useState<TestSuiteResult | null>(null);
  const [isRunningTests, setIsRunningTests] = useState<boolean>(false);

  const handleRunDiagnostics = () => {
    setIsRunningTests(true);
    setTimeout(() => {
      const res = runComprehensiveTestSuite();
      setTestResult(res);
      setIsRunningTests(false);
    }, 200);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-xl max-w-3xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <div className="w-8 h-8 rounded-lg bg-blue-500/20 text-blue-500 flex items-center justify-center">
              <Settings className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Application Settings & Diagnostics
              </h2>
              <p className="text-[11px] text-slate-500">
                Precision units, remembered aliases, audit trail, and automated test suite
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-slate-200 dark:border-slate-800 px-4 space-x-4 text-xs font-semibold">
          <button
            onClick={() => setActiveTab('general')}
            className={`py-3 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'general'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            General & Units
          </button>
          <button
            onClick={() => setActiveTab('aliases')}
            className={`py-3 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'aliases'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Remembered Aliases
          </button>
          <button
            onClick={() => setActiveTab('audit')}
            className={`py-3 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'audit'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Security Audit Trail ({auditLogs.length})
          </button>
          <button
            onClick={() => setActiveTab('diagnostics')}
            className={`py-3 border-b-2 transition-colors cursor-pointer ${
              activeTab === 'diagnostics'
                ? 'border-blue-600 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Automated Diagnostic Suite
          </button>
        </div>

        {/* Tab Content */}
        <div className="p-6 overflow-y-auto flex-1 text-xs">
          {activeTab === 'general' && (
            <div className="space-y-6 max-w-lg">
              {/* Unit selection */}
              <div className="space-y-2">
                <label className="block font-semibold text-slate-800 dark:text-slate-200">
                  Default Physical Unit
                </label>
                <p className="text-[11px] text-slate-500">
                  Applied by default across the visual template editor and live form canvas.
                </p>
                <div className="grid grid-cols-4 gap-2">
                  {(['mm', 'cm', 'in', 'pt'] as PhysicalUnit[]).map(u => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => onUpdateSettings({ ...settings, defaultUnit: u })}
                      className={`py-2 text-center rounded border font-mono font-semibold cursor-pointer ${
                        settings.defaultUnit === u
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              </div>

              {/* Grid Snap Size */}
              <div className="space-y-2">
                <label className="block font-semibold text-slate-800 dark:text-slate-200">
                  Editor Grid Step Size (Millimeters)
                </label>
                <select
                  value={settings.gridStepMm}
                  onChange={(e) => onUpdateSettings({ ...settings, gridStepMm: parseFloat(e.target.value) })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                >
                  <option value="1">1 mm (Ultra Precision)</option>
                  <option value="2.5">2.5 mm</option>
                  <option value="5">5 mm (Recommended Standard)</option>
                  <option value="10">10 mm (1 cm Coarse)</option>
                </select>
              </div>

              {/* PDF DPI */}
              <div className="space-y-2">
                <label className="block font-semibold text-slate-800 dark:text-slate-200">
                  PDF & Print Target Resolution
                </label>
                <select
                  value={settings.defaultDpi}
                  onChange={(e) => onUpdateSettings({ ...settings, defaultDpi: parseInt(e.target.value) })}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100"
                >
                  <option value="96">96 DPI (Standard Web/Screen)</option>
                  <option value="150">150 DPI (Balanced Commercial Print)</option>
                  <option value="300">300 DPI (High-Resolution Archival Vector Print)</option>
                </select>
              </div>

              {/* Offline Privacy Guarantee */}
              <div className="p-4 bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-xl space-y-1">
                <div className="font-semibold text-emerald-800 dark:text-emerald-300 flex items-center space-x-1.5">
                  <ShieldCheck className="w-4 h-4" />
                  <span>100% Offline & In-Memory Privacy</span>
                </div>
                <p className="text-[11px] text-emerald-700 dark:text-emerald-400">
                  All clipboard parsing, photo cropping, and PDF compilation occurs entirely inside your local browser memory. No names, photos, or confidential records are transmitted to external servers.
                </p>
              </div>
            </div>
          )}

          {activeTab === 'aliases' && (
            <div className="space-y-4">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white">Remembered Auto-Fill Aliases</h3>
                <p className="text-[11px] text-slate-500">
                  These synonyms were saved from clipboard parsing so that future pastes are mapped automatically.
                </p>
              </div>

              {Object.keys(customAliasesMap).length === 0 ? (
                <div className="p-8 text-center text-slate-400 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg">
                  No custom aliases saved yet. Use the "Remember Mapping" checkbox when pasting forms.
                </div>
              ) : (
                <div className="space-y-3">
                  {Object.entries(customAliasesMap).map(([fieldId, aliases]) => (
                    <div key={fieldId} className="p-3 bg-slate-50 dark:bg-slate-800/50 rounded-lg border border-slate-200 dark:border-slate-700 space-y-2">
                      <div className="font-semibold text-slate-800 dark:text-slate-200 font-mono text-[11px]">
                        Target Field: {fieldId}
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {Array.isArray(aliases) && (aliases as string[]).map((alias, aIdx) => (
                          <span
                            key={`${fieldId}-${alias}-${aIdx}`}
                            className="inline-flex items-center space-x-1 px-2 py-0.5 bg-blue-100 dark:bg-blue-900/40 text-blue-800 dark:text-blue-300 rounded text-[11px]"
                          >
                            <span>{alias}</span>
                            <button
                              onClick={() => onRemoveAlias(fieldId, alias)}
                              className="hover:text-red-600 ml-1 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'audit' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white">Local Audit Trail</h3>
                  <p className="text-[11px] text-slate-500">
                    Timestamped audit logs of templates, field edits, and exports
                  </p>
                </div>
                {auditLogs.length > 0 && (
                  <button
                    onClick={onClearLogs}
                    className="flex items-center space-x-1 text-slate-400 hover:text-red-500 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Clear Logs</span>
                  </button>
                )}
              </div>

              <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden max-h-[350px] overflow-y-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 dark:bg-slate-800 text-slate-500 font-semibold sticky top-0">
                    <tr>
                      <th className="p-2.5">Time</th>
                      <th className="p-2.5">Action</th>
                      <th className="p-2.5">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono text-[11px]">
                    {auditLogs.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="p-6 text-center text-slate-400">No logs recorded yet.</td>
                      </tr>
                    ) : (
                      auditLogs.map(log => (
                        <tr key={log.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                          <td className="p-2.5 text-slate-400 whitespace-nowrap">
                            {new Date(log.timestamp).toLocaleTimeString()}
                          </td>
                          <td className="p-2.5 font-bold text-blue-600 dark:text-blue-400 whitespace-nowrap">
                            {log.action}
                          </td>
                          <td className="p-2.5 text-slate-700 dark:text-slate-300 font-sans">
                            {log.details}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'diagnostics' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white">
                    Automated Verification Test Suite
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Executes unit conversion tests, fuzzy key-value parser tests, and schema integrity validation.
                  </p>
                </div>
                <button
                  id="run-diagnostics-btn"
                  onClick={handleRunDiagnostics}
                  disabled={isRunningTests}
                  className="flex items-center space-x-1.5 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded text-xs font-semibold shadow-xs cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>{isRunningTests ? 'Running...' : 'Run All Tests'}</span>
                </button>
              </div>

              {testResult && (
                <div className="space-y-3">
                  {/* Summary card */}
                  <div className={`p-4 rounded-xl border flex items-center justify-between ${
                    testResult.failed === 0
                      ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
                      : 'bg-red-50 dark:bg-red-950/30 border-red-300 dark:border-red-800 text-red-800 dark:text-red-200'
                  }`}>
                    <div className="flex items-center space-x-2">
                      {testResult.failed === 0 ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                      ) : (
                        <XCircle className="w-5 h-5 text-red-600" />
                      )}
                      <div>
                        <div className="font-bold">
                          {testResult.passed} Passed, {testResult.failed} Failed ({testResult.durationMs}ms)
                        </div>
                        <div className="text-[11px] opacity-80">
                          {testResult.failed === 0 ? 'All precision & conversion algorithms verified.' : 'Some test cases failed.'}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Individual test items */}
                  <div className="space-y-1.5 max-h-[250px] overflow-y-auto">
                    {testResult.results.map((r, i) => (
                      <div
                        key={i}
                        className="p-2.5 rounded border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 flex items-center justify-between"
                      >
                        <div className="flex items-center space-x-2">
                          {r.passed ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5 text-red-500" />
                          )}
                          <span className="font-mono text-[11px] text-slate-800 dark:text-slate-200">{r.name}</span>
                        </div>
                        <span className="text-[10px] text-slate-400 font-mono">{r.message}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
