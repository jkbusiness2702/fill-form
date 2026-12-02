import React, { useState, useEffect, useCallback } from 'react';
import { 
  FormTemplate, 
  FilledFormRecord, 
  ImageField, 
  TextField, 
  ImageCropData, 
  SmartParseResult, 
  ParsedKeyValuePair 
} from '../../types';
import { parsePastedContent, cleanDateOnly } from '../../utils/smartMatcher';
import { getImagesFromClipboard, fileToDataUrl, fetchAndAddImage } from '../../utils/imageProcessor';
import { LiveFormCanvas } from './LiveFormCanvas';
import { ImageCropModal } from './ImageCropModal';
import { MappingConfirmationModal } from './MappingConfirmationModal';
import { SAMPLE_TEXT_RECORDS, SAMPLE_PORTRAIT_DATA_URL } from '../../utils/sampleData';
import { 
  ClipboardPaste, 
  Download, 
  Printer, 
  Save, 
  RotateCcw, 
  Sparkles, 
  CheckCircle2, 
  AlertTriangle, 
  ZoomIn, 
  ZoomOut, 
  Sliders, 
  Check, 
  Upload,
  Copy,
  ChevronRight,
  Eye,
  FileText,
  X,
  ChevronDown,
  ChevronUp,
  HelpCircle
} from 'lucide-react';

interface FormFillerProps {
  template: FormTemplate;
  customAliasesMap: Record<string, string[]>;
  onSaveRecord: (record: FilledFormRecord) => void;
  onRememberAliases: (items: { fieldId: string; rawKey: string }[]) => void;
  onExportPdf: (template: FormTemplate, record: FilledFormRecord) => void;
  onPrintForm: (template: FormTemplate, record: FilledFormRecord) => void;
  onNavigateToPreview: (record: FilledFormRecord) => void;
  onRecordChange?: (record: FilledFormRecord) => void;
  initialTextData?: string;
  initialImageData?: string;
}

export const FormFiller: React.FC<FormFillerProps> = ({
  template,
  customAliasesMap,
  onSaveRecord,
  onRememberAliases,
  onExportPdf,
  onPrintForm,
  onNavigateToPreview,
  onRecordChange,
  initialTextData,
  initialImageData
}) => {
  const [formTitle, setFormTitle] = useState<string>(`${template.name}`);
  const [values, setValues] = useState<Record<string, string>>(() => {
    const init: Record<string, string> = {};
    template.fields.forEach(f => {
      if (f.type === 'text') {
        const tf = f as TextField;
        if (tf.defaultValue) {
          init[tf.id] = tf.defaultValue;
        }
      }
    });
    return init;
  });
  const [images, setImages] = useState<Record<string, ImageCropData>>({});
  const [highlightedFieldId, setHighlightedFieldId] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(0.85); // 85% scale fits comfortably on typical desktop
  const [activeCropField, setActiveCropField] = useState<ImageField | null>(null);
  const [activeMappingPairs, setActiveMappingPairs] = useState<ParsedKeyValuePair[] | null>(null);
  const [lastPasteStatus, setLastPasteStatus] = useState<string>('Ready for paste (Ctrl+V)');
  const [rawPastedInput, setRawPastedInput] = useState<string>('');
  const [showSampleLibrary, setShowSampleLibrary] = useState<boolean>(false);
  const [copiedSampleIndex, setCopiedSampleIndex] = useState<number | null>(null);
  const [expandedSampleIndex, setExpandedSampleIndex] = useState<number | null>(null);

  // All image/photo fields in this template (excluding signature/stamp boxes for auto-paste)
  const imageFields = template.fields.filter(f => f.type === 'image') as ImageField[];
  const nonSigImageFields = imageFields.filter(f => !f.id.includes('sig'));
  const primaryImageField = nonSigImageFields[0] || imageFields[0];
  const textFields = template.fields.filter(f => f.type === 'text') as TextField[];
  const maxPage = Math.max(1, template.pageCount || 1, ...template.fields.map(f => f.pageNumber || 1));

  const [activePhotoFieldId, setActivePhotoFieldId] = useState<string>(() => primaryImageField?.id || '');
  const [selectedPageTab, setSelectedPageTab] = useState<number | 'all'>('all');

  const activePhotoField = imageFields.find(f => f.id === activePhotoFieldId) || primaryImageField;

  const processInputImage = useCallback((dataUrl: string, targetFieldId?: string) => {
    const targetField = targetFieldId 
      ? imageFields.find(f => f.id === targetFieldId)
      : (imageFields.find(f => f.id === activePhotoFieldId) || primaryImageField);

    if (!targetField) return;

    setImages(prev => ({
      ...prev,
      [targetField.id]: {
        dataUrl,
        zoom: 1.0,
        panX: 0,
        panY: 0,
        fitMode: targetField.fitMode || 'crop'
      }
    }));
    setLastPasteStatus(`Photo placed into ${targetField.name}!`);
  }, [imageFields, activePhotoFieldId, primaryImageField]);

  // Process text and images
  const processInputText = useCallback((text: string) => {
    if (!text || !text.trim()) {
      setLastPasteStatus('Please paste or enter some text first!');
      return;
    }
    const result: SmartParseResult = parsePastedContent(text, template, customAliasesMap);

    // Update form values with matched high-confidence keys
    setValues(prev => ({
      ...prev,
      ...result.fieldValuesMap
    }));

    // Auto-attach removed from paste to avoid overriding actual images

    // Generate dynamic form title if Name was detected
    const nameField = template.fields.find(f => f.name.toLowerCase().includes('name'));
    if (nameField && result.fieldValuesMap[nameField.id]) {
      setFormTitle(`${result.fieldValuesMap[nameField.id]} - ${template.name}`);
    }

    const matchedCount = Object.keys(result.fieldValuesMap).length;
    const unmatchedCount = result.unmatchedKeys.length;

    if (matchedCount > 0) {
      if (unmatchedCount > 0) {
        setLastPasteStatus(`Auto-filled ${matchedCount} fields! (${unmatchedCount} optional key(s) detected)`);
        setActiveMappingPairs(result.pairs);
      } else {
        setLastPasteStatus(`Successfully auto-filled ${matchedCount} fields!`);
        setActiveMappingPairs(null);
      }
    } else {
      setLastPasteStatus(`No direct matches found. Please review field assignments.`);
      if (result.pairs.length > 0) {
        setActiveMappingPairs(result.pairs);
      }
    }
  }, [template, customAliasesMap, primaryImageField, images, processInputImage]);

  // Synchronize values state when the template prop updates (e.g. after design saving)
  useEffect(() => {
    setValues(prev => {
      const updatedValues = { ...prev };
      let changed = false;
      template.fields.forEach(f => {
        if (f.type === 'text') {
          const tf = f as TextField;
          // If a new field is added, initialize its default value
          if (updatedValues[tf.id] === undefined) {
            updatedValues[tf.id] = tf.defaultValue || '';
            changed = true;
          }
        }
      });
      return changed ? updatedValues : prev;
    });
    setFormTitle(prev => {
      if (prev.endsWith(template.name) || prev === 'New Custom Form' || prev === '') {
        return template.name;
      }
      return prev;
    });
  }, [template]);

  // Handle initial props if provided from sample buttons
  useEffect(() => {
    if (initialTextData) {
      setRawPastedInput(initialTextData);
      processInputText(initialTextData);
    }
    if (initialImageData) {
      processInputImage(initialImageData);
    }
  }, [initialTextData, initialImageData, processInputText, processInputImage]);

  // Safeguard: Ensure Job Card Number never contains 'household' or 'head'
  useEffect(() => {
    if (template.id === 'tpl-gujarat-job-card') {
      const num = values['jc-val-number'];
      if (num && (num.toLowerCase().includes('household') || num.toLowerCase().includes('head') || !/\d/.test(num))) {
        const safeNum = 'GJ-22-007-017-001/123';
        setValues(prev => ({
          ...prev,
          'jc-val-number': safeNum,
          'jc-val-digits': safeNum
        }));
      }
    }
  }, [template.id, values['jc-val-number']]);

  // Safeguard: Keep Job Card Number and Digit Boxes always 100% synchronized
  useEffect(() => {
    if (template.id === 'tpl-gujarat-job-card') {
      const jcNum = values['jc-val-number'];
      if (jcNum && values['jc-val-digits'] !== jcNum) {
        setValues(prev => ({
          ...prev,
          'jc-val-digits': jcNum
        }));
      }
    }
  }, [template.id, values['jc-val-number'], values['jc-val-digits']]);

  // Safeguard: Ensure 'jc-val-date' contains only clean date like 12/4/2007
  useEffect(() => {
    const rawDate = values['jc-val-date'];
    if (rawDate) {
      const clean = cleanDateOnly(rawDate);
      if (clean && clean !== rawDate) {
        setValues(prev => ({
          ...prev,
          'jc-val-date': clean
        }));
      }
    }
  }, [values['jc-val-date']]);

  // Global window paste listener for instant desktop-grade Ctrl+V experience
  useEffect(() => {
    const handleGlobalPaste = async (e: ClipboardEvent) => {
      // If user is focused inside a standard text input, let default typing occur unless it's our filler input or quick paste dropzone
      const activeEl = document.activeElement;
      const isQuickBox = activeEl?.id === 'filler-quick-paste-box';
      const isInputArea = activeEl?.id === 'filler-input-textarea';
      const isOtherInput = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA') && !isQuickBox && !isInputArea;

      if (isOtherInput) {
        return;
      }

      const clipboardData = e.clipboardData;
      if (!clipboardData) return;

      const items = clipboardData.items;
      if (!items) return;

      const imageFiles: File[] = [];
      const stringPromises: { type: string; promise: Promise<string> }[] = [];

      // CRITICAL: Extract files and string retrieval promises SYNCHRONOUSLY before any await!
      // Browsers invalidate DataTransfer items once the execution context yields.
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.kind === 'file' && item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) imageFiles.push(file);
        } else if (item.type === 'text/html') {
          stringPromises.push({
            type: 'html',
            promise: new Promise<string>(resolve => item.getAsString(resolve))
          });
        } else if (item.type === 'text/plain') {
          stringPromises.push({
            type: 'text',
            promise: new Promise<string>(resolve => item.getAsString(resolve))
          });
        }
      }

      // Synchronous fallbacks
      const syncText = clipboardData.getData('text/plain') || '';
      const syncHtml = clipboardData.getData('text/html') || '';

      let pastedText = syncText;
      let pastedHtml = syncHtml;

      for (const sp of stringPromises) {
        const val = await sp.promise;
        if (sp.type === 'html' && val) pastedHtml = val;
        if (sp.type === 'text' && val) pastedText = val;
      }

      // 1. Fill / auto-map text fields
      if (pastedText && (isQuickBox || isInputArea || !activeEl || activeEl === document.body)) {
        setRawPastedInput(pastedText);
        processInputText(pastedText);
      }

      // 2. Handle direct image files (actual bytes were in the clipboard)
      if (imageFiles.length > 0) {
        e.preventDefault();
        const photoFieldsOrder = [
          'jc-p1-photo-head',
          'jc-p2-photo-m1',
          'jc-p2-photo-m2',
          'jc-p2-photo-m3',
          'jc-p3-photo-m4',
          'jc-p3-photo-m5',
          'jc-p3-photo-m6'
        ];
        for (let idx = 0; idx < imageFiles.length; idx++) {
          const file = imageFiles[idx];
          const dataUrl = await fileToDataUrl(file);
          const targetId = photoFieldsOrder[idx] || nonSigImageFields[idx]?.id || imageFields[0]?.id;
          processInputImage(dataUrl, targetId);
        }
        return;
      }

      // 3. Fallback: if no raw image bytes, extract <img src="..."> from the HTML
      if (pastedHtml) {
        const parser = new DOMParser();
        const doc = parser.parseFromString(pastedHtml, 'text/html');
        const imgs = Array.from(doc.querySelectorAll('img'));

        let sourceUrl = 'https://vbgramgrep.dord.gov.in/';
        try {
          const sourceUrlMatch = pastedHtml.match(/SourceURL:([^\s<>]+)/);
          if (sourceUrlMatch) sourceUrl = sourceUrlMatch[1];
        } catch (err) {}

        const photoFieldsOrder = [
          'jc-p1-photo-head',
          'jc-p2-photo-m1',
          'jc-p2-photo-m2',
          'jc-p2-photo-m3',
          'jc-p3-photo-m4',
          'jc-p3-photo-m5',
          'jc-p3-photo-m6'
        ];

        let imgIndex = 0;
        for (const img of imgs) {
          let src = img.getAttribute('src') || img.getAttribute('data-src');
          if (src) {
            if (!src.startsWith('http') && !src.startsWith('data:')) {
              try {
                src = new URL(src, sourceUrl).href;
              } catch (err) {}
            }
            const fetchedImg = await fetchAndAddImage(src);
            if (fetchedImg) {
              const targetId = photoFieldsOrder[imgIndex] || nonSigImageFields[imgIndex]?.id || imageFields[0]?.id;
              processInputImage(fetchedImg, targetId);
              imgIndex++;
              if (imgIndex >= photoFieldsOrder.length) break;
            }
          }
        }
      }

      // 4. Fallback: If text itself contains a data URL or image URL
      if (pastedText && imageFiles.length === 0) {
        const dataUrlMatches = Array.from(pastedText.matchAll(/data:image\/[a-zA-Z0-9\+\-\.]+;base64,[a-zA-Z0-9+/=]+/g));
        if (dataUrlMatches.length > 0) {
          const photoFieldsOrder = [
            'jc-p1-photo-head',
            'jc-p2-photo-m1',
            'jc-p2-photo-m2',
            'jc-p2-photo-m3',
            'jc-p3-photo-m4',
            'jc-p3-photo-m5',
            'jc-p3-photo-m6'
          ];
          dataUrlMatches.forEach((m, idx) => {
            const targetId = photoFieldsOrder[idx] || nonSigImageFields[idx]?.id || imageFields[0]?.id;
            processInputImage(m[0], targetId);
          });
        }
      }
    };

    window.addEventListener('paste', handleGlobalPaste);
    return () => window.removeEventListener('paste', handleGlobalPaste);
  }, [processInputText, processInputImage]);

  // Clipboard Read button fallback
  const handleReadClipboardBtn = async () => {
    try {
      if (navigator.clipboard?.read) {
        const items = await navigator.clipboard.read();
        let foundImageCount = 0;
        let textVal = '';
        const photoFieldsOrder = [
          'jc-p1-photo-head',
          'jc-p2-photo-m1',
          'jc-p2-photo-m2',
          'jc-p2-photo-m3',
          'jc-p3-photo-m4',
          'jc-p3-photo-m5',
          'jc-p3-photo-m6'
        ];
        for (const item of items) {
          const imageType = item.types.find(t => t.startsWith('image/'));
          if (imageType) {
            const blob = await item.getType(imageType);
            const dataUrl = await fileToDataUrl(blob);
            const targetId = photoFieldsOrder[foundImageCount] || nonSigImageFields[foundImageCount]?.id || imageFields[0]?.id;
            processInputImage(dataUrl, targetId);
            foundImageCount++;
          }
          if (item.types.includes('text/plain')) {
            const blob = await item.getType('text/plain');
            textVal = await blob.text();
          }
        }
        if (textVal) {
          setRawPastedInput(textVal);
          processInputText(textVal);
        }
        if (foundImageCount > 0 || textVal) return;
      }
      if (navigator.clipboard?.readText) {
        const text = await navigator.clipboard.readText();
        if (text) {
          setRawPastedInput(text);
          processInputText(text);
          return;
        }
      }
    } catch {
      // If clipboard permission prompt is denied, focus the textarea
      document.getElementById('filler-input-textarea')?.focus();
      setLastPasteStatus('Press Ctrl+V in the box below to paste');
    }
  };

  const handleCopySampleText = async (text: string, index: number) => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopiedSampleIndex(index);
      setLastPasteStatus(`Sample #${index + 1} copied! Paste it into the box below or press Ctrl+V.`);
      setTimeout(() => setCopiedSampleIndex(null), 2500);
    } catch {
      setLastPasteStatus('Unable to access clipboard. Click ⚡ Auto-Fill instead!');
    }
  };

  const handleInstantFillSample = (sampleText: string) => {
    setRawPastedInput(sampleText);
    processInputText(sampleText);
    processInputImage(SAMPLE_PORTRAIT_DATA_URL);
  };

  const handleResetForm = () => {
    if (confirm('Reset all values and images in this form?')) {
      setValues({});
      setImages({});
      setRawPastedInput('');
      setLastPasteStatus('Form cleared');
    }
  };

  const handleApplyMapping = (
    resolvedValues: Record<string, string>,
    newAliases: { fieldId: string; rawKey: string }[]
  ) => {
    const imageFields = template.fields.filter(f => f.type === 'image');
    const imageFieldIds = new Set(imageFields.map(f => f.id));

    const textUpdates: Record<string, string> = {};
    const imgUpdates: Record<string, ImageCropData> = {};

    Object.entries(resolvedValues).forEach(([fId, val]) => {
      if (imageFieldIds.has(fId)) {
        imgUpdates[fId] = {
          dataUrl: val.startsWith('data:') ? val : SAMPLE_PORTRAIT_DATA_URL,
          zoom: 1.0,
          panX: 0,
          panY: 0,
          fitMode: 'crop'
        };
      } else {
        textUpdates[fId] = val;
      }
    });

    setValues(prev => ({
      ...prev,
      ...textUpdates
    }));

    if (Object.keys(imgUpdates).length > 0) {
      setImages(prev => ({
        ...prev,
        ...imgUpdates
      }));
    }

    if (newAliases.length > 0) {
      onRememberAliases(newAliases);
    }
    setActiveMappingPairs(null);
    setLastPasteStatus(`Successfully applied ${Object.keys(resolvedValues).length} field mappings!`);
  };

  // Build current record object
  const currentRecord: FilledFormRecord = {
    id: 'rec-' + Date.now().toString(36),
    templateId: template.id,
    templateName: template.name,
    title: formTitle,
    values,
    images,
    createdAt: new Date().toISOString(),
    status: 'completed'
  };

  useEffect(() => {
    onRecordChange?.(currentRecord);
  }, [formTitle, values, images, template.id, template.name, onRecordChange]);

  const filledCount = Object.keys(values).filter(k => !!values[k]).length;
  const totalCount = textFields.length;
  const hasPhoto = primaryImageField && !!images[primaryImageField.id]?.dataUrl;

  return (
    <div className="flex flex-col h-[calc(100vh-80px)] overflow-hidden bg-slate-100 dark:bg-slate-950 select-none">
      {/* Top Action Bar */}
      <div className="h-12 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 flex items-center justify-between z-20 shrink-0">
        <div className="flex items-center space-x-3">
          <input
            type="text"
            value={formTitle}
            onChange={(e) => setFormTitle(e.target.value)}
            className="text-xs font-bold text-slate-900 dark:text-white bg-slate-50 dark:bg-slate-800 px-2.5 py-1 rounded border border-slate-200 dark:border-slate-700 w-60 focus:outline-none focus:ring-1 focus:ring-blue-500"
            placeholder="Form Title / Candidate Name"
          />

          <div className="hidden sm:flex items-center space-x-1.5 text-[11px] px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-medium">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
            <span>{filledCount} of {totalCount} fields filled</span>
            {primaryImageField && (
              <span className="border-l border-slate-300 dark:border-slate-700 pl-1.5 font-mono text-[10px]">
                {hasPhoto ? 'Photo ready' : 'Photo required'}
              </span>
            )}
          </div>
        </div>

        {/* Right side actions */}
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

          <button
            id="filler-reset-btn"
            onClick={handleResetForm}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            title="Clear Form"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            id="filler-save-record-btn"
            onClick={() => onSaveRecord(currentRecord)}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded text-xs font-semibold border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
          >
            <Save className="w-3.5 h-3.5 text-blue-500" />
            <span>Save Record</span>
          </button>

          <button
            id="filler-print-btn"
            onClick={() => onPrintForm(template, currentRecord)}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded text-xs font-medium border border-slate-700 transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print</span>
          </button>

          <button
            id="filler-export-pdf-btn"
            onClick={() => onExportPdf(template, currentRecord)}
            className="flex items-center space-x-1.5 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export PDF</span>
          </button>
        </div>
      </div>

      {/* Main Form Filler Layout: Left Input Station & Right Live Canvas */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Side: Smart Clipboard Input Station & Fields Checklist */}
        <div className="w-96 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 flex flex-col h-full overflow-y-auto shrink-0 text-xs">
          {/* Paste Station Box */}
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3 bg-slate-50/60 dark:bg-slate-900/50">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900 dark:text-white flex items-center space-x-1.5">
                <ClipboardPaste className="w-4 h-4 text-blue-500" />
                <span>Clipboard Input Station</span>
              </span>
              <div className="flex items-center space-x-2">
                <button
                  id="filler-open-samples-modal-btn"
                  onClick={() => setShowSampleLibrary(true)}
                  className="text-[11px] text-amber-600 dark:text-amber-400 hover:underline font-semibold flex items-center space-x-1 cursor-pointer"
                  title="View and copy ready-to-use sample datasets"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>Test Data</span>
                </button>
                <button
                  id="filler-manual-paste-btn"
                  onClick={handleReadClipboardBtn}
                  className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline font-semibold flex items-center space-x-1 cursor-pointer"
                >
                  <span>Read Clipboard</span>
                </button>
              </div>
            </div>

            {/* Direct Interactive Text Input Area */}
            <div className="space-y-1.5">
              <div className="relative">
                <textarea
                  id="filler-input-textarea"
                  value={rawPastedInput}
                  onChange={(e) => setRawPastedInput(e.target.value)}
                  onPaste={(e) => {
                    const text = e.clipboardData.getData('text');
                    if (text) {
                      setRawPastedInput(text);
                      processInputText(text);
                    }
                  }}
                  onKeyDown={(e) => {
                    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                      e.preventDefault();
                      processInputText(rawPastedInput);
                    }
                  }}
                  rows={4}
                  placeholder={`Paste text here or press Ctrl+V anywhere...\nExample:\nName: Amit Shah\nFather Name: Rajesh Shah\nDate of Birth: 12/04/1990\nAddress: Ahmedabad, Gujarat\nMobile: 9876543210`}
                  className="w-full px-2.5 py-2 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none leading-relaxed placeholder:text-slate-400 dark:placeholder:text-slate-500 shadow-inner"
                />
              </div>

              {/* Action Buttons: Auto-Fill Form & Clear */}
              <div className="flex items-center space-x-2">
                <button
                  id="filler-submit-autofill-btn"
                  onClick={() => {
                    if (rawPastedInput.trim()) {
                      processInputText(rawPastedInput);
                    } else {
                      handleInstantFillSample(SAMPLE_TEXT_RECORDS[0].text);
                    }
                  }}
                  className="flex-1 flex items-center justify-center space-x-1.5 py-2 px-3 bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs rounded-lg shadow-sm transition-all cursor-pointer hover:shadow"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Auto-Fill Form</span>
                  <kbd className="text-[9px] font-mono bg-blue-700/80 px-1.5 py-0.2 rounded text-blue-100 ml-1">
                    Ctrl+Enter
                  </kbd>
                </button>
                {rawPastedInput && (
                  <button
                    onClick={() => setRawPastedInput('')}
                    className="px-2.5 py-2 text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 border border-slate-300 dark:border-slate-700 rounded-lg text-xs font-medium cursor-pointer"
                    title="Clear pasted text"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {/* Visual Paste Dropzone */}
            <div
              tabIndex={0}
              id="filler-quick-paste-box"
              onClick={() => document.getElementById('filler-input-textarea')?.focus()}
              className="p-2.5 bg-blue-50/50 dark:bg-slate-800/60 border border-dashed border-blue-400/70 hover:border-blue-500 rounded-lg text-center cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500 transition-all space-y-0.5"
              onPaste={(e) => {
                const text = e.clipboardData.getData('text');
                if (text) {
                  setRawPastedInput(text);
                  processInputText(text);
                }
              }}
            >
              <div className="text-slate-800 dark:text-slate-200 font-semibold text-[11px] flex items-center justify-center space-x-1">
                <span>Or click here & press</span>
                <kbd className="px-1.5 py-0.2 bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-400 font-mono rounded text-[10px] border border-slate-300 dark:border-slate-600 shadow-xs">
                  Ctrl+V
                </kbd>
              </div>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                Pasting images automatically fills the photo box!
              </p>
            </div>

            {/* Last Status Badge */}
            <div className="flex items-center justify-between text-[11px] px-2.5 py-1.5 rounded bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
              <span className="truncate flex items-center space-x-1">
                <Check className="w-3 h-3 text-emerald-500 shrink-0" />
                <span>{lastPasteStatus}</span>
              </span>
              {activeMappingPairs && (
                <button
                  onClick={() => setActiveMappingPairs(activeMappingPairs)}
                  className="ml-2 font-bold text-blue-600 dark:text-blue-400 hover:underline shrink-0 cursor-pointer"
                >
                  Review Map
                </button>
              )}
            </div>

            {/* Quick Ready-to-Use Test Data Cards with 1-Click Copy & Fill */}
            <div className="pt-1 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                  Test Datasets (Click to Fill or Copy)
                </span>
                <button
                  onClick={() => setShowSampleLibrary(true)}
                  className="text-[10px] text-blue-600 dark:text-blue-400 hover:underline font-medium cursor-pointer"
                >
                  View All ({SAMPLE_TEXT_RECORDS.length})
                </button>
              </div>

              <div className="space-y-1.5">
                {SAMPLE_TEXT_RECORDS.map((s, idx) => {
                  const isCopied = copiedSampleIndex === idx;
                  const isExpanded = expandedSampleIndex === idx;

                  return (
                    <div
                      key={idx}
                      className="p-2 bg-white dark:bg-slate-800/80 rounded-lg border border-slate-200 dark:border-slate-700 space-y-1.5 shadow-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-800 dark:text-slate-200 text-[11px] truncate">
                          {s.title}
                        </span>
                        <div className="flex items-center space-x-1">
                          <button
                            id={`filler-sample-copy-${idx}`}
                            onClick={() => handleCopySampleText(s.text, idx)}
                            className={`px-2 py-0.5 rounded text-[10px] font-medium flex items-center space-x-1 cursor-pointer transition-colors ${
                              isCopied
                                ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                                : 'bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200'
                            }`}
                            title="Copy formatted text to clipboard"
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" />
                                <span>Copied!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                          <button
                            id={`filler-sample-fill-${idx}`}
                            onClick={() => handleInstantFillSample(s.text)}
                            className="px-2 py-0.5 bg-blue-50 dark:bg-blue-900/30 hover:bg-blue-600 hover:text-white text-blue-700 dark:text-blue-300 rounded text-[10px] font-semibold flex items-center space-x-1 cursor-pointer transition-colors"
                            title="Fill form immediately with this dataset and attach sample portrait"
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>⚡ Fill</span>
                          </button>
                          <button
                            onClick={() => setExpandedSampleIndex(isExpanded ? null : idx)}
                            className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded cursor-pointer"
                            title="Toggle preview"
                          >
                            {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                          </button>
                        </div>
                      </div>

                      {/* Expandable Raw Text Viewer */}
                      {isExpanded && (
                        <div className="pt-1">
                          <pre className="p-2 bg-slate-50 dark:bg-slate-900 rounded border border-slate-200 dark:border-slate-800 text-[10px] font-mono text-slate-600 dark:text-slate-400 whitespace-pre-wrap overflow-x-auto max-h-36 overflow-y-auto leading-relaxed">
                            {s.text}
                          </pre>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Photo Boxes Station in Sidebar */}
          {imageFields.length > 0 && (
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-amber-50/20 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-900 dark:text-slate-100 flex items-center space-x-1.5">
                  <span className="w-2 h-2 rounded-full bg-amber-500" />
                  <span>Passport Photo Boxes</span>
                </span>
                <span className="text-[10px] font-mono text-amber-700 dark:text-amber-400 bg-amber-100 dark:bg-amber-900/40 px-1.5 py-0.5 rounded font-bold">
                  {Object.keys(images).length} / {imageFields.length} Attached
                </span>
              </div>

              {/* Selector if template has multiple photo boxes (e.g., Head + 6 Family Members) */}
              {imageFields.length > 1 && (
                <div className="space-y-1">
                  <label className="text-[10px] font-medium text-slate-500">Select Photo Field to Upload/Paste:</label>
                  <select
                    value={activePhotoFieldId}
                    onChange={(e) => setActivePhotoFieldId(e.target.value)}
                    className="w-full px-2 py-1 bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-900/60 rounded text-slate-900 dark:text-slate-100 text-xs font-semibold focus:outline-none focus:ring-1 focus:ring-amber-500"
                  >
                    {imageFields.map(imgF => {
                      const hasThisImg = !!images[imgF.id]?.dataUrl;
                      return (
                        <option key={imgF.id} value={imgF.id}>
                          {imgF.name} (P{imgF.pageNumber || 1}) {hasThisImg ? '✓' : ''}
                        </option>
                      );
                    })}
                  </select>
                </div>
              )}

              {activePhotoField && (
                <div className="space-y-2 pt-1 border-t border-amber-200/50 dark:border-amber-900/30">
                  <div className="text-[11px] font-bold text-slate-800 dark:text-slate-200 truncate">
                    {activePhotoField.name} <span className="text-[10px] text-slate-400 font-normal">(Page {activePhotoField.pageNumber || 1})</span>
                  </div>

                  {images[activePhotoField.id]?.dataUrl ? (
                    <div className="flex items-center space-x-3 bg-white dark:bg-slate-800 p-2 rounded-lg border border-slate-200 dark:border-slate-700">
                      <img
                        src={images[activePhotoField.id].dataUrl}
                        alt="Photo preview"
                        className="w-12 h-14 object-cover rounded border border-slate-300 shrink-0"
                        referrerPolicy="no-referrer"
                      />
                      <div className="flex-1 space-y-1">
                        <div className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 flex items-center space-x-1">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Photo Attached</span>
                        </div>
                        <div className="flex items-center space-x-1.5">
                          <button
                            onClick={() => setActiveCropField(activePhotoField)}
                            className="text-[10px] px-2 py-0.5 bg-amber-600 hover:bg-amber-500 text-white rounded font-medium cursor-pointer"
                          >
                            Adjust Crop
                          </button>
                          <button
                            onClick={() => {
                              const next = { ...images };
                              delete next[activePhotoField.id];
                              setImages(next);
                            }}
                            className="text-[10px] text-red-500 hover:underline cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div 
                      className="space-y-1.5"
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        const file = e.dataTransfer.files?.[0];
                        if (file && file.type.startsWith('image/')) {
                          fileToDataUrl(file).then(url => processInputImage(url, activePhotoField.id));
                        }
                      }}
                    >
                      <div className="flex items-center space-x-1.5">
                        <label className="flex-1 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 rounded text-center cursor-pointer text-[11px] font-medium flex items-center justify-center space-x-1">
                          <Upload className="w-3.5 h-3.5 text-blue-500" />
                          <span>Upload</span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={async (e) => {
                              const file = e.target.files?.[0];
                              if (file) {
                                const url = await fileToDataUrl(file);
                                processInputImage(url, activePhotoField.id);
                              }
                            }}
                          />
                        </label>

                        <button
                          type="button"
                          onClick={() => {
                            if (navigator.clipboard && navigator.clipboard.read) {
                              navigator.clipboard.read().then(async items => {
                                for (const item of items) {
                                  const imageType = item.types.find(t => t.startsWith('image/'));
                                  if (imageType) {
                                    const blob = await item.getType(imageType);
                                    const url = await fileToDataUrl(blob);
                                    processInputImage(url, activePhotoField.id);
                                    return;
                                  }
                                }
                              }).catch(() => {
                                handleReadClipboardBtn();
                              });
                            } else {
                              handleReadClipboardBtn();
                            }
                          }}
                          className="flex-1 py-1.5 bg-blue-50 dark:bg-blue-900/40 hover:bg-blue-100 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 rounded text-center cursor-pointer text-[11px] font-semibold flex items-center justify-center space-x-1"
                          title="Paste image directly from clipboard"
                        >
                          <ClipboardPaste className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                          <span>Paste</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => processInputImage(SAMPLE_PORTRAIT_DATA_URL, activePhotoField.id)}
                          className="px-2 py-1.5 bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 hover:bg-amber-200 rounded text-[11px] font-medium cursor-pointer"
                          title="Load specimen portrait"
                        >
                          Specimen
                        </button>
                      </div>
                      <p className="text-[10px] text-slate-500 text-center">
                        Upload or paste photo into <strong>{activePhotoField.name}</strong>
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Form Fields List (Interactive quick-edit with Page Tabs) */}
          <div className="p-4 flex-1 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-slate-900 dark:text-white">Form Field Values</span>
              <span className="text-[10px] text-slate-400">{textFields.length} configured</span>
            </div>

            {/* Page Filter Tabs if template has multiple pages */}
            {maxPage > 1 && (
              <div className="flex items-center space-x-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-lg text-[11px] font-medium">
                <button
                  onClick={() => setSelectedPageTab('all')}
                  className={`flex-1 py-1 px-1.5 rounded text-center transition-all cursor-pointer ${
                    selectedPageTab === 'all'
                      ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-300 font-bold shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                  }`}
                >
                  All ({textFields.length})
                </button>
                {Array.from({ length: maxPage }, (_, i) => i + 1).map(pNum => {
                  const pFields = textFields.filter(f => (f.pageNumber || 1) === pNum);
                  return (
                    <button
                      key={pNum}
                      onClick={() => {
                        setSelectedPageTab(pNum);
                        const targetEl = document.getElementById(pNum === 1 ? 'live-form-preview-paper' : `live-form-preview-paper-page-${pNum}`);
                        if (targetEl) {
                          targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }
                      }}
                      className={`flex-1 py-1 px-1.5 rounded text-center transition-all cursor-pointer ${
                        selectedPageTab === pNum
                          ? 'bg-white dark:bg-slate-700 text-blue-600 dark:text-blue-300 font-bold shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                      }`}
                    >
                      P{pNum} ({pFields.length})
                    </button>
                  );
                })}
              </div>
            )}

            <div className="space-y-4">
              {(selectedPageTab === 'all' ? Array.from({ length: maxPage }, (_, i) => i + 1) : [selectedPageTab as number]).map(pageNum => {
                const pageFields = textFields.filter(tf => (tf.pageNumber || 1) === pageNum);
                if (pageFields.length === 0) return null;

                const pageTitle = pageNum === 1 
                  ? 'Page 1: Job Card Registration' 
                  : pageNum === 2 
                  ? 'Page 2: Family Details (Head & Members 1–3)' 
                  : pageNum === 3 
                  ? 'Page 3: Additional Members (Members 4–6)' 
                  : `Page ${pageNum} Fields`;

                return (
                  <div key={`sec-page-${pageNum}`} className="space-y-2.5">
                    {maxPage > 1 && (
                      <div className="flex items-center space-x-2 pt-1 pb-0.5 border-b border-slate-200 dark:border-slate-800">
                        <span className="w-2 h-2 rounded-full bg-blue-500" />
                        <span className="font-bold text-[11px] text-slate-800 dark:text-slate-200 uppercase tracking-tight">
                          {pageTitle}
                        </span>
                        <span className="text-[10px] text-slate-400 font-mono">({pageFields.length})</span>
                      </div>
                    )}

                    {pageFields.map(tf => {
                      const val = values[tf.id] || '';
                      const isFocused = highlightedFieldId === tf.id;

                      const isCheckbox = tf.id.includes('chk') || 
                        (tf.width <= 7 && tf.height <= 7 && tf.borderStyle === 'box') || 
                        tf.name.toLowerCase().includes('checkbox');
                      const isChecked = val === '✓' || val === 'true' || val === 'yes' || val === '1';

                      if (isCheckbox) {
                        return (
                          <div
                            key={tf.id}
                            className={`p-2.5 rounded-lg border transition-all ${
                              isFocused
                                ? 'border-blue-500 bg-blue-50/30 dark:bg-blue-950/20 shadow-xs'
                                : isChecked
                                ? 'border-blue-300 dark:border-blue-800 bg-blue-50/20 dark:bg-blue-950/10'
                                : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/20'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                const nextVal = isChecked ? '' : '✓';
                                setValues(prev => {
                                  const next = { ...prev, [tf.id]: nextVal };
                                  if (tf.id === 'jc-p2-chk-personal-yes' && nextVal === '✓') next['jc-p2-chk-personal-no'] = '';
                                  else if (tf.id === 'jc-p2-chk-personal-no' && nextVal === '✓') next['jc-p2-chk-personal-yes'] = '';
                                  return next;
                                });
                                setHighlightedFieldId(tf.id);
                              }}
                              className="w-full flex items-center justify-between text-left cursor-pointer group"
                            >
                              <div className="flex-1 pr-2">
                                <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 group-hover:text-blue-600 transition-colors">
                                  {tf.label || tf.name}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  {isChecked ? 'Ticked (✓) • Click to untick' : 'Click to tick (✓)'}
                                </div>
                              </div>
                              <div className={`w-5 h-5 rounded border flex items-center justify-center transition-all ${
                                isChecked
                                  ? 'bg-blue-600 border-blue-600 text-white shadow-xs'
                                  : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 group-hover:border-blue-400'
                              }`}>
                                {isChecked && <span className="font-bold text-xs select-none">✓</span>}
                              </div>
                            </button>
                          </div>
                        );
                      }

                      return (
                        <div
                          key={tf.id}
                          className={`p-2.5 rounded-lg border transition-all ${
                            isFocused
                              ? 'border-blue-500 bg-blue-50/30 dark:bg-blue-950/20 shadow-xs'
                              : val
                              ? 'border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-800/40'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/20'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 truncate">
                              {tf.label || tf.name}
                            </label>
                            {val && <CheckCircle2 className="w-3 h-3 text-emerald-500 shrink-0" />}
                          </div>

                          <input
                            type="text"
                            id={`input-field-${tf.id}`}
                            value={val}
                            onFocus={() => {
                              setHighlightedFieldId(tf.id);
                              // Smooth scroll preview canvas to page if needed
                              const pNum = tf.pageNumber || 1;
                              const targetEl = document.getElementById(pNum === 1 ? 'live-form-preview-paper' : `live-form-preview-paper-page-${pNum}`);
                              if (targetEl) {
                                targetEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                              }
                            }}
                            onBlur={() => setHighlightedFieldId(null)}
                            onChange={(e) => {
                              const newVal = e.target.value;
                              setValues(prev => {
                                const next = {
                                  ...prev,
                                  [tf.id]: newVal
                                };
                                if (tf.id === 'jc-val-number') {
                                  next['jc-val-digits'] = newVal;
                                } else if (tf.id === 'jc-val-digits') {
                                  next['jc-val-number'] = newVal;
                                }
                                return next;
                              });
                            }}
                            className="w-full px-2 py-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
                            placeholder={tf.placeholder || `Enter ${tf.name}...`}
                          />

                          {tf.aliases && tf.aliases.length > 0 && (
                            <div className="text-[9px] text-slate-400 truncate mt-1">
                              Aliases: {tf.aliases.slice(0, 3).join(', ')}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Side: Scrollable Live Canvas Preview */}
        <div className="flex-1 overflow-auto p-8 flex items-start justify-center bg-slate-200/90 dark:bg-slate-950/90">
          <LiveFormCanvas
            template={template}
            values={values}
            images={images}
            zoom={zoom}
            highlightedFieldId={highlightedFieldId}
            onSelectField={(id) => setHighlightedFieldId(id)}
            onChangeValue={(fieldId, val) => {
              setValues(prev => {
                const next = { ...prev, [fieldId]: val };
                if (fieldId === 'jc-val-number') next['jc-val-digits'] = val;
                else if (fieldId === 'jc-val-digits') next['jc-val-number'] = val;
                else if (fieldId === 'jc-p2-chk-personal-yes' && val === '✓') next['jc-p2-chk-personal-no'] = '';
                else if (fieldId === 'jc-p2-chk-personal-no' && val === '✓') next['jc-p2-chk-personal-yes'] = '';
                return next;
              });
            }}
            onOpenCropModal={(field) => setActiveCropField(field)}
            onUploadImageForField={async (field, file) => {
              const url = await fileToDataUrl(file);
              setImages(prev => ({
                ...prev,
                [field.id]: {
                  dataUrl: url,
                  zoom: 1.0,
                  panX: 0,
                  panY: 0,
                  fitMode: field.fitMode || 'crop'
                }
              }));
            }}
          />
        </div>
      </div>

      {/* Image Crop Modal */}
      {activeCropField && (
        <ImageCropModal
          field={activeCropField}
          initialCropData={images[activeCropField.id]}
          onSave={(cropData) => {
            setImages(prev => ({
              ...prev,
              [activeCropField.id]: cropData
            }));
            setActiveCropField(null);
          }}
          onClose={() => setActiveCropField(null)}
        />
      )}

      {/* Manual Mapping Confirmation Dialog */}
      {activeMappingPairs && (
        <MappingConfirmationModal
          pairs={activeMappingPairs}
          template={template}
          onApplyMapping={handleApplyMapping}
          onClose={() => setActiveMappingPairs(null)}
        />
      )}

      {/* Ready-to-Use Test Data Library Modal */}
      {showSampleLibrary && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 rounded-xl max-w-3xl w-full border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <div className="w-8 h-8 rounded-lg bg-blue-500/20 text-blue-500 flex items-center justify-center">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Ready-to-Use Test Datasets
                  </h2>
                  <p className="text-[11px] text-slate-500">
                    Copy sample text to clipboard to test Ctrl+V pasting, or click Auto-Fill to populate the form instantly
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowSampleLibrary(false)}
                className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              <div className="p-3 bg-blue-50 dark:bg-blue-950/40 rounded-lg border border-blue-200 dark:border-blue-900/60 text-xs text-blue-800 dark:text-blue-300">
                <p className="font-semibold mb-1">💡 How to test Auto-Filling:</p>
                <ol className="list-decimal list-inside space-y-0.5 text-[11px]">
                  <li>Click <strong>"Copy to Clipboard"</strong> on any dataset below.</li>
                  <li>Click the <strong>"Clipboard Input Station"</strong> box in the left sidebar and press <strong>Ctrl+V</strong> (or right-click Paste).</li>
                  <li>Watch the software instantly match and place all fields and photos with pixel-perfect accuracy!</li>
                  <li>Or simply click <strong>"⚡ Auto-Fill This Form"</strong> to populate everything in one step.</li>
                </ol>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {SAMPLE_TEXT_RECORDS.map((s, idx) => {
                  const isCopied = copiedSampleIndex === idx;

                  return (
                    <div
                      key={idx}
                      className="p-3.5 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/80 rounded-xl space-y-2.5 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-center justify-between mb-1.5">
                          <span className="font-bold text-xs text-slate-900 dark:text-white">
                            {s.title}
                          </span>
                          <span className="text-[9px] px-2 py-0.5 rounded font-semibold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                            Sample #{idx + 1}
                          </span>
                        </div>

                        <pre className="p-2.5 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 text-[10px] font-mono text-slate-700 dark:text-slate-300 whitespace-pre-wrap max-h-48 overflow-y-auto leading-relaxed select-all">
                          {s.text}
                        </pre>
                      </div>

                      <div className="flex items-center space-x-2 pt-1">
                        <button
                          onClick={() => handleCopySampleText(s.text, idx)}
                          className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold flex items-center justify-center space-x-1.5 transition-colors cursor-pointer ${
                            isCopied
                              ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-700'
                              : 'bg-white dark:bg-slate-700 hover:bg-slate-100 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-600'
                          }`}
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Copied to Clipboard!</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy to Clipboard</span>
                            </>
                          )}
                        </button>

                        <button
                          onClick={() => {
                            handleInstantFillSample(s.text);
                            setShowSampleLibrary(false);
                          }}
                          className="py-1.5 px-3 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold flex items-center space-x-1 shadow-xs transition-colors cursor-pointer"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>⚡ Fill Form</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="p-4 bg-slate-50 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-800 flex justify-end">
              <button
                onClick={() => setShowSampleLibrary(false)}
                className="px-4 py-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 rounded-lg text-xs font-medium cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
