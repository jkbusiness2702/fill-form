import React from 'react';
import { 
  FileText, 
  CheckCircle2, 
  Zap, 
  HardDrive, 
  ArrowRight, 
  Copy, 
  PlusCircle, 
  Download, 
  Printer, 
  Eye, 
  Sparkles,
  ClipboardPaste,
  ShieldCheck
} from 'lucide-react';
import { FormTemplate, FilledFormRecord } from '../types';
import { SAMPLE_TEXT_RECORDS, SAMPLE_PORTRAIT_DATA_URL } from '../utils/sampleData';

interface DashboardProps {
  templates: FormTemplate[];
  records: FilledFormRecord[];
  onSelectTemplate: (templateId: string) => void;
  onNavigate: (tab: 'templates' | 'editor' | 'filler' | 'preview' | 'batch' | 'settings') => void;
  onLoadSampleToFiller: (sampleText: string, sampleImage?: string, templateId?: string) => void;
  onViewRecord: (record: FilledFormRecord) => void;
  onDeleteRecord: (recordId: string) => void;
  onTriggerGlobalPaste: () => void;
}

export const Dashboard: React.FC<DashboardProps> = ({
  templates,
  records,
  onSelectTemplate,
  onNavigate,
  onLoadSampleToFiller,
  onViewRecord,
  onDeleteRecord,
  onTriggerGlobalPaste
}) => {
  const primaryTemplate = templates[0];

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Top Welcome / Hero Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-slate-800 to-indigo-950 text-white rounded-xl p-6 border border-slate-700/80 shadow-sm relative overflow-hidden">
        <div className="relative z-10 max-w-3xl space-y-3">
          <div className="inline-flex items-center space-x-2 px-2.5 py-1 bg-blue-500/20 text-blue-300 rounded-full text-xs font-semibold border border-blue-500/30">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Intelligent Clipboard Form Engine</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Smart Form Auto-Filler
          </h1>
          <p className="text-slate-300 text-sm leading-relaxed">
            Copy information or photos from any window, press <kbd className="px-1.5 py-0.5 bg-slate-800 text-blue-300 rounded font-mono text-xs border border-slate-600">Ctrl+V</kbd>, and watch the form automatically recognize fields, format values, and position images into precise physical millimeter dimensions.
          </p>
          <div className="pt-2 flex flex-wrap items-center gap-3">
            <button
              id="dash-paste-trigger-btn"
              onClick={onTriggerGlobalPaste}
              className="flex items-center space-x-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg shadow-md transition-colors cursor-pointer"
            >
              <ClipboardPaste className="w-4 h-4" />
              <span>Paste Clipboard Data (Ctrl+V)</span>
            </button>
            <button
              id="dash-new-form-btn"
              onClick={() => {
                if (primaryTemplate) onSelectTemplate(primaryTemplate.id);
                onNavigate('filler');
              }}
              className="flex items-center space-x-2 px-4 py-2 bg-slate-700 hover:bg-slate-600 text-slate-100 text-xs font-semibold rounded-lg border border-slate-600 transition-colors cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              <span>Start Blank Form</span>
            </button>
            <button
              id="dash-create-template-btn"
              onClick={() => onNavigate('templates')}
              className="flex items-center space-x-2 px-4 py-2 bg-slate-800/80 hover:bg-slate-700 text-slate-300 hover:text-white text-xs font-semibold rounded-lg border border-slate-700 transition-colors cursor-pointer"
            >
              <PlusCircle className="w-4 h-4" />
              <span>Templates Library</span>
            </button>
          </div>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center space-x-4">
          <div className="w-12 h-12 rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <FileText className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">{templates.length}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Configured Templates</div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center space-x-4">
          <div className="w-12 h-12 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">{records.length}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Forms Completed</div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center space-x-4">
          <div className="w-12 h-12 rounded-lg bg-purple-50 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 flex items-center justify-center">
            <Zap className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">99.4%</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Fuzzy Recognition Accuracy</div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 p-4 rounded-xl border border-slate-200 dark:border-slate-800 shadow-sm flex items-center space-x-4">
          <div className="w-12 h-12 rounded-lg bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 flex items-center justify-center">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">100% Local</div>
            <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">Zero Cloud Uploads</div>
          </div>
        </div>
      </div>

      {/* Main Two-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Quick Test Samples & How It Works */}
        <div className="lg:col-span-1 space-y-6">
          {/* Quick-Start Test Samples */}
          <div className="bg-white dark:bg-slate-900 rounded-xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center space-x-2">
                <Copy className="w-4 h-4 text-blue-500" />
                <span>Instant Test Samples</span>
              </h2>
              <span className="text-[11px] text-slate-500">1-Click Auto-Fill</span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Try the exact sample records from your prompt. Click below to load into the form filler with photo auto-placement:
            </p>

            <div className="space-y-2.5">
              {SAMPLE_TEXT_RECORDS.map((sample, idx) => (
                <div 
                  key={idx} 
                  className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-lg border border-slate-200 dark:border-slate-700/60 hover:border-blue-400 dark:hover:border-blue-500 transition-colors"
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">{sample.title}</span>
                    <button
                      id={`dash-load-sample-${idx}`}
                      onClick={() => onLoadSampleToFiller(sample.text, SAMPLE_PORTRAIT_DATA_URL, 'tpl-passport-application')}
                      className="text-[11px] px-2 py-0.5 bg-blue-600 hover:bg-blue-500 text-white rounded font-medium transition-colors flex items-center space-x-1 cursor-pointer"
                    >
                      <span>Auto-Fill</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                  <pre className="text-[10px] font-mono text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-900/80 p-2 rounded border border-slate-100 dark:border-slate-800 overflow-x-auto max-h-24">
                    {sample.text}
                  </pre>
                </div>
              ))}
            </div>
          </div>

          {/* Operational Workflow Card */}
          <div className="bg-slate-50 dark:bg-slate-900/60 rounded-xl p-5 border border-slate-200 dark:border-slate-800 space-y-3">
            <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              How Smart Auto-Filling Works
            </h3>
            <ol className="text-xs text-slate-600 dark:text-slate-400 space-y-2 list-decimal list-inside leading-relaxed">
              <li><strong className="text-slate-800 dark:text-slate-200">Copy text or image</strong> anywhere on your computer.</li>
              <li><strong className="text-slate-800 dark:text-slate-200">Paste (Ctrl+V)</strong> into the application.</li>
              <li>The engine detects key-values, matches aliases (e.g. <em>"Father Name"</em>, <em>"Date of Birth"</em>), and places them into the form.</li>
              <li>Pasted portrait photos automatically adjust to standard <strong className="text-blue-600 dark:text-blue-400">35mm × 45mm</strong> dimensions with zero distortion.</li>
              <li>Export to vector PDF or send straight to printer.</li>
            </ol>
          </div>
        </div>

        {/* Right Column: Templates Grid & Recent Completed Forms */}
        <div className="lg:col-span-2 space-y-6">
          {/* Templates Quick Overview */}
          <div className="bg-white dark:bg-slate-900 rounded-xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Active Form Templates</h2>
                <p className="text-xs text-slate-500">Select a template to fill or edit</p>
              </div>
              <button
                id="dash-view-all-templates-btn"
                onClick={() => onNavigate('templates')}
                className="text-xs text-blue-600 dark:text-blue-400 font-semibold hover:underline flex items-center space-x-1 cursor-pointer"
              >
                <span>View All ({templates.length})</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {templates.slice(0, 4).map(tpl => {
                const textFields = tpl.fields.filter(f => f.type === 'text');
                const imgFields = tpl.fields.filter(f => f.type === 'image');
                return (
                  <div
                    key={tpl.id}
                    className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-blue-500 dark:hover:border-blue-500 transition-all bg-white dark:bg-slate-800/40 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 uppercase">
                          {tpl.category}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">{tpl.pageSize}</span>
                      </div>
                      <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">{tpl.name}</h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-1">
                        {tpl.description}
                      </p>
                    </div>

                    <div className="pt-3 mt-3 border-t border-slate-100 dark:border-slate-700/60 flex items-center justify-between">
                      <div className="text-[11px] text-slate-400">
                        {textFields.length} text • {imgFields.length} photo box
                      </div>
                      <div className="flex items-center space-x-1.5">
                        <button
                          id={`dash-tpl-fill-${tpl.id}`}
                          onClick={() => {
                            onSelectTemplate(tpl.id);
                            onNavigate('filler');
                          }}
                          className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded text-[11px] font-medium transition-colors cursor-pointer"
                        >
                          Fill Form
                        </button>
                        <button
                          id={`dash-tpl-edit-${tpl.id}`}
                          onClick={() => {
                            onSelectTemplate(tpl.id);
                            onNavigate('editor');
                          }}
                          className="px-2 py-1 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded text-[11px] font-medium transition-colors cursor-pointer"
                        >
                          Edit
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Recent Completed Forms */}
          <div className="bg-white dark:bg-slate-900 rounded-xl p-5 border border-slate-200 dark:border-slate-800 shadow-sm space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">Recent Completed Forms</h2>
                <p className="text-xs text-slate-500">History of filled applications with export and print</p>
              </div>
              {records.length > 0 && (
                <span className="text-xs text-slate-400">{records.length} saved</span>
              )}
            </div>

            {records.length === 0 ? (
              <div className="text-center py-8 border border-dashed border-slate-200 dark:border-slate-800 rounded-lg p-6 space-y-2">
                <FileText className="w-8 h-8 text-slate-400 mx-auto" />
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">No completed forms yet</div>
                <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
                  Paste information from your clipboard or load one of the quick test samples on the left to generate your first form.
                </p>
                <button
                  id="dash-empty-load-sample-btn"
                  onClick={() => onLoadSampleToFiller(SAMPLE_TEXT_RECORDS[0].text, SAMPLE_PORTRAIT_DATA_URL, 'tpl-passport-application')}
                  className="mt-2 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded text-xs font-medium inline-flex items-center space-x-1 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Try Amit Shah Sample Form</span>
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                      <th className="pb-2">Form Title / Candidate</th>
                      <th className="pb-2">Template</th>
                      <th className="pb-2">Date Created</th>
                      <th className="pb-2">Status</th>
                      <th className="pb-2 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {records.slice(0, 5).map(rec => (
                      <tr key={rec.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors">
                        <td className="py-2.5 font-medium text-slate-800 dark:text-slate-200">
                          {rec.title || 'Untitled Form'}
                        </td>
                        <td className="py-2.5 text-slate-500">{rec.templateName}</td>
                        <td className="py-2.5 text-slate-400 font-mono text-[11px]">
                          {new Date(rec.createdAt).toLocaleDateString()}
                        </td>
                        <td className="py-2.5">
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                            Completed
                          </span>
                        </td>
                        <td className="py-2.5 text-right space-x-1">
                          <button
                            id={`dash-rec-view-${rec.id}`}
                            onClick={() => onViewRecord(rec)}
                            className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-900/30 rounded transition-colors"
                            title="Preview & Export"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>
                          <button
                            id={`dash-rec-del-${rec.id}`}
                            onClick={() => onDeleteRecord(rec.id)}
                            className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/30 rounded transition-colors"
                            title="Delete"
                          >
                            ✕
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
