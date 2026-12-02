import React, { useState, useEffect } from 'react';
import { 
  Printer, 
  Download, 
  X, 
  CheckCircle2, 
  Info, 
  ZoomIn, 
  ZoomOut, 
  ExternalLink,
  Loader2,
  Sliders,
  Sparkles
} from 'lucide-react';
import { FormTemplate, FilledFormRecord, TextField, ImageField, StaticField } from '../../types';
import { getSegmentedBoxChars, cleanDateOnly } from '../../utils/smartMatcher';
import { 
  triggerNativePrint, 
  buildPrintableHtmlBlobUrl, 
  openBlobUrlInNewTab,
  preloadTemplateAssets,
  getCachedAssetDataUrl
} from '../../utils/printHelper';
import { 
  generateFormPdf, 
  generateAutoPrintPdfBlobUrl,
  printViaPdfIframe, 
  hasPageActiveData 
} from '../../utils/pdfGenerator';

interface PrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  template: FormTemplate;
  record: FilledFormRecord;
  initialPrintStatus?: 'idle' | 'opened' | 'blocked';
}

export const PrintModal: React.FC<PrintModalProps> = ({
  isOpen,
  onClose,
  template,
  record,
  initialPrintStatus = 'idle'
}) => {
  const [zoom, setZoom] = useState<number>(0.65);
  const [activeTab, setActiveTab] = useState<'all' | number>('all');
  const [isPdfPrinting, setIsPdfPrinting] = useState<boolean>(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState<boolean>(false);
  const [printableHtmlUrl, setPrintableHtmlUrl] = useState<string | null>(null);
  const [pdfPrintUrl, setPdfPrintUrl] = useState<string | null>(null);
  const [notification, setNotification] = useState<{
    type: 'success' | 'info' | 'warning' | 'error';
    message: string;
  } | null>(null);

  // Sync notification with initialPrintStatus when modal opens
  useEffect(() => {
    if (!isOpen) {
      setNotification(null);
      return;
    }

    if (initialPrintStatus === 'opened') {
      setNotification({
        type: 'success',
        message: 'System print dialog opened! Remember to enable "Background graphics" in printer options.'
      });
    } else if (initialPrintStatus === 'blocked') {
      setNotification({
        type: 'warning',
        message: 'Preview iframe blocked direct printing. Click "Open Print Window & Print" below to print in a dedicated tab, or download Print-Ready PDF.'
      });
    } else {
      setNotification(null);
    }
  }, [isOpen, initialPrintStatus]);

  // Preload template assets & build self-contained printable HTML Blob URL whenever modal opens
  useEffect(() => {
    if (!isOpen) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      await preloadTemplateAssets(template);
      if (cancelled) return;
      const url = buildPrintableHtmlBlobUrl(template, record);
      setPrintableHtmlUrl(prev => {
        if (prev) setTimeout(() => URL.revokeObjectURL(prev), 30000);
        return url;
      });
    }, 30);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, template, record]);

  // Pre-build 300 DPI auto-print PDF Blob URL in background for instant 1-click PDF tab open
  useEffect(() => {
    if (!isOpen) {
      setPdfPrintUrl(prev => {
        if (prev) setTimeout(() => URL.revokeObjectURL(prev), 30000);
        return null;
      });
      return;
    }

    let cancelled = false;
    generateAutoPrintPdfBlobUrl(template, record)
      .then(url => {
        if (cancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        setPdfPrintUrl(prev => {
          if (prev) setTimeout(() => URL.revokeObjectURL(prev), 30000);
          return url;
        });
      })
      .catch(err => {
        console.warn('Background print PDF pre-build skipped:', err);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, template, record]);

  if (!isOpen) return null;

  const maxPage = Math.max(1, template.pageCount || 1, ...template.fields.map(f => f.pageNumber || 1));
  const pagesList = Array.from({ length: maxPage }, (_, i) => i + 1);
  const activePages = pagesList.filter(p => {
    if (p === 1) return true;
    if (template.pageCount && p <= template.pageCount) return true;
    return hasPageActiveData(p, template, record);
  });

  const displayPages = activeTab === 'all' 
    ? activePages 
    : activePages.filter(p => p === activeTab);

  // 1. Direct System/Browser Print Trigger with honest sandbox detection + fallback
  const handleNativePrint = () => {
    const printed = triggerNativePrint(template);

    if (printed) {
      setNotification({
        type: 'success',
        message: 'System print dialog launched! Remember to enable "Background graphics" in printer options.'
      });
      return;
    }

    // Native window.print() was blocked by iframe sandbox (missing allow-modals).
    // Immediately open the standalone unsandboxed HTML print tab instead.
    const url = printableHtmlUrl || buildPrintableHtmlBlobUrl(template, record);
    if (url) {
      if (!printableHtmlUrl) setPrintableHtmlUrl(url);
      openBlobUrlInNewTab(url);
      setNotification({
        type: 'warning',
        message: 'Embedded preview blocked inline print popup, so a dedicated Print Tab was opened. If blocked by popup blocker, click "Open Print Window & Print" below.'
      });
    } else {
      setNotification({
        type: 'warning',
        message: 'Browser iframe sandbox restricted inline print. Please use "Open Print Window & Print" or "Download Print-Ready PDF" below.'
      });
    }
  };

  // 2. Direct PDF-based Print Trigger (uses prebuilt PDF tab or iframe fallback)
  const handleDirectPdfPrint = async () => {
    try {
      setIsPdfPrinting(true);

      // First try silent PDF iframe if native print isn't sandboxed
      const nativeAllowed = typeof window !== 'undefined' && window.self === window.top;
      if (nativeAllowed) {
        const iframeSuccess = await printViaPdfIframe(template, record);
        if (iframeSuccess) {
          setNotification({
            type: 'success',
            message: '300 DPI PDF sent to browser printer dialog!'
          });
          return;
        }
      }

      // Open 300 DPI autoPrint PDF in a dedicated tab
      const url = pdfPrintUrl || await generateAutoPrintPdfBlobUrl(template, record);
      if (!pdfPrintUrl) setPdfPrintUrl(url);
      openBlobUrlInNewTab(url);
      setNotification({
        type: 'info',
        message: 'Opened 300 DPI Print-Ready PDF in a new tab. Click the Printer icon (or press Ctrl+P) there if print dialog does not open automatically.'
      });
    } catch (e) {
      console.error(e);
      setNotification({
        type: 'error',
        message: 'Could not launch PDF print view. Please use "Download Print-Ready PDF".'
      });
    } finally {
      setIsPdfPrinting(false);
    }
  };

  // 3. Download Print-Ready High-Res PDF
  const handleDownloadPdf = async () => {
    try {
      setIsDownloadingPdf(true);
      setNotification({
        type: 'info',
        message: 'Preparing full-color vector PDF with Gujarati typography...'
      });

      const doc = await generateFormPdf(template, record, {
        dpi: 300,
        includeTemplateBackground: true,
        includeStaticLabels: true
      });

      const safeTitle = (record.title || template.name).replace(/[^a-zA-Z0-9_-]/g, '_');
      doc.save(`${safeTitle}_Print_Ready.pdf`);

      setNotification({
        type: 'success',
        message: 'Print-ready PDF downloaded! Open it and press Ctrl+P to print.'
      });
    } catch (e) {
      console.error(e);
      setNotification({
        type: 'error',
        message: 'Failed to download PDF. Please try again.'
      });
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  return (
    <div 
      role="dialog" 
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200 text-slate-900 dark:text-slate-100"
    >
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl flex flex-col w-full max-w-6xl max-h-[95vh] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/90 shrink-0">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-xl bg-blue-600/10 text-blue-600 dark:text-blue-400 flex items-center justify-center">
              <Printer className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  Print Form
                </h2>
                <span className="px-2 py-0.5 rounded text-[11px] font-mono font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                  {template.pageSize || 'A4'} • {template.widthMm} × {template.heightMm} mm
                </span>
                <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                  {activePages.length} {activePages.length === 1 ? 'Page' : 'Pages'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-md">
                {record.title || template.name}
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title="Close Print Dialog"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Status Notification Banner */}
        {notification && (
          <div className={`px-4 py-2.5 text-xs font-medium flex items-center justify-between border-b ${
            notification.type === 'success' 
              ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900' 
              : notification.type === 'warning'
              ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-900'
              : notification.type === 'error'
              ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-800 dark:text-rose-300 border-rose-200 dark:border-rose-900'
              : 'bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300 border-blue-200 dark:border-blue-900'
          }`}>
            <div className="flex items-center space-x-2">
              {notification.type === 'success' && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
              {notification.type === 'warning' && <Info className="w-4 h-4 text-amber-500 shrink-0" />}
              {notification.type === 'info' && <Info className="w-4 h-4 text-blue-500 shrink-0" />}
              <span>{notification.message}</span>
            </div>
            <button 
              onClick={() => setNotification(null)}
              className="text-xs opacity-60 hover:opacity-100 font-semibold cursor-pointer ml-3"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Content Area */}
        <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
          {/* Left Preview Canvas */}
          <div className="flex-1 bg-slate-100 dark:bg-slate-950/70 p-4 overflow-y-auto flex flex-col items-center">
            {/* Viewport Toolbar */}
            <div className="w-full max-w-2xl mb-3 flex items-center justify-between bg-white dark:bg-slate-900 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs">
              <div className="flex items-center space-x-1">
                <button
                  onClick={() => setActiveTab('all')}
                  className={`px-2.5 py-1 text-xs rounded-lg font-medium transition-colors cursor-pointer ${
                    activeTab === 'all' 
                      ? 'bg-blue-600 text-white' 
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  All Pages ({activePages.length})
                </button>
                {activePages.map(p => (
                  <button
                    key={`page-btn-${p}`}
                    onClick={() => setActiveTab(p)}
                    className={`px-2.5 py-1 text-xs rounded-lg font-medium transition-colors cursor-pointer ${
                      activeTab === p 
                        ? 'bg-blue-600 text-white' 
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    Page {p}
                  </button>
                ))}
              </div>

              {/* Zoom Controls */}
              <div className="flex items-center space-x-1.5 text-xs text-slate-500">
                <button
                  onClick={() => setZoom(z => Math.max(0.4, Math.round((z - 0.1) * 10) / 10))}
                  className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded cursor-pointer"
                  title="Zoom Out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="font-mono w-12 text-center text-slate-700 dark:text-slate-300 font-bold">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  onClick={() => setZoom(z => Math.min(1.2, Math.round((z + 0.1) * 10) / 10))}
                  className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded cursor-pointer"
                  title="Zoom In"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Document Preview Pages */}
            <div className="flex flex-col items-center space-y-6 pb-6">
              {displayPages.map(pageNum => {
                const isPage1 = pageNum === 1;
                const isHalfPageBottom = template.pageLayout === 'half-page-bottom';
                const pageFields = template.fields.filter(f => (f.pageNumber || 1) === pageNum);

                const isGradient = isPage1 && isHalfPageBottom;
                const gradientValue = `linear-gradient(to bottom, #3f4d9b 0%, #3f4d9b 50%, ${template.backgroundColor || '#ffe942'} 50%, ${template.backgroundColor || '#ffe942'} 100%)`;
                const solidBgColor = isPage1
                  ? (template.backgroundColor || '#ffffff')
                  : (template.backgroundColor || '#ffe942');

                const bgImageUrl = (template.pageBackgrounds && template.pageBackgrounds[pageNum])
                  ? `url(${template.pageBackgrounds[pageNum]})`
                  : (isPage1 && template.backgroundImageUrl ? `url(${template.backgroundImageUrl})` : undefined);

                const computedBgImage = bgImageUrl
                  ? (isGradient ? `${bgImageUrl}, ${gradientValue}` : bgImageUrl)
                  : (isGradient ? gradientValue : undefined);

                return (
                  <div key={`preview-sheet-page-${pageNum}`} className="flex flex-col items-center">
                    <div className="text-[11px] font-semibold text-slate-500 mb-1 flex items-center space-x-1.5">
                      <span>Physical Sheet: Page {pageNum}</span>
                      <span className="text-slate-400">•</span>
                      <span>{template.widthMm} × {template.heightMm} mm</span>
                    </div>

                    <div 
                      className="shadow-2xl rounded-sm border border-slate-300 dark:border-slate-700 bg-white relative overflow-hidden"
                      style={{
                        width: `${template.widthMm * 3.7795 * zoom}px`,
                        height: `${template.heightMm * 3.7795 * zoom}px`,
                        backgroundColor: isGradient ? undefined : solidBgColor,
                        backgroundImage: computedBgImage,
                        backgroundSize: '100% 100%',
                        backgroundRepeat: 'no-repeat'
                      }}
                    >
                      {/* Scaled Render Container */}
                      <div
                        style={{
                          width: `${template.widthMm}mm`,
                          height: `${template.heightMm}mm`,
                          transform: `scale(${zoom})`,
                          transformOrigin: 'top left',
                          position: 'relative'
                        }}
                      >
                        {/* Page 2: Page 1-matched Royal Blue (#3f4d9b) 10mm Outer Border, 17mm Middle Divider Line & 10mm Vertical Middle Line */}
                        {pageNum === 2 && (
                          <>
                            <div 
                              style={{
                                position: 'absolute',
                                inset: 0,
                                border: '10mm solid #3f4d9b',
                                boxSizing: 'border-box',
                                pointerEvents: 'none',
                                zIndex: 0
                              }}
                            />
                            <div 
                              style={{
                                position: 'absolute',
                                top: '136.5mm',
                                left: '5mm',
                                right: '5mm',
                                height: '17mm',
                                backgroundColor: '#3f4d9b',
                                pointerEvents: 'none',
                                zIndex: 0
                              }}
                            />
                            <div 
                              style={{
                                position: 'absolute',
                                top: '145mm',
                                left: `${(template.widthMm - 10) / 2}mm`,
                                width: '10mm',
                                height: `${Math.max(0, template.heightMm - 150)}mm`,
                                backgroundColor: '#3f4d9b',
                                pointerEvents: 'none',
                                zIndex: 0
                              }}
                            />
                          </>
                        )}

                        {/* Page 1 dashed fold line */}
                        {isPage1 && isHalfPageBottom && (
                          <div 
                            style={{
                              position: 'absolute',
                              left: 0,
                              right: 0,
                              top: '50%',
                              borderTop: '0.4mm dashed #d97706',
                              pointerEvents: 'none',
                              zIndex: 10
                            }}
                          />
                        )}

                        {/* Fields */}
                        {pageFields.map(field => {
                          const leftMm = field.x;
                          const topMm = field.y;
                          const widthMm = field.width;
                          const heightMm = field.height;

                          // Static Text
                          if (field.type === 'static-text') {
                            const sf = field as StaticField;
                            const usePreLine = sf.content.includes('\n');
                            return (
                              <div
                                key={sf.id}
                                style={{
                                  position: 'absolute',
                                  left: `${leftMm}mm`,
                                  top: `${topMm}mm`,
                                  width: `${widthMm}mm`,
                                  height: `${heightMm}mm`,
                                  fontFamily: sf.fontFamily || 'Helvetica, Arial, sans-serif',
                                  fontSize: `${(sf.fontSizePt || 11) * 1.1}px`,
                                  fontWeight: sf.fontWeight || 'normal',
                                  color: sf.fontColor || '#0f172a',
                                  backgroundColor: sf.backgroundColor || undefined,
                                  borderRadius: sf.borderRadiusMm ? `${sf.borderRadiusMm}mm` : undefined,
                                  border: sf.border || undefined,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: sf.textAlign === 'center' ? 'center' : sf.textAlign === 'right' ? 'flex-end' : 'flex-start',
                                  transform: sf.rotation ? `rotate(${sf.rotation}deg)` : undefined,
                                  transformOrigin: 'center center',
                                  overflow: 'hidden'
                                }}
                              >
                                <span
                                  style={{
                                    width: '100%',
                                    textAlign: sf.textAlign || 'left',
                                    whiteSpace: usePreLine ? 'pre-line' : 'nowrap'
                                  }}
                                >
                                  {sf.content}
                                </span>
                              </div>
                            );
                          }

                          // Static Image
                          if (field.type === 'static-image') {
                            const sif = field as StaticField;
                            const resolvedImgSrc = sif.imageUrl
                              ? (getCachedAssetDataUrl(sif.imageUrl) || sif.imageUrl)
                              : undefined;
                            return (
                              <div
                                key={sif.id}
                                style={{
                                  position: 'absolute',
                                  left: `${leftMm}mm`,
                                  top: `${topMm}mm`,
                                  width: `${widthMm}mm`,
                                  height: `${heightMm}mm`,
                                  overflow: 'hidden'
                                }}
                              >
                                {resolvedImgSrc && (
                                  <img
                                    src={resolvedImgSrc}
                                    alt={sif.name}
                                    style={{
                                      width: '100%',
                                      height: '100%',
                                      objectFit: sif.fitMode || 'contain',
                                      display: 'block'
                                    }}
                                  />
                                )}
                              </div>
                            );
                          }

                          // Divider
                          if (field.type === 'divider') {
                            const df = field as StaticField;
                            const isVertical = df.height > df.width;
                            const thicknessMm = df.dividerThicknessMm || 0.4;
                            return (
                              <div
                                key={df.id}
                                style={{
                                  position: 'absolute',
                                  left: `${leftMm}mm`,
                                  top: `${topMm}mm`,
                                  width: `${widthMm}mm`,
                                  height: `${heightMm}mm`,
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center'
                                }}
                              >
                                <div 
                                  style={{
                                    width: isVertical ? `${thicknessMm}mm` : '100%',
                                    height: isVertical ? '100%' : `${thicknessMm}mm`,
                                    backgroundColor: df.dividerColor || '#1e3a8a'
                                  }}
                                />
                              </div>
                            );
                          }

                          // Text & Data
                          if (field.type === 'text') {
                            const tf = field as TextField;
                            let rawVal = record.values[tf.id] !== undefined ? record.values[tf.id] : (tf.defaultValue || '');

                            if ((tf.id === 'jc-val-number' || tf.id === 'jc-val-digits') && 
                                (rawVal.toLowerCase().includes('household') || rawVal.toLowerCase().includes('head') || !/\d/.test(rawVal))) {
                              rawVal = tf.defaultValue || 'GJ-22-007-017-001/123';
                            }

                            if (tf.id === 'jc-val-date' && rawVal) {
                              const clean = cleanDateOnly(rawVal);
                              if (clean) rawVal = clean;
                            }

                            if (tf.transform === 'uppercase') rawVal = rawVal.toUpperCase();
                            else if (tf.transform === 'lowercase') rawVal = rawVal.toLowerCase();
                            else if (tf.transform === 'capitalize') {
                              rawVal = rawVal.replace(/\b\w/g, l => l.toUpperCase());
                            }

                            // Segmented Boxes
                            if (tf.borderStyle === 'segmented-boxes' && tf.boxGroups && tf.boxGroups.length > 0) {
                              const rawBoxVal = (tf.id === 'jc-val-digits' ? (record.values['jc-val-number'] || rawVal) : rawVal) || '';
                              const effectiveGroups =
                                tf.boxGroups.length === 2 && tf.boxGroups[0] === 11 && tf.boxGroups[1] === 4
                                  ? [13, 4]
                                  : tf.boxGroups;

                              const boxChars = getSegmentedBoxChars(rawBoxVal, effectiveGroups);
                              let globalCharIdx = 0;
                              const groupGapMm = tf.boxGapMm || 6;

                              return (
                                <div
                                  key={tf.id}
                                  style={{
                                    position: 'absolute',
                                    left: `${leftMm}mm`,
                                    top: `${topMm}mm`,
                                    width: `${widthMm}mm`,
                                    height: `${heightMm}mm`,
                                    display: 'flex',
                                    alignItems: 'center'
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: `${groupGapMm}mm` }}>
                                    {effectiveGroups.map((groupCount, gIdx) => (
                                      <div key={`box-group-${gIdx}`} style={{ display: 'flex', alignItems: 'center' }}>
                                        {Array.from({ length: groupCount }).map((_, bIdx) => {
                                          const char = boxChars[globalCharIdx++] || '';
                                          return (
                                            <div
                                              key={`box-cell-${gIdx}-${bIdx}`}
                                              style={{
                                                width: '6.2mm',
                                                height: `${heightMm}mm`,
                                                backgroundColor: 'rgba(255, 255, 255, 0.95)',
                                                border: '1px solid #0f172a',
                                                marginLeft: bIdx > 0 ? '-1px' : 0,
                                                display: 'flex',
                                                alignItems: 'center',
                                                justifyContent: 'center',
                                                fontFamily: "'JetBrains Mono', Courier, monospace",
                                                fontSize: `${(tf.fontSizePt || 10.5) * 1.1}px`,
                                                fontWeight: 'bold',
                                                color: tf.fontColor || '#0f172a',
                                                boxSizing: 'border-box'
                                              }}
                                            >
                                              <span>{char}</span>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              );
                            }

                            // Checkbox Field
                            const isCheckbox = tf.id.includes('chk') || 
                              (tf.width <= 7 && tf.height <= 7 && tf.borderStyle === 'box') || 
                              tf.name.toLowerCase().includes('checkbox');
                            const isChecked = rawVal === '✓' || rawVal === 'true' || rawVal === 'yes' || rawVal === '1';

                            if (isCheckbox) {
                              return (
                                <div
                                  key={tf.id}
                                  style={{
                                    position: 'absolute',
                                    left: `${leftMm}mm`,
                                    top: `${topMm}mm`,
                                    width: `${widthMm}mm`,
                                    height: `${heightMm}mm`,
                                    border: '1px solid #0f172a',
                                    borderRadius: '2px',
                                    backgroundColor: '#ffffff',
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    boxSizing: 'border-box'
                                  }}
                                >
                                  {isChecked && (
                                    <svg 
                                      style={{ width: '100%', height: '100%', padding: '1px', color: '#002570' }} 
                                      viewBox="0 0 24 24" 
                                      fill="none" 
                                      stroke="currentColor" 
                                      strokeWidth="4" 
                                      strokeLinecap="round" 
                                      strokeLinejoin="round"
                                    >
                                      <polyline points="20 6 9 17 4 12" />
                                    </svg>
                                  )}
                                </div>
                              );
                            }

                            // Standard Text Field
                            const displayVal = rawVal ? `${tf.prefix || ''}${rawVal}${tf.suffix || ''}` : '';
                            let effectiveFontSizePt = tf.fontSizePt || 11;
                            if (!tf.wrapText && displayVal && tf.width > 0) {
                              const approxCharWidthMm = effectiveFontSizePt * 0.20;
                              const textWidthMm = displayVal.length * approxCharWidthMm;
                              if (textWidthMm > tf.width - 2) {
                                const scale = (tf.width - 2) / textWidthMm;
                                effectiveFontSizePt = Math.max(7.5, Math.round(effectiveFontSizePt * scale * 10) / 10);
                              }
                            }

                            const borderCss = tf.borderStyle === 'box'
                              ? '1px solid rgba(51, 65, 85, 0.8)'
                              : tf.borderStyle === 'dotted-box'
                              ? '1px dotted #94a3b8'
                              : tf.borderStyle === 'bottom-line'
                              ? '1px solid #334155'
                              : undefined;

                            return (
                              <div
                                key={tf.id}
                                style={{
                                  position: 'absolute',
                                  left: `${leftMm}mm`,
                                  top: `${topMm}mm`,
                                  width: `${widthMm}mm`,
                                  height: `${heightMm}mm`,
                                  border: tf.borderStyle === 'bottom-line' ? undefined : borderCss,
                                  borderBottom: tf.borderStyle === 'bottom-line' ? borderCss : undefined,
                                  display: 'flex',
                                  flexDirection: 'column',
                                  justifyContent: 'center',
                                  paddingLeft: '4px',
                                  paddingRight: '4px',
                                  boxSizing: 'border-box'
                                }}
                              >
                                <div
                                  style={{
                                    width: '100%',
                                    fontFamily: tf.fontFamily || 'Helvetica, Arial, sans-serif',
                                    fontSize: `${effectiveFontSizePt * 1.1}px`,
                                    fontWeight: tf.fontWeight || 'normal',
                                    color: tf.fontColor || '#0f172a',
                                    textAlign: tf.textAlign || 'left',
                                    whiteSpace: tf.wrapText ? 'normal' : 'nowrap',
                                    wordBreak: tf.wrapText ? 'break-word' : 'normal',
                                    overflow: tf.wrapText ? 'hidden' : 'visible'
                                  }}
                                >
                                  {displayVal}
                                </div>
                              </div>
                            );
                          }

                          // Image Field
                          if (field.type === 'image') {
                            const imgField = field as ImageField;
                            const cropData = record.images[imgField.id] || 
                              (imgField.id === 'jc-p1-photo-head' ? (record.images['jc-p2-photo-head'] || record.images['jc-img-photo']) : undefined) ||
                              (imgField.id === 'jc-p2-photo-head' ? (record.images['jc-p1-photo-head'] || record.images['jc-img-photo']) : undefined);
                            const hasImage = !!cropData?.dataUrl;

                            const borderStyleCss = imgField.borderStyle === 'dashed'
                              ? '1px dashed #64748b'
                              : imgField.borderStyle === 'solid'
                              ? '1px solid #1e293b'
                              : undefined;

                            return (
                              <div
                                key={imgField.id}
                                style={{
                                  position: 'absolute',
                                  left: `${leftMm}mm`,
                                  top: `${topMm}mm`,
                                  width: `${widthMm}mm`,
                                  height: `${heightMm}mm`,
                                  border: borderStyleCss,
                                  boxSizing: 'border-box',
                                  backgroundColor: hasImage ? 'transparent' : (pageNum === 2 ? 'rgba(255, 255, 255, 0.3)' : '#f8fafc'),
                                  overflow: 'hidden'
                                }}
                              >
                                {hasImage && (
                                  <img
                                    src={cropData.dataUrl}
                                    alt={imgField.name}
                                    style={{
                                      width: '100%',
                                      height: '100%',
                                      objectFit: cropData.fitMode === 'fill' ? 'fill' : cropData.fitMode === 'fit' ? 'contain' : 'cover',
                                      transform: (cropData.zoom && cropData.zoom !== 1) || cropData.panX || cropData.panY || cropData.rotation
                                        ? `scale(${cropData.zoom || 1}) translate(${cropData.panX || 0}%, ${cropData.panY || 0}%) rotate(${cropData.rotation || 0}deg)`
                                        : undefined
                                    }}
                                  />
                                )}
                              </div>
                            );
                          }

                          return null;
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Action & Printer Settings Panel */}
          <div className="w-full md:w-80 bg-white dark:bg-slate-900 border-t md:border-t-0 md:border-l border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between shrink-0 space-y-5 overflow-y-auto">
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                Print Actions
              </h3>

              {/* Dedicated Unsandboxed Print Tab Link (Guaranteed inside iframes) */}
              {printableHtmlUrl && (
                <a
                  id="modal-open-print-tab-link"
                  href={printableHtmlUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full flex items-center justify-center space-x-2 py-3 px-4 bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white rounded-xl text-sm font-semibold shadow-md hover:shadow-lg transition-all cursor-pointer"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>Open Print Window & Print</span>
                </a>
              )}

              {/* Direct Browser/System Print Button */}
              <button
                id="modal-primary-print-btn"
                onClick={handleNativePrint}
                className={`w-full flex items-center justify-center space-x-2 py-2.5 px-4 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                  printableHtmlUrl
                    ? 'bg-slate-800 hover:bg-slate-700 active:bg-slate-900 text-slate-100 border border-slate-700'
                    : 'bg-blue-600 hover:bg-blue-500 active:bg-blue-700 text-white shadow-md'
                }`}
              >
                <Printer className="w-4 h-4" />
                <span>Print Directly (System Dialog)</span>
              </button>

              {/* Direct PDF Viewer Print Button */}
              {pdfPrintUrl ? (
                <a
                  id="modal-direct-pdf-print-link"
                  href={pdfPrintUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full flex items-center justify-center space-x-2 py-2.5 px-4 bg-slate-800 hover:bg-slate-700 active:bg-slate-900 text-slate-100 rounded-xl text-xs font-semibold border border-slate-700 transition-colors shadow-xs cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-amber-400" />
                  <span>Open Print-Ready PDF (300 DPI)</span>
                </a>
              ) : (
                <button
                  id="modal-direct-pdf-print-btn"
                  onClick={handleDirectPdfPrint}
                  disabled={isPdfPrinting}
                  className="w-full flex items-center justify-center space-x-2 py-2.5 px-4 bg-slate-800 hover:bg-slate-700 active:bg-slate-900 text-slate-100 rounded-xl text-xs font-semibold border border-slate-700 transition-colors shadow-xs cursor-pointer disabled:opacity-50"
                >
                  {isPdfPrinting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                      <span>Preparing 300 DPI PDF...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4 text-amber-400" />
                      <span>Open Print-Ready PDF (300 DPI)</span>
                    </>
                  )}
                </button>
              )}

              {/* Download Print-Ready PDF */}
              <button
                id="modal-download-pdf-btn"
                onClick={handleDownloadPdf}
                disabled={isDownloadingPdf}
                className="w-full flex items-center justify-center space-x-2 py-2.5 px-4 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer disabled:opacity-50"
              >
                {isDownloadingPdf ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                    <span>Generating PDF...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4 text-emerald-500" />
                    <span>Download Print-Ready PDF</span>
                  </>
                )}
              </button>

              {/* Optimal Printer Settings Guide */}
              <div className="pt-2">
                <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3 border border-slate-200 dark:border-slate-700/60 space-y-2 text-xs">
                  <div className="flex items-center space-x-1.5 font-bold text-slate-800 dark:text-slate-200 text-[11px]">
                    <Sliders className="w-3.5 h-3.5 text-blue-500" />
                    <span>Recommended Printer Settings</span>
                  </div>
                  <ul className="space-y-1.5 text-[11px] text-slate-600 dark:text-slate-400">
                    <li className="flex items-start space-x-1.5">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">📄 Paper:</span>
                      <span>A4 (210 × 297 mm) Portrait</span>
                    </li>
                    <li className="flex items-start space-x-1.5">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">🎨 Color:</span>
                      <span>Turn <strong>ON "Background graphics"</strong> to print the yellow card background</span>
                    </li>
                    <li className="flex items-start space-x-1.5">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">📏 Margins:</span>
                      <span>Set to <strong>None</strong> or <strong>Default</strong></span>
                    </li>
                    <li className="flex items-start space-x-1.5">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">📐 Scale:</span>
                      <span>100% (Default)</span>
                    </li>
                  </ul>
                </div>
              </div>
            </div>

            {/* Bottom Form Summary */}
            <div className="text-[11px] text-slate-400 dark:text-slate-500 pt-3 border-t border-slate-100 dark:border-slate-800">
              <div className="flex items-center justify-between mb-1">
                <span>Active Template:</span>
                <span className="font-semibold text-slate-700 dark:text-slate-300">{template.name}</span>
              </div>
              <div className="flex items-center justify-between">
                <span>Filled Fields:</span>
                <span className="font-mono text-emerald-600 dark:text-emerald-400 font-bold">
                  {Object.keys(record.values).length} values
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
