import React, { useState, useEffect } from 'react';
import { 
  LayoutDashboard, 
  FileSpreadsheet, 
  PenTool, 
  ClipboardCheck, 
  Eye, 
  Layers, 
  Settings, 
  ClipboardPaste, 
  Printer, 
  ShieldCheck,
  ChevronDown,
  Cloud,
  CloudOff,
  RefreshCw
} from 'lucide-react';
import { FormTemplate } from '../types';
import { registerSyncStateListener, SyncState } from '../utils/syncService';

export type ActiveTab = 'dashboard' | 'templates' | 'editor' | 'filler' | 'preview' | 'batch' | 'settings';

interface NavbarProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  templates: FormTemplate[];
  selectedTemplateId: string;
  onSelectTemplateId: (id: string) => void;
  onTriggerGlobalPaste: () => void;
  onQuickPrint: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  onTabChange,
  templates,
  selectedTemplateId,
  onSelectTemplateId,
  onTriggerGlobalPaste,
  onQuickPrint
}) => {
  const [syncState, setSyncState] = useState<SyncState>('synced');

  useEffect(() => {
    return registerSyncStateListener((state) => {
      setSyncState(state);
    });
  }, []);

  const currentTemplate = templates.find(t => t.id === selectedTemplateId) || templates[0];

  const navItems: { id: ActiveTab; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'templates', label: 'Templates', icon: FileSpreadsheet },
    { id: 'editor', label: 'Template Editor', icon: PenTool },
    { id: 'filler', label: 'Fill Form', icon: ClipboardCheck },
    { id: 'preview', label: 'Preview & Export', icon: Eye },
    { id: 'batch', label: 'Batch Processing', icon: Layers },
    { id: 'settings', label: 'Settings & Tests', icon: Settings },
  ];

  return (
    <header className="bg-slate-900 text-slate-100 border-b border-slate-800 select-none sticky top-0 z-40 shadow-sm">
      {/* Top Application Bar */}
      <div className="px-4 py-2 flex items-center justify-between border-b border-slate-800/80">
        <div className="flex items-center space-x-3">
          <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center font-bold text-white shadow-md shadow-blue-900/30">
            <ClipboardCheck className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="font-bold text-sm tracking-tight text-white">Smart Form Auto-Filler</span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-400 font-mono font-medium border border-blue-500/30">
                v2.4 Desktop
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-none">Automated Clipboard Recognition & Millimeter-Accurate Form Engine</p>
          </div>
        </div>

        {/* Center: Current active template indicator & selector */}
        <div className="hidden md:flex items-center space-x-2 bg-slate-800/80 px-3 py-1.5 rounded-lg border border-slate-700">
          <span className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">Active Form:</span>
          <div className="relative">
            <select
              id="global-template-selector"
              aria-label="Active Form Template"
              value={selectedTemplateId}
              onChange={(e) => onSelectTemplateId(e.target.value)}
              className="bg-transparent text-xs font-semibold text-white pr-6 pl-1 py-0.5 focus:outline-none cursor-pointer appearance-none"
            >
              {templates.map(t => (
                <option key={t.id} value={t.id} className="bg-slate-800 text-slate-200">
                  {t.name} ({t.pageSize})
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-0 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
          <span className="text-[10px] text-slate-500 border-l border-slate-700 pl-2">
            {currentTemplate?.fields.filter(f => f.type !== 'divider' && f.type !== 'static-text').length} fields
          </span>
        </div>

        {/* Right side status & action buttons */}
        <div className="flex items-center space-x-2">
          <button
            id="nav-quick-paste-btn"
            onClick={onTriggerGlobalPaste}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white rounded-md text-xs font-medium transition-colors shadow-sm"
            title="Paste Clipboard Text or Image (Ctrl+V)"
          >
            <ClipboardPaste className="w-3.5 h-3.5" />
            <span>Paste (Ctrl+V)</span>
          </button>

          <button
            id="nav-quick-print-btn"
            onClick={onQuickPrint}
            className="hidden sm:flex items-center space-x-1.5 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 active:bg-slate-900 text-slate-200 rounded-md text-xs font-medium border border-slate-700 transition-colors"
            title="Print Form"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>

          {syncState === 'synced' && (
            <div className="hidden lg:flex items-center space-x-1 pl-2 text-[11px] text-emerald-400 font-medium cursor-pointer" title="All changes saved to cloud database and synced across devices!">
              <Cloud className="w-3.5 h-3.5 text-emerald-400" />
              <span>Cloud Synced</span>
            </div>
          )}
          {syncState === 'syncing' && (
            <div className="hidden lg:flex items-center space-x-1 pl-2 text-[11px] text-amber-400 font-medium">
              <RefreshCw className="w-3.5 h-3.5 text-amber-400 animate-spin" />
              <span>Syncing...</span>
            </div>
          )}
          {syncState === 'offline' && (
            <div className="hidden lg:flex items-center space-x-1 pl-2 text-[11px] text-red-400 font-medium cursor-pointer" title="Cannot connect to cloud database. Changes saved in offline local storage fallback.">
              <CloudOff className="w-3.5 h-3.5 text-red-400" />
              <span>Offline Mode</span>
            </div>
          )}
        </div>
      </div>

      {/* Main Navigation Tabs */}
      <nav className="flex items-center px-4 overflow-x-auto scrollbar-none bg-slate-950/40">
        {navItems.map(item => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              id={`nav-tab-${item.id}`}
              onClick={() => onTabChange(item.id)}
              className={`flex items-center space-x-2 px-4 py-2.5 text-xs font-medium border-b-2 transition-all whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'border-blue-500 text-blue-400 bg-slate-800/40 font-semibold'
                  : 'border-transparent text-slate-400 hover:text-slate-200 hover:bg-slate-800/20'
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? 'text-blue-400' : 'text-slate-400'}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </header>
  );
};
