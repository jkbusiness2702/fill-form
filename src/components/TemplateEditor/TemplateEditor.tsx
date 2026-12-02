import React, { useState, useRef, useEffect } from 'react';
import { 
  FormTemplate, 
  TemplateField, 
  PhysicalUnit, 
  TextField, 
  ImageField, 
  StaticField 
} from '../../types';
import { 
  mmToScreenPx, 
  screenPxToMm, 
  snapToGridMm, 
  roundTo, 
  formatWithUnit 
} from '../../utils/units';
import { Ruler } from './Ruler';
import { FieldSidebar } from './FieldSidebar';
import { 
  Type, 
  Image as ImageIcon, 
  Minus, 
  Save, 
  ZoomIn, 
  ZoomOut, 
  Grid, 
  Upload, 
  Eye, 
  Layers,
  ChevronRight,
  Maximize2,
  Plus,
  Trash2,
  Copy,
  FilePlus
} from 'lucide-react';

interface TemplateEditorProps {
  template: FormTemplate;
  unit: PhysicalUnit;
  onUnitChange: (unit: PhysicalUnit) => void;
  onSaveTemplate: (updated: FormTemplate) => void;
  onNavigateToFiller: () => void;
}

export const TemplateEditor: React.FC<TemplateEditorProps> = ({
  template,
  unit,
  onUnitChange,
  onSaveTemplate,
  onNavigateToFiller
}) => {
  const [currentTemplate, setCurrentTemplate] = useState<FormTemplate>(template);
  const [activePageNumber, setActivePageNumber] = useState<number>(1);
  const [selectedFieldId, setSelectedFieldId] = useState<string | null>(null);
  const [showSavedToast, setShowSavedToast] = useState<boolean>(false);

  const handleSave = () => {
    onSaveTemplate(currentTemplate);
    setShowSavedToast(true);
    setTimeout(() => {
      setShowSavedToast(false);
    }, 3000);
  };

  const maxPage = Math.max(1, currentTemplate.pageCount || 1, ...currentTemplate.fields.map(f => f.pageNumber || 1));

  const scrollToPage = (pageNum: number) => {
    setActivePageNumber(pageNum);
    const pageEl = document.getElementById(`editor-paper-page-${pageNum}`);
    if (pageEl) {
      pageEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleAddPage = () => {
    const newPageNum = maxPage + 1;
    setCurrentTemplate(prev => ({
      ...prev,
      pageCount: newPageNum,
      updatedAt: new Date().toISOString()
    }));
    setActivePageNumber(newPageNum);
    setTimeout(() => {
      const pageEl = document.getElementById(`editor-paper-page-${newPageNum}`);
      if (pageEl) {
        pageEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 120);
  };

  const handleDeletePage = (pageToDelete: number) => {
    if (maxPage <= 1) return;
    setCurrentTemplate(prev => {
      const remainingFields = prev.fields
        .filter(f => (f.pageNumber || 1) !== pageToDelete)
        .map(f => {
          const p = f.pageNumber || 1;
          if (p > pageToDelete) {
            return { ...f, pageNumber: p - 1 };
          }
          return f;
        });
      return {
        ...prev,
        pageCount: Math.max(1, (prev.pageCount || maxPage) - 1),
        fields: remainingFields,
        updatedAt: new Date().toISOString()
      };
    });
    setActivePageNumber(prev => Math.max(1, prev > pageToDelete ? prev - 1 : Math.min(prev, maxPage - 1)));
  };

  const handleDuplicatePage = (sourcePage: number) => {
    const newPageNum = maxPage + 1;
    const pageFields = currentTemplate.fields.filter(f => (f.pageNumber || 1) === sourcePage);
    const duplicatedFields = pageFields.map(f => ({
      ...f,
      id: 'f-' + Date.now().toString(36) + '-' + Math.random().toString(36).substring(2, 5),
      pageNumber: newPageNum
    }));
    setCurrentTemplate(prev => ({
      ...prev,
      pageCount: newPageNum,
      fields: [...prev.fields, ...duplicatedFields],
      updatedAt: new Date().toISOString()
    }));
    setActivePageNumber(newPageNum);
    setTimeout(() => {
      const pageEl = document.getElementById(`editor-paper-page-${newPageNum}`);
      if (pageEl) {
        pageEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 120);
  };

  const handlePageRotationChange = (pageNum: number, rotation: number) => {
    setCurrentTemplate(prev => {
      const pageRotations = { ...(prev.pageRotations || {}) };
      pageRotations[pageNum] = rotation;
      return {
        ...prev,
        pageRotations,
        updatedAt: new Date().toISOString()
      };
    });
  };
  const [zoom, setZoom] = useState<number>(1.0); // 100% scale
  const [snapEnabled, setSnapEnabled] = useState<boolean>(true);
  const [gridSizeMm, setGridSizeMm] = useState<number>(5);
  const [cursorPos, setCursorPos] = useState<{ xMm: number; yMm: number }>({ xMm: 0, yMm: 0 });
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isResizing, setIsResizing] = useState<string | null>(null); // 'se' | 'e' | 's'
  const [dragStart, setDragStart] = useState<{ mouseX: number; mouseY: number; initialX: number; initialY: number }>({
    mouseX: 0,
    mouseY: 0,
    initialX: 0,
    initialY: 0
  });
  const [resizeStart, setResizeStart] = useState<{
    mouseX: number;
    mouseY: number;
    initialW: number;
    initialH: number;
    initialX: number;
    initialY: number;
  }>({
    mouseX: 0,
    mouseY: 0,
    initialW: 0,
    initialH: 0,
    initialX: 0,
    initialY: 0
  });

  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const paperRef = useRef<HTMLDivElement>(null);

  // Sync state if template prop changes
  useEffect(() => {
    setCurrentTemplate(template);
    if (template.fields.length > 0 && !selectedFieldId) {
      setSelectedFieldId(template.fields[0].id);
    }
  }, [template.id]);

  const selectedField = currentTemplate.fields.find(f => f.id === selectedFieldId) || null;

  // Track mouse coordinates over paper in mm
  const handlePaperMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!paperRef.current) return;
    const rect = paperRef.current.getBoundingClientRect();
    const relPxX = e.clientX - rect.left;
    const relPxY = e.clientY - rect.top;

    const xMm = roundTo(screenPxToMm(relPxX, zoom), 1);
    const yMm = roundTo(screenPxToMm(relPxY, zoom), 1);

    setCursorPos({
      xMm: Math.max(0, Math.min(currentTemplate.widthMm, xMm)),
      yMm: Math.max(0, Math.min(currentTemplate.heightMm, yMm))
    });

    // Handle Dragging
    if (isDragging && selectedFieldId) {
      const deltaPxX = e.clientX - dragStart.mouseX;
      const deltaPxY = e.clientY - dragStart.mouseY;

      const deltaMmX = screenPxToMm(deltaPxX, zoom);
      const deltaMmY = screenPxToMm(deltaPxY, zoom);

      let newX = dragStart.initialX + deltaMmX;
      let newY = dragStart.initialY + deltaMmY;

      if (snapEnabled) {
        newX = snapToGridMm(newX, gridSizeMm);
        newY = snapToGridMm(newY, gridSizeMm);
      }

      newX = Math.max(0, Math.min(currentTemplate.widthMm - 5, newX));
      newY = Math.max(0, Math.min(currentTemplate.heightMm - 5, newY));

      updateField({
        ...selectedField!,
        x: roundTo(newX, 1),
        y: roundTo(newY, 1)
      });
    }

    // Handle Resizing
    if (isResizing && selectedFieldId && selectedField) {
      const deltaPxX = e.clientX - resizeStart.mouseX;
      const deltaPxY = e.clientY - resizeStart.mouseY;

      const deltaMmX = screenPxToMm(deltaPxX, zoom);
      const deltaMmY = screenPxToMm(deltaPxY, zoom);

      let newW = resizeStart.initialW;
      let newH = resizeStart.initialH;

      if (isResizing.includes('e')) {
        newW = resizeStart.initialW + deltaMmX;
        if (snapEnabled) newW = snapToGridMm(newW, gridSizeMm);
        newW = Math.max(5, newW);
      }
      if (isResizing.includes('s')) {
        newH = resizeStart.initialH + deltaMmY;
        if (snapEnabled) newH = snapToGridMm(newH, gridSizeMm);
        newH = Math.max(3, newH);
      }

      updateField({
        ...selectedField,
        width: roundTo(newW, 1),
        height: roundTo(newH, 1)
      });
    }
  };

  const handleMouseUp = () => {
    setIsDragging(false);
    setIsResizing(null);
  };

  // Selected field font size helpers
  const isTextOrStaticText = !!(selectedField && (selectedField.type === 'text' || selectedField.type === 'static-text'));
  const currentFieldFontSize = isTextOrStaticText
    ? (selectedField!.type === 'text'
        ? (selectedField as TextField).fontSizePt || 10
        : (selectedField as StaticField).fontSizePt || 11)
    : 11;

  const handleUpdateSelectedFontSize = (newSize: number) => {
    if (!selectedField || !isTextOrStaticText) return;
    const clamped = Math.max(4, Math.min(72, Math.round(newSize * 10) / 10));
    updateField({
      ...selectedField,
      fontSizePt: clamped
    });
  };

  // Keyboard navigation for precision nudge and font size adjustment
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!selectedFieldId) return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement).tagName)) return;

      const step = e.shiftKey ? 5 : 1; // 5mm or 1mm

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        updateField({ ...selectedField!, x: Math.max(0, roundTo(selectedField!.x - step, 1)) });
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        updateField({ ...selectedField!, x: roundTo(selectedField!.x + step, 1) });
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        updateField({ ...selectedField!, y: Math.max(0, roundTo(selectedField!.y - step, 1)) });
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        updateField({ ...selectedField!, y: roundTo(selectedField!.y + step, 1) });
      } else if (e.key === '[' || e.key === '{') {
        if (selectedField && (selectedField.type === 'text' || selectedField.type === 'static-text')) {
          e.preventDefault();
          const cur = (selectedField as any).fontSizePt || 11;
          const next = Math.max(4, Math.round((cur - 1) * 10) / 10);
          updateField({ ...selectedField, fontSizePt: next });
        }
      } else if (e.key === ']' || e.key === '}') {
        if (selectedField && (selectedField.type === 'text' || selectedField.type === 'static-text')) {
          e.preventDefault();
          const cur = (selectedField as any).fontSizePt || 11;
          const next = Math.min(72, Math.round((cur + 1) * 10) / 10);
          updateField({ ...selectedField, fontSizePt: next });
        }
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteField(selectedFieldId);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [selectedFieldId, selectedField]);

  const updateField = (updated: TemplateField) => {
    setCurrentTemplate(prev => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      fields: prev.fields.map(f => f.id === updated.id ? updated : f)
    }));
  };

  const deleteField = (id: string) => {
    setCurrentTemplate(prev => ({
      ...prev,
      updatedAt: new Date().toISOString(),
      fields: prev.fields.filter(f => f.id !== id)
    }));
    if (selectedFieldId === id) {
      setSelectedFieldId(null);
    }
  };

  const duplicateField = (field: TemplateField) => {
    const newField: TemplateField = {
      ...field,
      id: 'f-' + Date.now().toString(36) + '-' + Math.random().toString(36).substring(2, 5),
      name: `${field.name} (Copy)`,
      label: `${field.label} (Copy)`,
      x: field.x + 5,
      y: field.y + 5
    };
    setCurrentTemplate(prev => ({
      ...prev,
      fields: [...prev.fields, newField]
    }));
    setSelectedFieldId(newField.id);
  };

  // Add new field handlers
  const handleAddTextField = () => {
    const id = 'f-text-' + Date.now().toString(36);
    const newField: TextField = {
      id,
      name: 'New Field',
      label: 'New Text Field',
      type: 'text',
      x: 20,
      y: 30,
      width: 60,
      height: 7,
      pageNumber: activePageNumber,
      fontFamily: 'Helvetica',
      fontSizePt: 10,
      fontWeight: 'normal',
      fontColor: '#0f172a',
      textAlign: 'left',
      wrapText: false,
      aliases: ['New Field'],
      borderStyle: 'box'
    };
    setCurrentTemplate(prev => ({ ...prev, fields: [...prev.fields, newField] }));
    setSelectedFieldId(id);
  };

  const handleAddPhotoBox = (spec: 'passport' | 'id' | 'us') => {
    const id = 'f-photo-' + Date.now().toString(36);
    let w = 35;
    let h = 45;
    let label = '35 mm × 45 mm';
    if (spec === 'id') {
      w = 25;
      h = 30;
      label = '25 mm × 30 mm';
    } else if (spec === 'us') {
      w = 50.8;
      h = 50.8;
      label = '2" × 2" (51×51mm)';
    }

    const newField: ImageField = {
      id,
      name: 'Photo Box',
      label: 'Applicant Photo Box',
      type: 'image',
      x: currentTemplate.widthMm - w - 20,
      y: 25,
      width: w,
      height: h,
      pageNumber: activePageNumber,
      fitMode: 'crop',
      alignment: 'center',
      aliases: ['Photo', 'Photograph', 'Picture', 'Applicant Photo', 'Headshot'],
      placeholderText: `Affix Photograph\n(${label})`,
      borderStyle: 'solid',
      borderColor: '#334155',
      borderWidthMm: 0.3,
      exactDimensionsLabel: label,
      maintainAspectRatio: true,
      required: true
    };
    setCurrentTemplate(prev => ({ ...prev, fields: [...prev.fields, newField] }));
    setSelectedFieldId(id);
  };

  const handleAddStaticLabel = () => {
    const id = 'f-static-' + Date.now().toString(36);
    const newField: StaticField = {
      id,
      name: 'Form Heading',
      label: 'Form Heading',
      type: 'static-text',
      x: 20,
      y: 20,
      width: 120,
      height: 7,
      pageNumber: activePageNumber,
      content: 'SECTION TITLE OR INSTRUCTION NOTE',
      fontFamily: 'Helvetica',
      fontSizePt: 11,
      fontWeight: 'bold',
      fontColor: '#1e3a8a',
      textAlign: 'left'
    };
    setCurrentTemplate(prev => ({ ...prev, fields: [...prev.fields, newField] }));
    setSelectedFieldId(id);
  };

  const handleAddDivider = () => {
    const id = 'f-div-' + Date.now().toString(36);
    const newField: StaticField = {
      id,
      name: 'Divider Line',
      label: 'Divider Line',
      type: 'divider',
      x: 20,
      y: 40,
      width: currentTemplate.widthMm - 40,
      height: 1,
      pageNumber: activePageNumber,
      dividerThicknessMm: 0.4,
      dividerColor: '#94a3b8'
    };
    setCurrentTemplate(prev => ({ ...prev, fields: [...prev.fields, newField] }));
    setSelectedFieldId(id);
  };

  // Background Image Scan Upload
  const handleBgUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCurrentTemplate(prev => ({
        ...prev,
        backgroundImageUrl: reader.result as string
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveBg = () => {
    setCurrentTemplate(prev => ({
      ...prev,
      backgroundImageUrl: undefined
    }));
  };

  const paperWidthPx = mmToScreenPx(currentTemplate.widthMm, zoom);
  const paperHeightPx = mmToScreenPx(currentTemplate.heightMm, zoom);

  return (
    <div 
      className="flex flex-col h-[calc(100vh-80px)] overflow-hidden bg-slate-200 dark:bg-slate-950 select-none"
      onMouseUp={handleMouseUp}
    >
      {/* Top Editor Toolbar */}
      <div className="h-12 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 flex items-center justify-between z-20">
        {/* Left: Add Tools */}
        <div className="flex items-center space-x-2">
          <button
            id="editor-add-text-btn"
            onClick={handleAddTextField}
            className="flex items-center space-x-1.5 px-2.5 py-1.5 bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 hover:bg-blue-100 rounded text-xs font-semibold border border-blue-200 dark:border-blue-800 cursor-pointer"
          >
            <Type className="w-3.5 h-3.5" />
            <span>+ Text Field</span>
          </button>

          <div className="relative group">
            <button
              id="editor-add-photo-btn"
              onClick={() => handleAddPhotoBox('passport')}
              className="flex items-center space-x-1.5 px-2.5 py-1.5 bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 hover:bg-amber-100 rounded text-xs font-semibold border border-amber-200 dark:border-amber-800 cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>+ Photo Box (35×45mm)</span>
            </button>
          </div>

          <button
            id="editor-add-static-btn"
            onClick={handleAddStaticLabel}
            className="flex items-center space-x-1.5 px-2 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 rounded text-xs font-medium cursor-pointer"
          >
            <span>+ Title</span>
          </button>

          <button
            id="editor-add-divider-btn"
            onClick={handleAddDivider}
            className="flex items-center space-x-1.5 px-2 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 rounded text-xs font-medium cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
            <span>+ Line</span>
          </button>

          <div className="h-5 w-[1px] bg-slate-300 dark:bg-slate-700 mx-1" />

          {/* Background scan upload */}
          <label className="flex items-center space-x-1 px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded cursor-pointer">
            <Upload className="w-3.5 h-3.5" />
            <span>{currentTemplate.backgroundImageUrl ? 'Change Scan' : 'Import Form Scan'}</span>
            <input type="file" accept="image/*" className="hidden" onChange={handleBgUpload} />
          </label>
          {currentTemplate.backgroundImageUrl && (
            <button
              onClick={handleRemoveBg}
              className="text-[10px] text-red-500 hover:underline cursor-pointer"
            >
              Remove Scan
            </button>
          )}

          {/* Text Size Increment/Decrement for Selected Text or Static Text Field */}
          {isTextOrStaticText && (
            <div className="flex items-center space-x-1.5 bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 px-2 py-1 rounded-md text-xs shadow-2xs">
              <span className="font-semibold text-blue-700 dark:text-blue-300 flex items-center space-x-1">
                <Type className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Text Size:</span>
              </span>
              <button
                type="button"
                onClick={() => handleUpdateSelectedFontSize(currentFieldFontSize - 1)}
                className="w-6 h-6 flex items-center justify-center bg-white dark:bg-slate-800 hover:bg-blue-100 hover:text-blue-700 dark:hover:bg-blue-900 border border-slate-300 dark:border-slate-700 rounded font-bold text-xs cursor-pointer active:scale-95 transition-all shadow-2xs"
                title="Decrease font size by 1pt (Shortcut: [ )"
              >
                <Minus className="w-3 h-3" />
              </button>
              <div className="flex items-center space-x-0.5">
                <input
                  type="number"
                  min="4"
                  max="72"
                  step="0.5"
                  value={currentFieldFontSize}
                  onChange={(e) => handleUpdateSelectedFontSize(parseFloat(e.target.value) || 10)}
                  className="w-12 text-center py-0.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded font-mono font-bold text-xs"
                />
                <span className="text-[10px] font-mono text-slate-500 font-bold">pt</span>
              </div>
              <button
                type="button"
                onClick={() => handleUpdateSelectedFontSize(currentFieldFontSize + 1)}
                className="w-6 h-6 flex items-center justify-center bg-white dark:bg-slate-800 hover:bg-blue-100 hover:text-blue-700 dark:hover:bg-blue-900 border border-slate-300 dark:border-slate-700 rounded font-bold text-xs cursor-pointer active:scale-95 transition-all shadow-2xs"
                title="Increase font size by 1pt (Shortcut: ] )"
              >
                <Plus className="w-3 h-3" />
              </button>
              <select
                value={currentFieldFontSize}
                onChange={(e) => handleUpdateSelectedFontSize(parseFloat(e.target.value))}
                className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded py-0.5 px-1 text-[11px] font-mono"
              >
                {[6, 7.5, 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32].map(sz => (
                  <option key={sz} value={sz}>{sz}pt</option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Center: Physical Unit & Snap Controls */}
        <div className="flex items-center space-x-3">
          {/* Unit selector */}
          <div className="flex items-center space-x-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded border border-slate-200 dark:border-slate-700">
            {(['mm', 'cm', 'in', 'pt', 'px'] as PhysicalUnit[]).map(u => (
              <button
                key={u}
                onClick={() => onUnitChange(u)}
                className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold cursor-pointer ${
                  unit === u
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {u}
              </button>
            ))}
          </div>

          {/* Snap toggle */}
          <div className="flex items-center space-x-1.5">
            <button
              onClick={() => setSnapEnabled(!snapEnabled)}
              className={`flex items-center space-x-1 px-2 py-1 rounded text-xs font-medium border cursor-pointer ${
                snapEnabled
                  ? 'bg-blue-50 dark:bg-blue-900/30 border-blue-300 dark:border-blue-700 text-blue-600 dark:text-blue-300'
                  : 'bg-transparent border-slate-300 dark:border-slate-700 text-slate-400'
              }`}
            >
              <Grid className="w-3 h-3" />
              <span>Snap ({gridSizeMm}mm)</span>
            </button>
          </div>

          {/* Zoom controls */}
          <div className="flex items-center space-x-1 text-slate-600 dark:text-slate-400">
            <button
              onClick={() => setZoom(prev => Math.max(0.4, roundTo(prev - 0.15, 2)))}
              className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded cursor-pointer"
              title="Zoom Out"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] font-mono font-bold w-12 text-center text-slate-800 dark:text-slate-200">
              {Math.round(zoom * 100)}%
            </span>
            <button
              onClick={() => setZoom(prev => Math.min(2.5, roundTo(prev + 0.15, 2)))}
              className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded cursor-pointer"
              title="Zoom In"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Right: Save & Fill buttons */}
        <div className="flex items-center space-x-2 relative">
          {showSavedToast && (
            <div className="absolute right-0 top-10 bg-emerald-600 text-white text-[11px] font-bold px-3 py-1.5 rounded shadow-md flex items-center space-x-1.5 z-50">
              <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse"></span>
              <span>Template Saved & Synced!</span>
            </div>
          )}
          <button
            id="editor-save-btn"
            onClick={handleSave}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-semibold shadow-xs cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save Template</span>
          </button>
          <button
            id="editor-test-fill-btn"
            onClick={() => {
              handleSave();
              onNavigateToFiller();
            }}
            className="flex items-center space-x-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded text-xs font-semibold shadow-xs cursor-pointer"
          >
            <span>Test In Fill Form</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Page Tabs Management Bar */}
      <div className="h-10 bg-slate-800 text-white px-4 flex items-center justify-between border-b border-slate-700 z-20 shrink-0">
        <div className="flex items-center space-x-2 overflow-x-auto">
          <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mr-1">
            Template Pages:
          </span>
          {Array.from({ length: maxPage }, (_, i) => i + 1).map(p => {
            const fieldCount = currentTemplate.fields.filter(f => (f.pageNumber || 1) === p).length;
            const isActive = activePageNumber === p;
            return (
              <button
                key={`page-tab-${p}`}
                onClick={() => scrollToPage(p)}
                className={`flex items-center space-x-1.5 px-3 py-1 rounded-md text-xs font-bold transition-all cursor-pointer ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-sm ring-2 ring-blue-400'
                    : 'bg-slate-700 text-slate-300 hover:bg-slate-600 hover:text-white'
                }`}
              >
                <span>Page {p}</span>
                {fieldCount > 0 && (
                  <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                    isActive ? 'bg-blue-800 text-blue-100' : 'bg-slate-800 text-slate-300'
                  }`}>
                    {fieldCount}
                  </span>
                )}
              </button>
            );
          })}

          <button
            onClick={handleAddPage}
            className="flex items-center space-x-1 px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded-md text-xs font-bold transition-all shadow-xs cursor-pointer ml-1"
            title="Add a new blank page to this template"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+ Add New Page</span>
          </button>
        </div>

        {/* Page Actions */}
        <div className="flex items-center space-x-2">
          <button
            onClick={() => handleDuplicatePage(activePageNumber)}
            className="flex items-center space-x-1 px-2.5 py-1 bg-slate-700 hover:bg-slate-600 text-slate-200 rounded text-xs font-medium cursor-pointer"
            title="Duplicate fields on current page into a new page"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Duplicate Page {activePageNumber}</span>
          </button>
          {maxPage > 1 && (
            <button
              onClick={() => handleDeletePage(activePageNumber)}
              className="flex items-center space-x-1 px-2.5 py-1 bg-red-900/60 hover:bg-red-800 text-red-200 rounded text-xs font-medium cursor-pointer"
              title="Delete current page"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete Page {activePageNumber}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Workspace: Rulers + Canvas + Sidebar */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Left & Top Ruler Corner */}
        <div className="absolute top-0 left-0 w-6 h-6 bg-slate-300 dark:bg-slate-800 z-30 border-r border-b border-slate-400 dark:border-slate-700 flex items-center justify-center text-[9px] font-mono text-slate-500">
          {unit}
        </div>

        {/* Top Horizontal Ruler */}
        <div className="absolute top-0 left-6 right-84 z-20 overflow-hidden bg-slate-100 dark:bg-slate-900 border-b border-slate-300 dark:border-slate-800">
          <div style={{ marginLeft: '24px' }}>
            <Ruler
              orientation="horizontal"
              lengthMm={currentTemplate.widthMm}
              zoom={zoom}
              unit={unit}
              cursorPosMm={cursorPos.xMm}
            />
          </div>
        </div>

        {/* Left Vertical Ruler */}
        <div className="absolute top-6 bottom-0 left-0 w-6 z-20 overflow-hidden bg-slate-100 dark:bg-slate-900 border-r border-slate-300 dark:border-slate-800">
          <div style={{ marginTop: '24px' }}>
            <Ruler
              orientation="vertical"
              lengthMm={currentTemplate.heightMm}
              zoom={zoom}
              unit={unit}
              cursorPosMm={cursorPos.yMm}
            />
          </div>
        </div>

        {/* Center Scrollable Canvas Viewport (Continuous Vertical Stack) */}
        <div
          ref={canvasContainerRef}
          className="flex-1 ml-6 mt-6 overflow-auto p-6 flex flex-col items-center space-y-10 cursor-default bg-slate-200/80 dark:bg-slate-950/80 scroll-smooth"
          onClick={() => setSelectedFieldId(null)}
        >
          {Array.from({ length: maxPage }, (_, i) => i + 1).map(pageNum => {
            const isPage1 = pageNum === 1;
            const pageFields = currentTemplate.fields.filter(f => (f.pageNumber || 1) === pageNum);
            const isActivePage = activePageNumber === pageNum;

            const isGradient = isPage1 && currentTemplate.pageLayout === 'half-page-bottom';
            const gradientValue = `linear-gradient(to bottom, #3f4d9b 0%, #3f4d9b 50%, ${currentTemplate.backgroundColor || '#ffe942'} 50%, ${currentTemplate.backgroundColor || '#ffe942'} 100%)`;
            const solidBgColor = isPage1
              ? (currentTemplate.backgroundColor || '#ffffff')
              : (pageNum === 2 || currentTemplate.backgroundColor ? (currentTemplate.backgroundColor || '#ffe942') : '#ffffff');

            const bgImageUrl = (currentTemplate.pageBackgrounds && currentTemplate.pageBackgrounds[pageNum])
              ? `url(${currentTemplate.pageBackgrounds[pageNum]})`
              : (isPage1 && currentTemplate.backgroundImageUrl ? `url(${currentTemplate.backgroundImageUrl})` : undefined);

            const computedBgImage = bgImageUrl
              ? (isGradient ? `${bgImageUrl}, ${gradientValue}` : bgImageUrl)
              : (isGradient ? gradientValue : undefined);

            return (
              <div 
                key={`editor-page-block-${pageNum}`} 
                id={`editor-paper-page-${pageNum}`}
                className="flex flex-col items-center group/page scroll-mt-6"
                onClick={(e) => {
                  e.stopPropagation();
                  setActivePageNumber(pageNum);
                }}
              >
                {/* Page Header Indicator Banner */}
                <div 
                  className={`flex items-center justify-between transition-all rounded-t-md px-3 py-1 shadow-xs border-t border-x ${
                    isActivePage
                      ? 'bg-slate-800 text-white border-blue-500'
                      : 'bg-slate-700/80 hover:bg-slate-700 text-slate-300 border-slate-600'
                  }`}
                  style={{ width: `${paperWidthPx}px` }}
                >
                  <div className="flex items-center space-x-2 text-xs font-bold font-mono">
                    <span className={`w-2.5 h-2.5 rounded-full ${isActivePage ? 'bg-emerald-400 ring-2 ring-emerald-300/40 animate-pulse' : 'bg-slate-400'}`} />
                    <span>PAGE {pageNum} OF {maxPage}</span>
                    {pageFields.length > 0 && (
                      <span className="text-[10px] bg-slate-900/80 text-blue-300 px-2 py-0.2 rounded-full font-sans font-normal">
                        {pageFields.length} {pageFields.length === 1 ? 'field' : 'fields'}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center space-x-2 text-[11px]">
                    {/* Page Rotation Control */}
                    <div className="flex items-center space-x-1 bg-slate-900/60 rounded px-1.5 py-0.5 border border-slate-700/50">
                      <span className="text-slate-400 text-[9px] font-medium">Rotate Page:</span>
                      <select
                        value={currentTemplate.pageRotations?.[pageNum] || 0}
                        onChange={(e) => {
                          e.stopPropagation();
                          handlePageRotationChange(pageNum, parseInt(e.target.value) || 0);
                        }}
                        className="bg-slate-800 border-none text-white text-[9px] font-semibold rounded px-1 py-0.2 focus:outline-none cursor-pointer"
                      >
                        <option value="0">0°</option>
                        <option value="90">90°</option>
                        <option value="180">180°</option>
                        <option value="270">270°</option>
                        <option value="360">360°</option>
                        <option value="45">45°</option>
                        <option value="135">135°</option>
                        <option value="225">225°</option>
                        <option value="315">315°</option>
                      </select>
                      <input
                        type="number"
                        min="0"
                        max="360"
                        value={currentTemplate.pageRotations?.[pageNum] || 0}
                        onChange={(e) => {
                          e.stopPropagation();
                          let angle = parseInt(e.target.value) || 0;
                          if (angle < 0) angle = 0;
                          if (angle > 360) angle = 360;
                          handlePageRotationChange(pageNum, angle);
                        }}
                        className="w-8 bg-slate-800 text-white text-[9px] font-mono rounded text-center focus:outline-none"
                      />
                      <span className="text-slate-400 text-[9px]">°</span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActivePageNumber(pageNum);
                      }}
                      className={`px-2 py-0.5 rounded text-[11px] font-semibold transition-all cursor-pointer ${
                        isActivePage ? 'bg-blue-600 text-white' : 'bg-slate-800 hover:bg-slate-600 text-slate-300'
                      }`}
                    >
                      {isActivePage ? 'Active Page' : 'Switch to Page'}
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDuplicatePage(pageNum);
                      }}
                      className="px-2 py-0.5 bg-slate-800 hover:bg-slate-600 text-slate-200 rounded text-[11px] font-medium transition-all cursor-pointer flex items-center space-x-1"
                      title="Duplicate this page into a new page"
                    >
                      <Copy className="w-3 h-3 text-slate-300" />
                      <span>Duplicate</span>
                    </button>
                    {maxPage > 1 && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDeletePage(pageNum);
                        }}
                        className="px-2 py-0.5 bg-red-950/70 hover:bg-red-800 text-red-200 rounded text-[11px] font-medium transition-all cursor-pointer flex items-center space-x-1"
                        title="Delete this page"
                      >
                        <Trash2 className="w-3 h-3 text-red-300" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Actual Scaled Form Paper Canvas for Page pageNum */}
                <div
                  ref={isPage1 ? paperRef : undefined}
                  id={isPage1 ? "editor-paper-canvas" : `editor-paper-canvas-p${pageNum}`}
                  className={`relative bg-white shadow-2xl transition-all border select-none ${
                    isActivePage ? 'border-blue-500 ring-2 ring-blue-500/30' : 'border-slate-300 hover:border-slate-400'
                  }`}
                  style={{
                    width: `${paperWidthPx}px`,
                    height: `${paperHeightPx}px`,
                    backgroundColor: isGradient ? undefined : solidBgColor,
                    backgroundImage: computedBgImage,
                    backgroundSize: '100% 100%',
                    backgroundRepeat: 'no-repeat',
                    transform: currentTemplate.pageRotations?.[pageNum] ? `rotate(${currentTemplate.pageRotations[pageNum]}deg)` : undefined,
                    transition: 'transform 0.3s ease'
                  }}
                  onMouseMove={handlePaperMouseMove}
                >
                  {/* Page 1-matched Royal Blue (#3f4d9b) 10mm Outer Border, 17mm Middle Divider Line & 10mm Vertical Middle Line on Page 2 */}
                  {pageNum === 2 && (
                    <>
                      <div 
                        className="absolute inset-0 pointer-events-none z-0"
                        style={{
                          border: `${mmToScreenPx(10, zoom)}px solid #3f4d9b`,
                          boxSizing: 'border-box'
                        }}
                      />
                      {/* Horizontal center line (17mm wide compared to 10mm outer border) */}
                      <div 
                        className="absolute pointer-events-none z-0"
                        style={{
                          top: `${mmToScreenPx(136.5, zoom)}px`,
                          left: `${mmToScreenPx(5, zoom)}px`,
                          right: `${mmToScreenPx(5, zoom)}px`,
                          height: `${mmToScreenPx(17, zoom)}px`,
                          backgroundColor: '#3f4d9b'
                        }}
                      />
                      {/* Vertical middle line (10mm wide, from middle of centre line to centre of bottom line) */}
                      <div 
                        className="absolute pointer-events-none z-0"
                        style={{
                          top: `${mmToScreenPx(145, zoom)}px`,
                          left: `${mmToScreenPx((currentTemplate.widthMm - 10) / 2, zoom)}px`,
                          width: `${mmToScreenPx(10, zoom)}px`,
                          height: `${mmToScreenPx(Math.max(0, currentTemplate.heightMm - 150), zoom)}px`,
                          backgroundColor: '#3f4d9b'
                        }}
                      />
                    </>
                  )}

                  {/* Center Fold indicator for half-page templates on Page 1 */}
                  {isPage1 && currentTemplate.pageLayout === 'half-page-bottom' && (
                    <div
                      className="absolute left-0 right-0 pointer-events-none z-10 flex items-center justify-center border-t-2 border-dashed border-amber-600/70"
                      style={{ top: '50%' }}
                    >
                      <span className="bg-amber-100 text-amber-900 border border-amber-400/80 px-2 py-0.5 rounded-full text-[9px] font-bold tracking-wider -translate-y-1/2 shadow-xs">
                        ✂ A4 CENTER FOLD (148.5 mm) • HALF-PAGE STARTS HERE
                      </span>
                    </div>
                  )}
                  {/* Grid overlay when snap is enabled */}
                  {snapEnabled && (
                    <div 
                      className="absolute inset-0 pointer-events-none opacity-25"
                      style={{
                        backgroundImage: `radial-gradient(circle, #64748b 0.75px, transparent 0.75px)`,
                        backgroundSize: `${mmToScreenPx(gridSizeMm, zoom)}px ${mmToScreenPx(gridSizeMm, zoom)}px`
                      }}
                    />
                  )}

                  {/* Render Fields belonging to pageNum */}
                  {pageFields.map(field => {
                    const isSelected = field.id === selectedFieldId;
                    const leftPx = mmToScreenPx(field.x, zoom);
                    const topPx = mmToScreenPx(field.y, zoom);
                    const widthPx = mmToScreenPx(field.width, zoom);
                    const heightPx = mmToScreenPx(field.height, zoom);

                    return (
                      <div
                        key={field.id}
                        id={`canvas-field-${field.id}`}
                        className={`absolute transition-colors cursor-move group ${
                          isSelected
                            ? 'ring-2 ring-blue-500 z-30'
                            : 'hover:ring-1 hover:ring-blue-400 z-10'
                        }`}
                        style={{
                          left: `${leftPx}px`,
                          top: `${topPx}px`,
                          width: `${widthPx}px`,
                          height: `${heightPx}px`,
                          transform: field.rotation ? `rotate(${field.rotation}deg)` : undefined,
                          transformOrigin: 'center center'
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActivePageNumber(pageNum);
                          setSelectedFieldId(field.id);
                        }}
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          setActivePageNumber(pageNum);
                          setSelectedFieldId(field.id);
                          setIsDragging(true);
                          setDragStart({
                            mouseX: e.clientX,
                            mouseY: e.clientY,
                            initialX: field.x,
                            initialY: field.y
                          });
                        }}
                      >
                        {/* Field Content Display based on type */}
                        {field.type === 'text' && (
                          <div 
                            className={`w-full h-full flex flex-col justify-center px-1 overflow-hidden ${
                              (field as TextField).borderStyle === 'box'
                                ? 'border border-slate-400 bg-blue-50/20'
                                : (field as TextField).borderStyle === 'bottom-line'
                                ? 'border-b border-slate-500 bg-transparent'
                                : 'bg-transparent'
                            }`}
                            style={{
                              fontFamily: (field as TextField).fontFamily || 'Helvetica',
                              fontSize: `${(field as TextField).fontSizePt * zoom * 1.1}px`,
                              color: (field as TextField).fontColor || '#000000',
                              fontWeight: (field as TextField).fontWeight || 'normal',
                              textAlign: (field as TextField).textAlign || 'left'
                            }}
                          >
                            <span className="truncate opacity-80 select-none">
                              {(field as TextField).defaultValue || (((field as TextField).borderStyle === 'box' && field.width <= 10) ? '' : `[${field.name}]`)}
                            </span>
                          </div>
                        )}

                        {field.type === 'image' && (
                          <div 
                            className={`w-full h-full flex flex-col items-center justify-center p-1 text-center bg-amber-50/50 border ${
                              (field as ImageField).borderStyle === 'dashed'
                                ? 'border-dashed border-amber-600'
                                : 'border-solid border-slate-800'
                            }`}
                          >
                            <ImageIcon className="w-4 h-4 text-amber-600 mb-0.5" />
                            <span className="text-[9px] font-bold text-slate-800 leading-tight">
                              {field.name}
                            </span>
                            <span className="text-[8px] font-mono text-amber-700 bg-amber-100/80 px-1 rounded mt-0.5">
                              {(field as ImageField).exactDimensionsLabel || `${field.width}×${field.height}mm`}
                            </span>
                          </div>
                        )}

                        {field.type === 'static-text' && (
                          <div 
                            className="w-full h-full flex items-center overflow-hidden"
                            style={{
                              fontFamily: (field as StaticField).fontFamily || 'Helvetica',
                              fontSize: `${((field as StaticField).fontSizePt || 11) * zoom * 1.1}px`,
                              fontWeight: (field as StaticField).fontWeight || 'normal',
                              color: (field as StaticField).fontColor || '#000000',
                              backgroundColor: (field as StaticField).backgroundColor || undefined,
                              borderRadius: (field as StaticField).borderRadiusMm ? `${mmToScreenPx((field as StaticField).borderRadiusMm || 0, zoom)}px` : undefined,
                              border: (field as StaticField).border || undefined,
                              justifyContent: (field as StaticField).textAlign === 'center' ? 'center' : (field as StaticField).textAlign === 'right' ? 'flex-end' : 'flex-start'
                            }}
                          >
                            <span className="w-full text-center">{(field as StaticField).content}</span>
                          </div>
                        )}

                        {field.type === 'static-image' && (
                          <div className="w-full h-full overflow-hidden pointer-events-none">
                            {(field as StaticField).imageUrl ? (
                              <img
                                src={(field as StaticField).imageUrl}
                                alt={field.name}
                                className="w-full h-full"
                                style={{ objectFit: (field as StaticField).fitMode || 'contain' }}
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-slate-100 text-slate-400 text-[9px]">
                                [Static Image]
                              </div>
                            )}
                          </div>
                        )}

                        {field.type === 'divider' && (
                          <div className="w-full h-full flex items-center justify-center">
                            <div 
                              style={{
                                width: field.height > field.width ? `${Math.max(1, ((field as StaticField).dividerThicknessMm || 0.4) * zoom * 3.78)}px` : '100%',
                                height: field.height > field.width ? '100%' : `${Math.max(1, ((field as StaticField).dividerThicknessMm || 0.4) * zoom * 3.78)}px`,
                                backgroundColor: (field as StaticField).dividerColor || '#000000'
                              }}
                            />
                          </div>
                        )}

                        {/* Selected Indicator Tag & Resize Handles */}
                        {isSelected && (
                          <>
                            {/* Name Badge */}
                            <div className="absolute -top-5 left-0 bg-blue-600 text-white text-[9px] font-mono px-1.5 py-0.5 rounded shadow-sm whitespace-nowrap pointer-events-none z-40">
                              {field.name} • {formatWithUnit(field.width, unit)} × {formatWithUnit(field.height, unit)}
                            </div>

                            {/* SE (Bottom-Right) Resize Handle */}
                            <div
                              className="absolute -bottom-1 -right-1 w-3 h-3 bg-blue-600 border border-white rounded-xs cursor-se-resize z-40"
                              onMouseDown={(e) => {
                                e.stopPropagation();
                                setIsResizing('se');
                                setResizeStart({
                                  mouseX: e.clientX,
                                  mouseY: e.clientY,
                                  initialW: field.width,
                                  initialH: field.height,
                                  initialX: field.x,
                                  initialY: field.y
                                });
                              }}
                            />
                            {/* E (Right) Resize Handle */}
                            <div
                              className="absolute top-1/2 -right-1 -translate-y-1/2 w-2.5 h-3 bg-blue-600 border border-white rounded-xs cursor-e-resize z-40"
                              onMouseDown={(e) => {
                                e.stopPropagation();
                                setIsResizing('e');
                                setResizeStart({
                                  mouseX: e.clientX,
                                  mouseY: e.clientY,
                                  initialW: field.width,
                                  initialH: field.height,
                                  initialX: field.x,
                                  initialY: field.y
                                });
                              }}
                            />
                            {/* S (Bottom) Resize Handle */}
                            <div
                              className="absolute -bottom-1 left-1/2 -translate-x-1/2 w-3 h-2.5 bg-blue-600 border border-white rounded-xs cursor-s-resize z-40"
                              onMouseDown={(e) => {
                                e.stopPropagation();
                                setIsResizing('s');
                                setResizeStart({
                                  mouseX: e.clientX,
                                  mouseY: e.clientY,
                                  initialW: field.width,
                                  initialH: field.height,
                                  initialX: field.x,
                                  initialY: field.y
                                });
                              }}
                            />
                          </>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>

        {/* Right Side Field Properties Inspector */}
        <FieldSidebar
          field={selectedField}
          unit={unit}
          maxPage={maxPage}
          onUpdateField={updateField}
          onDeleteField={deleteField}
          onDuplicateField={duplicateField}
        />
      </div>

      {/* Bottom Status Bar */}
      <div className="h-6 bg-slate-900 border-t border-slate-800 px-4 text-[11px] text-slate-400 flex items-center justify-between z-20">
        <div className="flex items-center space-x-3 font-mono">
          <span>Cursor: X: {formatWithUnit(cursorPos.xMm, unit)} | Y: {formatWithUnit(cursorPos.yMm, unit)}</span>
          <span>•</span>
          <span>Viewing Page {activePageNumber} of {maxPage} ({currentTemplate.widthMm} × {currentTemplate.heightMm} mm)</span>
          <span>•</span>
          <span>Total Fields: {currentTemplate.fields.length} ({currentTemplate.fields.filter(f => (f.pageNumber || 1) === activePageNumber).length} on Page {activePageNumber})</span>
        </div>
        <div className="flex items-center space-x-2 text-[10px] text-slate-500">
          <span>Shortcuts: Arrow keys = 1mm nudge • Shift+Arrow = 5mm • [ / ] = Font Size • Del = Delete</span>
        </div>
      </div>
    </div>
  );
};
