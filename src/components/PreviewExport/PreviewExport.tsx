import React, { useState } from 'react';
import { FormTemplate, FilledFormRecord } from '../../types';
import { LiveFormCanvas } from '../FormFiller/LiveFormCanvas';
import { generateFormPdf } from '../../utils/pdfGenerator';
import { 
  Download, 
  Printer, 
  FileImage, 
  FileText, 
  ChevronLeft, 
  Check, 
  Share2, 
  ZoomIn, 
  ZoomOut,
  Calendar,
  Layers
} from 'lucide-react';

interface PreviewExportProps {
  template: FormTemplate;
  record: FilledFormRecord;
  recordsHistory: FilledFormRecord[];
  onSelectRecord: (record: FilledFormRecord) => void;
  onNavigateBack: () => void;
  onPrint: (template: FormTemplate, record: FilledFormRecord) => void;
}

export const PreviewExport: React.FC<PreviewExportProps> = ({
  template,
  record,
  recordsHistory,
  onSelectRecord,
  onNavigateBack,
  onPrint
}) => {
  const [zoom, setZoom] = useState<number>(0.95);
  const [isExportingPdf, setIsExportingPdf] = useState<boolean>(false);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);
  const [includeBg, setIncludeBg] = useState<boolean>(true);

  const handleDownloadPdf = async () => {
    try {
      setIsExportingPdf(true);
      const doc = await generateFormPdf(template, record, { 
        dpi: 300,
        includeTemplateBackground: includeBg,
        includeStaticLabels: true
      });
      const filename = `${record.title.replace(/[^a-zA-Z0-9_-]/g, '_')}_form.pdf`;
      doc.save(filename);
      setExportSuccess('PDF downloaded successfully! Complete form exactly matching fill screen.');
      setTimeout(() => setExportSuccess(null), 3500);
    } catch (e) {
      console.error('PDF export error', e);
      setExportSuccess('Failed to generate PDF. Please try again.');
      setTimeout(() => setExportSuccess(null), 4000);
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleExportPng = () => {
    const paperEl = document.getElementById('live-form-preview-paper');
    if (!paperEl) return;
    setExportSuccess('Preparing high-resolution print download...');
    setTimeout(() => setExportSuccess(null), 3500);
    handleDownloadPdf();
  };

  const handleExportDataJson = () => {
    const dataStr = JSON.stringify(record, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${record.title.replace(/[^a-zA-Z0-9_-]/g, '_')}_data.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="flex flex-col h-[calc(100vh-80px)] overflow-hidden bg-slate-100 dark:bg-slate-950 select-none">
      {/* Top Action Header */}
      <div className="h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-5 flex items-center justify-between z-20 shrink-0">
        <div className="flex items-center space-x-3">
          <button
            onClick={onNavigateBack}
            className="p-1.5 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 rounded hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            title="Back to Form Filler"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-white flex items-center space-x-2">
              <span>{record.title}</span>
              <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 font-mono">
                Exact {template.widthMm} × {template.heightMm} mm
              </span>
            </h1>
            <p className="text-[11px] text-slate-400">
              Template: {template.name} ({template.pageSize})
            </p>
          </div>
        </div>

        {/* Center: Reopen History selector */}
        {recordsHistory.length > 1 && (
          <div className="hidden lg:flex items-center space-x-2 bg-slate-50 dark:bg-slate-800 px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
            <span className="text-[11px] text-slate-400">History:</span>
            <select
              value={record.id}
              onChange={(e) => {
                const found = recordsHistory.find(r => r.id === e.target.value);
                if (found) onSelectRecord(found);
              }}
              className="bg-transparent text-xs text-slate-800 dark:text-slate-200 font-medium focus:outline-none cursor-pointer"
            >
              {recordsHistory.map(r => (
                <option key={r.id} value={r.id} className="bg-slate-800 text-white">
                  {r.title} ({new Date(r.createdAt).toLocaleDateString()})
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Right side export buttons */}
        <div className="flex items-center space-x-2">
          {/* Zoom controls */}
          <div className="hidden md:flex items-center space-x-1 text-slate-600 dark:text-slate-400 mr-2">
            <button
              onClick={() => setZoom(z => Math.max(0.4, Math.round((z - 0.1) * 100) / 100))}
              className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-mono font-bold w-10 text-center">{Math.round(zoom * 100)}%</span>
            <button
              onClick={() => setZoom(z => Math.min(2.0, Math.round((z + 0.1) * 100) / 100))}
              className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>

          <label className="flex items-center space-x-1.5 px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-[11px] cursor-pointer text-slate-700 dark:text-slate-300 select-none">
            <input 
              type="checkbox" 
              checked={includeBg} 
              onChange={(e) => setIncludeBg(e.target.checked)} 
              className="rounded text-blue-600 focus:ring-0" 
            />
            <span>Include Form Colors & Labels</span>
          </label>

          <button
            id="preview-export-json-btn"
            onClick={handleExportDataJson}
            className="hidden sm:flex items-center space-x-1.5 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded text-xs font-medium border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
            title="Download Raw Data JSON"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>JSON</span>
          </button>

          <button
            id="preview-print-btn"
            onClick={() => onPrint(template, record)}
            className="flex items-center space-x-1.5 px-3.5 py-1.5 bg-slate-800 hover:bg-slate-700 active:bg-slate-900 text-slate-100 rounded text-xs font-semibold border border-slate-700 transition-colors shadow-xs cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print Form</span>
          </button>

          <button
            id="preview-download-pdf-btn"
            onClick={handleDownloadPdf}
            disabled={isExportingPdf}
            className="flex items-center space-x-1.5 px-4 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded text-xs font-semibold shadow-md transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isExportingPdf ? 'Generating PDF...' : 'Download PDF'}</span>
          </button>
        </div>
      </div>

      {/* Success banner */}
      {exportSuccess && (
        <div className="bg-emerald-500 text-white text-xs py-1.5 text-center font-semibold">
          {exportSuccess}
        </div>
      )}

      {/* Main Preview Area */}
      <div className="flex-1 overflow-auto p-8 flex items-start justify-center bg-slate-200/90 dark:bg-slate-950/90">
        <LiveFormCanvas
          template={template}
          values={record.values}
          images={record.images}
          zoom={zoom}
          onOpenCropModal={() => {}}
          onUploadImageForField={() => {}}
        />
      </div>
    </div>
  );
};
