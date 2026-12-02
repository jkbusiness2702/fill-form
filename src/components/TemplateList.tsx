import React, { useState } from 'react';
import { 
  Plus, 
  Copy, 
  Trash2, 
  Edit3, 
  ClipboardCheck, 
  Upload, 
  Download, 
  Search, 
  FileText,
  Sliders,
  Check
} from 'lucide-react';
import { FormTemplate, PageSize } from '../types';
import { PAGE_SIZES_MM } from '../utils/units';

interface TemplateListProps {
  templates: FormTemplate[];
  onSelectTemplate: (id: string) => void;
  onCreateTemplate: (template: Partial<FormTemplate>) => void;
  onDuplicateTemplate: (id: string) => void;
  onDeleteTemplate: (id: string) => void;
  onNavigate: (tab: 'editor' | 'filler') => void;
  onImportTemplateJson: (jsonString: string) => void;
}

export const TemplateList: React.FC<TemplateListProps> = ({
  templates,
  onSelectTemplate,
  onCreateTemplate,
  onDuplicateTemplate,
  onDeleteTemplate,
  onNavigate,
  onImportTemplateJson
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [showNewModal, setShowNewModal] = useState(false);
  const [newTplName, setNewTplName] = useState('New Custom Form Template');
  const [newTplSize, setNewTplSize] = useState<PageSize>('A4');
  const [newTplCategory, setNewTplCategory] = useState<FormTemplate['category']>('Custom');

  const filtered = templates.filter(t => {
    const matchesSearch = t.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      t.description.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCat = categoryFilter === 'all' || t.category === categoryFilter;
    return matchesSearch && matchesCat;
  });

  const handleExportTemplate = (tpl: FormTemplate) => {
    const jsonStr = JSON.stringify(tpl, null, 2);
    const blob = new Blob([jsonStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tpl.name.toLowerCase().replace(/\s+/g, '_')}_template.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = reader.result as string;
        onImportTemplateJson(text);
      } catch (err) {
        console.warn('Invalid template JSON file', err);
      }
    };
    reader.readAsText(file);
  };

  const handleCreateConfirm = () => {
    const sizeSpec = PAGE_SIZES_MM[newTplSize];
    onCreateTemplate({
      name: newTplName || 'Untitled Template',
      category: newTplCategory,
      description: `Created on ${new Date().toLocaleDateString()}`,
      pageSize: newTplSize,
      orientation: 'portrait',
      widthMm: sizeSpec.width,
      heightMm: sizeSpec.height,
      backgroundColor: '#ffffff',
      fields: []
    });
    setShowNewModal(false);
  };

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white">Form Templates Library</h1>
          <p className="text-xs text-slate-500">Configure, customize, or create forms with exact millimeter dimensions</p>
        </div>

        <div className="flex items-center space-x-2">
          <label 
            htmlFor="import-tpl-file"
            className="flex items-center space-x-1.5 px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import JSON</span>
            <input 
              type="file" 
              id="import-tpl-file" 
              accept=".json" 
              className="hidden" 
              onChange={handleImportFile} 
            />
          </label>

          <button
            id="tpl-create-new-btn"
            onClick={() => setShowNewModal(true)}
            className="flex items-center space-x-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold rounded-lg shadow-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Template</span>
          </button>
        </div>
      </div>

      {/* Filters and search */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            id="tpl-search-input"
            type="text"
            placeholder="Search templates by name or field..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>

        <div className="flex items-center space-x-2 w-full sm:w-auto overflow-x-auto">
          {['all', 'Government & ID', 'Employment', 'Education', 'Custom'].map(cat => (
            <button
              key={cat}
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {cat === 'all' ? 'All Categories' : cat}
            </button>
          ))}
        </div>
      </div>

      {/* Templates Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filtered.map(tpl => {
          const textFields = tpl.fields.filter(f => f.type === 'text');
          const imgFields = tpl.fields.filter(f => f.type === 'image');
          const staticFields = tpl.fields.filter(f => f.type === 'static-text' || f.type === 'divider');

          return (
            <div
              key={tpl.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 shadow-xs hover:shadow-md transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 uppercase tracking-wide">
                    {tpl.category}
                  </span>
                  <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                    {tpl.pageSize} • {tpl.widthMm}×{tpl.heightMm}mm
                  </span>
                </div>

                <h3 className="text-sm font-bold text-slate-900 dark:text-white">{tpl.name}</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 line-clamp-2">
                  {tpl.description}
                </p>

                {/* Field breakdown tags */}
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex flex-wrap gap-1.5">
                  <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                    {textFields.length} Text Fields
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 font-medium">
                    {imgFields.length} Photo Box{imgFields.length !== 1 ? 'es' : ''}
                  </span>
                  <span className="text-[10px] px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                    {staticFields.length} Static
                  </span>
                </div>

                {/* Preview sample field names */}
                <div className="mt-3 text-[11px] text-slate-400 font-mono line-clamp-1">
                  Fields: {textFields.slice(0, 4).map(f => f.name).join(', ')}...
                </div>
              </div>

              {/* Bottom Actions */}
              <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
                <div className="flex items-center space-x-1">
                  <button
                    id={`tpl-dup-${tpl.id}`}
                    onClick={() => onDuplicateTemplate(tpl.id)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    title="Duplicate Template"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    id={`tpl-export-${tpl.id}`}
                    onClick={() => handleExportTemplate(tpl)}
                    className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    title="Export Template JSON"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </button>
                  {templates.length > 1 && (
                    <button
                      id={`tpl-del-${tpl.id}`}
                      onClick={() => {
                        if (confirm(`Delete template "${tpl.name}"?`)) {
                          onDeleteTemplate(tpl.id);
                        }
                      }}
                      className="p-1.5 text-slate-400 hover:text-red-500 rounded hover:bg-red-50 dark:hover:bg-red-900/30 transition-colors"
                      title="Delete Template"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center space-x-1.5">
                  <button
                    id={`tpl-open-editor-${tpl.id}`}
                    onClick={() => {
                      onSelectTemplate(tpl.id);
                      onNavigate('editor');
                    }}
                    className="px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded text-xs font-semibold flex items-center space-x-1 transition-colors cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Editor</span>
                  </button>
                  <button
                    id={`tpl-open-fill-${tpl.id}`}
                    onClick={() => {
                      onSelectTemplate(tpl.id);
                      onNavigate('filler');
                    }}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded text-xs font-semibold flex items-center space-x-1 transition-colors shadow-xs cursor-pointer"
                  >
                    <ClipboardCheck className="w-3 h-3" />
                    <span>Fill Form</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* New Template Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4">
            <h2 className="text-base font-bold text-slate-900 dark:text-white">Create New Form Template</h2>
            
            <div className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  Template Name
                </label>
                <input
                  type="text"
                  value={newTplName}
                  onChange={(e) => setNewTplName(e.target.value)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  Page Standard Dimensions
                </label>
                <select
                  value={newTplSize}
                  onChange={(e) => setNewTplSize(e.target.value as PageSize)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="A4">A4 (210 × 297 mm) - Standard Form</option>
                  <option value="Letter">US Letter (8.5 × 11 in)</option>
                  <option value="Legal">US Legal (8.5 × 14 in)</option>
                  <option value="ID-1">ID-1 Card (85.6 × 54 mm) - Pocket Card</option>
                </select>
              </div>

              <div>
                <label className="block text-slate-700 dark:text-slate-300 font-semibold mb-1">
                  Category
                </label>
                <select
                  value={newTplCategory}
                  onChange={(e) => setNewTplCategory(e.target.value as any)}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="Government & ID">Government & ID</option>
                  <option value="Employment">Employment</option>
                  <option value="Education">Education</option>
                  <option value="Banking & KYC">Banking & KYC</option>
                  <option value="Custom">Custom</option>
                </select>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex justify-end space-x-2">
              <button
                onClick={() => setShowNewModal(false)}
                className="px-3 py-1.5 text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                Cancel
              </button>
              <button
                id="tpl-create-submit-btn"
                onClick={handleCreateConfirm}
                className="px-4 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded text-xs font-semibold shadow-xs"
              >
                Create Template
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
