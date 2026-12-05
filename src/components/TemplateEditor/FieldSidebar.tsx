import React from 'react';
import { 
  TemplateField, 
  TextField, 
  ImageField, 
  StaticField, 
  PhysicalUnit 
} from '../../types';
import { fromMm, toMm, roundTo } from '../../utils/units';
import { 
  Type, 
  Image as ImageIcon, 
  Minus, 
  Plus,
  Trash2, 
  Copy, 
  Move, 
  Maximize2, 
  Sparkles,
  AlignLeft,
  AlignCenter,
  AlignRight
} from 'lucide-react';

interface FieldSidebarProps {
  field: TemplateField | null;
  unit: PhysicalUnit;
  dpi?: number;
  maxPage?: number;
  onUpdateField: (updated: TemplateField) => void;
  onDeleteField: (id: string) => void;
  onDuplicateField: (field: TemplateField) => void;
}

export const FieldSidebar: React.FC<FieldSidebarProps> = ({
  field,
  unit,
  dpi = 96,
  maxPage = 1,
  onUpdateField,
  onDeleteField,
  onDuplicateField
}) => {
  if (!field) {
    return (
      <div className="w-80 p-5 bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 text-slate-400 text-xs flex flex-col items-center justify-center text-center space-y-3">
        <Move className="w-8 h-8 text-slate-300 dark:text-slate-700" />
        <div>
          <div className="font-semibold text-slate-700 dark:text-slate-300">No Field Selected</div>
          <p className="text-[11px] text-slate-400 mt-1">
            Click on any field or photo box on the form canvas to inspect and edit its physical dimensions, aliases, and typography.
          </p>
        </div>
      </div>
    );
  }

  // Unit conversions for inputs
  const currentX = roundTo(fromMm(field.x, unit, dpi), 2);
  const currentY = roundTo(fromMm(field.y, unit, dpi), 2);
  const currentW = roundTo(fromMm(field.width, unit, dpi), 2);
  const currentH = roundTo(fromMm(field.height, unit, dpi), 2);

  const handleDimensionChange = (key: 'x' | 'y' | 'width' | 'height', rawVal: number) => {
    const valMm = toMm(rawVal, unit, dpi);
    onUpdateField({
      ...field,
      [key]: key === 'width' || key === 'height'
        ? Math.max(1, roundTo(valMm, 2))
        : roundTo(valMm, 2)
    });
  };

  const isText = field.type === 'text';
  const isImage = field.type === 'image';
  const isStatic = field.type === 'static-text' || field.type === 'divider';

  const tf = field as TextField;
  const imgField = field as ImageField;
  const sf = field as StaticField;

  return (
    <div className="w-84 bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 flex flex-col h-full overflow-y-auto text-xs">
      {/* Field Header */}
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
        <div className="flex items-center space-x-2">
          {isText && <Type className="w-4 h-4 text-blue-500" />}
          {isImage && <ImageIcon className="w-4 h-4 text-amber-500" />}
          {isStatic && <Minus className="w-4 h-4 text-slate-500" />}
          <span className="font-bold text-slate-800 dark:text-slate-200 truncate max-w-[150px]">
            {field.name || 'Field Inspector'}
          </span>
        </div>

        <div className="flex items-center space-x-1">
          <button
            onClick={() => onDuplicateField(field)}
            className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition-colors"
            title="Duplicate Field"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onDeleteField(field.id)}
            className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-900/30 rounded transition-colors"
            title="Delete Field"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="p-4 space-y-5">
        {/* Name & Label */}
        <div className="space-y-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Field System Identifier / Name
            </label>
            <input
              type="text"
              value={field.name}
              onChange={(e) => onUpdateField({ ...field, name: e.target.value })}
              className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Display Label
            </label>
            <input
              type="text"
              value={field.label}
              onChange={(e) => onUpdateField({ ...field, label: e.target.value })}
              className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Page Location
            </label>
            <select
              value={field.pageNumber || 1}
              onChange={(e) => onUpdateField({ ...field, pageNumber: parseInt(e.target.value) || 1 })}
              className="w-full px-2.5 py-1.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-blue-500"
            >
              {Array.from({ length: Math.max(1, maxPage, field.pageNumber || 1) }, (_, i) => i + 1).map(p => (
                <option key={`page-opt-${p}`} value={p}>
                  Page {p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Field Rotation (360° Angle)
            </label>
            <div className="flex items-center space-x-2">
              <input
                type="range"
                min="0"
                max="360"
                value={field.rotation || 0}
                onChange={(e) => onUpdateField({ ...field, rotation: parseInt(e.target.value) || 0 })}
                className="flex-1 accent-blue-600 cursor-pointer"
              />
              <input
                type="number"
                min="0"
                max="360"
                value={field.rotation || 0}
                onChange={(e) => {
                  let val = parseInt(e.target.value) || 0;
                  if (val < 0) val = 0;
                  if (val > 360) val = 360;
                  onUpdateField({ ...field, rotation: val });
                }}
                className="w-16 px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-slate-900 dark:text-slate-100 text-xs font-mono font-semibold"
              />
              <span className="text-slate-500 text-[11px]">°</span>
            </div>
            {/* Quick Presets */}
            <div className="flex items-center gap-1 mt-1.5">
              {[0, 90, 180, 270, 360].map((deg) => (
                <button
                  key={`preset-${deg}`}
                  type="button"
                  onClick={() => onUpdateField({ ...field, rotation: deg })}
                  className={`flex-1 py-1 text-[10px] font-mono font-bold rounded border cursor-pointer transition-colors ${
                    (field.rotation || 0) === deg
                      ? 'bg-blue-600 text-white border-blue-600'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700'
                  }`}
                >
                  {deg}°
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Physical Coordinates & Dimensions in active unit */}
        <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center space-x-1">
              <Maximize2 className="w-3.5 h-3.5 text-blue-500" />
              <span>Physical Dimensions ({unit})</span>
            </span>
            <span className="text-[10px] text-slate-400 font-mono">
              {roundTo(field.width, 1)} × {roundTo(field.height, 1)} mm
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] text-slate-500">X Position ({unit})</label>
              <input
                type="number"
                step="0.5"
                value={currentX}
                onChange={(e) => handleDimensionChange('x', parseFloat(e.target.value) || 0)}
                className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs font-mono"
              />
            </div>
            <div>
              <label className="text-[10px] text-slate-500">Y Position ({unit})</label>
              <input
                type="number"
                step="0.5"
                value={currentY}
                onChange={(e) => handleDimensionChange('y', parseFloat(e.target.value) || 0)}
                className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs font-mono"
              />
            </div>
            <div>
              <label className="text-[10px] text-slate-500">Width ({unit})</label>
              <input
                type="number"
                step="0.5"
                value={currentW}
                onChange={(e) => handleDimensionChange('width', parseFloat(e.target.value) || 1)}
                className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs font-mono"
              />
            </div>
            <div>
              <label className="text-[10px] text-slate-500">Height ({unit})</label>
              <input
                type="number"
                step="0.5"
                value={currentH}
                onChange={(e) => handleDimensionChange('height', parseFloat(e.target.value) || 1)}
                className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs font-mono"
              />
            </div>
          </div>
        </div>

        {/* IMAGE-SPECIFIC SETTINGS */}
        {isImage && (
          <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="font-semibold text-amber-600 dark:text-amber-400 flex items-center space-x-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Photo Box Presets & Crop Modes</span>
            </div>

            {/* Standard Official Dimension Presets */}
            <div>
              <label className="block text-[10px] text-slate-500 mb-1 font-medium">Standard Photo Presets</label>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onUpdateField({
                      ...imgField,
                      width: 35,
                      height: 45,
                      exactDimensionsLabel: '35 mm × 45 mm'
                    });
                  }}
                  className="px-2 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-slate-700 dark:text-slate-200 rounded text-[10px] font-medium border border-slate-200 dark:border-slate-700"
                >
                  35×45 mm<br/><span className="text-[9px] text-slate-400">Passport</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateField({
                      ...imgField,
                      width: 50.8,
                      height: 50.8,
                      exactDimensionsLabel: '2" × 2" (51×51mm)'
                    });
                  }}
                  className="px-2 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-slate-700 dark:text-slate-200 rounded text-[10px] font-medium border border-slate-200 dark:border-slate-700"
                >
                  2" × 2"<br/><span className="text-[9px] text-slate-400">US Visa</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateField({
                      ...imgField,
                      width: 25,
                      height: 30,
                      exactDimensionsLabel: '25 mm × 30 mm'
                    });
                  }}
                  className="px-2 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-amber-100 dark:hover:bg-amber-900/40 text-slate-700 dark:text-slate-200 rounded text-[10px] font-medium border border-slate-200 dark:border-slate-700"
                >
                  25×30 mm<br/><span className="text-[9px] text-slate-400">ID Card</span>
                </button>
              </div>
            </div>

            {/* Fit Mode */}
            <div>
              <label className="block text-[10px] text-slate-500 mb-1">Image Fit & Resize Mode</label>
              <select
                value={imgField.fitMode || 'crop'}
                onChange={(e) => onUpdateField({ ...imgField, fitMode: e.target.value as any })}
                className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs"
              >
                <option value="crop">Crop to Fill (Preserves Aspect Ratio, No Distortion)</option>
                <option value="fit">Fit Inside (Preserves Aspect Ratio, Adds Padding)</option>
                <option value="fill">Stretch Fill (Distorts to exact box)</option>
              </select>
            </div>

            {/* Placeholder Text */}
            <div>
              <label className="block text-[10px] text-slate-500 mb-1">Box Label / Notice</label>
              <textarea
                rows={2}
                value={imgField.placeholderText || ''}
                onChange={(e) => onUpdateField({ ...imgField, placeholderText: e.target.value })}
                className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs"
                placeholder="e.g. Affix 35mm × 45mm Photograph"
              />
            </div>
          </div>
        )}

        {/* TEXT-SPECIFIC SETTINGS */}
        {isText && (
          <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="font-semibold text-blue-600 dark:text-blue-400 flex items-center space-x-1">
              <Type className="w-3.5 h-3.5" />
              <span>Typography & Formatting</span>
            </div>

            {/* Aliases for Smart Text Recognition */}
            <div>
              <label className="block text-[10px] text-slate-500 mb-1 font-medium">
                Auto-Recognition Aliases (comma separated)
              </label>
              <input
                type="text"
                value={(tf.aliases || []).join(', ')}
                onChange={(e) => {
                  const arr = e.target.value.split(',').map(s => s.trim()).filter(Boolean);
                  onUpdateField({ ...tf, aliases: arr });
                }}
                className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs"
                placeholder="Name, Full Name, Candidate Name"
              />
              <p className="text-[10px] text-slate-400 mt-1">
                Pasted text matching any alias automatically places its value here.
              </p>
            </div>

            {/* Font Family & Size */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-slate-500">Font</label>
                <select
                  value={tf.fontFamily || 'Helvetica'}
                  onChange={(e) => onUpdateField({ ...tf, fontFamily: e.target.value })}
                  className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs"
                >
                  <option value="Helvetica">Helvetica / Arial</option>
                  <option value="Noto Sans Gujarati, sans-serif">Noto Sans Gujarati</option>
                  <option value="Times">Times New Roman</option>
                  <option value="Courier">Courier / Monospace</option>
                </select>
              </div>
              <div>
                <div className="flex items-center justify-between mb-0.5">
                  <label className="text-[10px] text-slate-500">Size (pt)</label>
                  <span className="text-[10px] font-mono text-blue-600 dark:text-blue-400 font-bold">{tf.fontSizePt || 10}pt</span>
                </div>
                <div className="flex items-center space-x-1">
                  <button
                    type="button"
                    title="Decrease font size by 1pt (A-)"
                    onClick={() => {
                      const cur = tf.fontSizePt || 10;
                      const next = Math.max(4, Math.round((cur - 1) * 10) / 10);
                      onUpdateField({ ...tf, fontSizePt: next });
                    }}
                    className="w-7 h-7 flex items-center justify-center bg-slate-200 hover:bg-blue-100 hover:text-blue-700 dark:bg-slate-700 dark:hover:bg-slate-600 rounded text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <input
                    type="number"
                    min="4"
                    max="72"
                    step="0.5"
                    value={tf.fontSizePt || 10}
                    onChange={(e) => onUpdateField({ ...tf, fontSizePt: parseFloat(e.target.value) || 10 })}
                    className="w-full text-center px-1 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs font-mono font-bold"
                  />
                  <button
                    type="button"
                    title="Increase font size by 1pt (A+)"
                    onClick={() => {
                      const cur = tf.fontSizePt || 10;
                      const next = Math.min(72, Math.round((cur + 1) * 10) / 10);
                      onUpdateField({ ...tf, fontSizePt: next });
                    }}
                    className="w-7 h-7 flex items-center justify-center bg-slate-200 hover:bg-blue-100 hover:text-blue-700 dark:bg-slate-700 dark:hover:bg-slate-600 rounded text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>

            {/* Quick Font Size Presets */}
            <div>
              <label className="text-[10px] text-slate-500 mb-1 block">Quick Font Size Presets</label>
              <div className="flex flex-wrap gap-1">
                {[6, 7.5, 8, 9, 10, 11, 12, 14, 16, 18, 22, 28].map(sz => (
                  <button
                    key={`tf-preset-${sz}`}
                    type="button"
                    onClick={() => onUpdateField({ ...tf, fontSizePt: sz })}
                    className={`px-1.5 py-0.5 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                      tf.fontSizePt === sz
                        ? 'bg-blue-600 text-white border-blue-600 font-bold'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {sz}pt
                  </button>
                ))}
              </div>
            </div>

            {/* Alignment & Weight */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-slate-500">Alignment</label>
                <div className="flex items-center space-x-1 mt-0.5">
                  {(['left', 'center', 'right'] as const).map(align => (
                    <button
                      key={align}
                      type="button"
                      onClick={() => onUpdateField({ ...tf, textAlign: align })}
                      className={`flex-1 py-1 flex items-center justify-center rounded border ${
                        tf.textAlign === align
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {align === 'left' && <AlignLeft className="w-3 h-3" />}
                      {align === 'center' && <AlignCenter className="w-3 h-3" />}
                      {align === 'right' && <AlignRight className="w-3 h-3" />}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-[10px] text-slate-500">Transform</label>
                <select
                  value={tf.transform || 'none'}
                  onChange={(e) => onUpdateField({ ...tf, transform: e.target.value as any })}
                  className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs mt-0.5"
                >
                  <option value="none">As Typed</option>
                  <option value="uppercase">UPPERCASE</option>
                  <option value="capitalize">Capitalize Words</option>
                  <option value="lowercase">lowercase</option>
                </select>
              </div>
            </div>

            {/* Text Wrapping & Border Box */}
            <div className="space-y-1.5 pt-1">
              <label className="flex items-center space-x-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tf.wrapText || false}
                  onChange={(e) => onUpdateField({ ...tf, wrapText: e.target.checked })}
                  className="rounded text-blue-600"
                />
                <span className="text-slate-700 dark:text-slate-300">Enable multi-line text wrapping</span>
              </label>

              <div className="pt-2">
                <label className="text-[10px] text-slate-500">Field Visual Border</label>
                <select
                  value={tf.borderStyle || 'box'}
                  onChange={(e) => onUpdateField({ ...tf, borderStyle: e.target.value as any })}
                  className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs mt-0.5"
                >
                  <option value="box">Full Rectangular Box</option>
                  <option value="bottom-line">Underline Style</option>
                  <option value="dotted-box">Dotted Box</option>
                  <option value="none">Clean (No Border)</option>
                </select>
              </div>
            </div>
          </div>
        )}

        {/* STATIC TEXT SETTINGS */}
        {isStatic && field.type === 'static-text' && (
          <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            <div className="font-semibold text-blue-600 dark:text-blue-400 flex items-center space-x-1">
              <Type className="w-3.5 h-3.5" />
              <span>Static Text & Typography</span>
            </div>

            <div>
              <label className="block text-[10px] text-slate-500 mb-1 font-medium">Text Content</label>
              <textarea
                rows={3}
                value={sf.content || ''}
                onChange={(e) => onUpdateField({ ...sf, content: e.target.value })}
                className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs"
              />
            </div>

            {/* Font Family & Size */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] text-slate-500">Font</label>
                <select
                  value={sf.fontFamily || 'Helvetica'}
                  onChange={(e) => onUpdateField({ ...sf, fontFamily: e.target.value })}
                  className="w-full px-2 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs"
                >
                  <option value="Helvetica">Helvetica / Arial</option>
                  <option value="Noto Sans Gujarati, sans-serif">Noto Sans Gujarati</option>
                  <option value="Times">Times New Roman</option>
                  <option value="Courier">Courier / Monospace</option>
                </select>
              </div>
              <div>
                <div className="flex items-center justify-between mb-0.5">
                  <label className="text-[10px] text-slate-500">Size (pt)</label>
                  <span className="text-[10px] font-mono text-blue-600 dark:text-blue-400 font-bold">{sf.fontSizePt || 11}pt</span>
                </div>
                <div className="flex items-center space-x-1">
                  <button
                    type="button"
                    title="Decrease font size by 1pt (A-)"
                    onClick={() => {
                      const cur = sf.fontSizePt || 11;
                      const next = Math.max(4, Math.round((cur - 1) * 10) / 10);
                      onUpdateField({ ...sf, fontSizePt: next });
                    }}
                    className="w-7 h-7 flex items-center justify-center bg-slate-200 hover:bg-blue-100 hover:text-blue-700 dark:bg-slate-700 dark:hover:bg-slate-600 rounded text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <input
                    type="number"
                    min="4"
                    max="72"
                    step="0.5"
                    value={sf.fontSizePt || 11}
                    onChange={(e) => onUpdateField({ ...sf, fontSizePt: parseFloat(e.target.value) || 11 })}
                    className="w-full text-center px-1 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs font-mono font-bold"
                  />
                  <button
                    type="button"
                    title="Increase font size by 1pt (A+)"
                    onClick={() => {
                      const cur = sf.fontSizePt || 11;
                      const next = Math.min(72, Math.round((cur + 1) * 10) / 10);
                      onUpdateField({ ...sf, fontSizePt: next });
                    }}
                    className="w-7 h-7 flex items-center justify-center bg-slate-200 hover:bg-blue-100 hover:text-blue-700 dark:bg-slate-700 dark:hover:bg-slate-600 rounded text-xs font-bold transition-colors cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>

            {/* Quick Size Presets for Static Text */}
            <div>
              <label className="text-[10px] text-slate-500 mb-1 block">Quick Font Size Presets</label>
              <div className="flex flex-wrap gap-1">
                {[6, 7.5, 8, 9, 10, 11, 12, 14, 16, 18, 22, 28].map(sz => (
                  <button
                    key={`sf-preset-${sz}`}
                    type="button"
                    onClick={() => onUpdateField({ ...sf, fontSizePt: sz })}
                    className={`px-1.5 py-0.5 text-[10px] font-mono rounded border transition-colors cursor-pointer ${
                      (sf.fontSizePt || 11) === sz
                        ? 'bg-blue-600 text-white border-blue-600 font-bold'
                        : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {sz}pt
                  </button>
                ))}
              </div>
            </div>

            {/* Alignment, Weight & Color */}
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-[10px] text-slate-500">Align</label>
                <div className="flex items-center space-x-0.5 mt-0.5">
                  {(['left', 'center', 'right'] as const).map(align => (
                    <button
                      key={align}
                      type="button"
                      onClick={() => onUpdateField({ ...sf, textAlign: align })}
                      className={`flex-1 py-1 flex items-center justify-center rounded border ${
                        sf.textAlign === align
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {align === 'left' && <AlignLeft className="w-3 h-3" />}
                      {align === 'center' && <AlignCenter className="w-3 h-3" />}
                      {align === 'right' && <AlignRight className="w-3 h-3" />}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="text-[10px] text-slate-500">Weight</label>
                <select
                  value={sf.fontWeight || 'normal'}
                  onChange={(e) => onUpdateField({ ...sf, fontWeight: e.target.value as any })}
                  className="w-full px-1.5 py-1 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded text-xs mt-0.5"
                >
                  <option value="normal">Normal</option>
                  <option value="600">Semibold</option>
                  <option value="bold">Bold</option>
                </select>
              </div>
              <div>
                <label className="text-[10px] text-slate-500">Color</label>
                <input
                  type="color"
                  value={sf.fontColor || '#000000'}
                  onChange={(e) => onUpdateField({ ...sf, fontColor: e.target.value })}
                  className="w-full h-7 px-1 py-0.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded cursor-pointer mt-0.5"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
