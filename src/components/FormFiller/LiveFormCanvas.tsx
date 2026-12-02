import React from 'react';
import { 
  FormTemplate, 
  FilledFormRecord, 
  TextField, 
  ImageField, 
  StaticField, 
  ImageCropData 
} from '../../types';
import { mmToScreenPx } from '../../utils/units';
import { getSegmentedBoxChars, cleanDateOnly } from '../../utils/smartMatcher';
import { 
  Crop, 
  Upload, 
  Sparkles, 
  Camera, 
  CheckCircle2, 
  AlertCircle,
  ClipboardPaste 
} from 'lucide-react';

interface LiveFormCanvasProps {
  template: FormTemplate;
  values: Record<string, string>;
  images: Record<string, ImageCropData>;
  zoom: number;
  highlightedFieldId?: string | null;
  onSelectField?: (fieldId: string) => void;
  onChangeValue?: (fieldId: string, value: string) => void;
  onOpenCropModal: (field: ImageField) => void;
  onUploadImageForField: (field: ImageField, file: File) => void;
}

const LABEL_TO_CHECKBOX_MAP: Record<string, string> = {
  'jc-p2-lbl-nomadic-denotified': 'jc-p2-chk-nomadic-denotified',
  'jc-p2-lbl-housing-new': 'jc-p2-chk-housing-new',
  'jc-p2-lbl-female-head-new': 'jc-p2-chk-female-head-new',
  'jc-p2-lbl-farmer-new': 'jc-p2-chk-farmer-new',
  'jc-p2-lbl-disabled-head-new': 'jc-p2-chk-disabled-head-new',
  'jc-p2-lbl-forest-new': 'jc-p2-chk-forest-new',
  'jc-p2-lbl-land-reform-new': 'jc-p2-chk-land-reform-new',
  'jc-p2-lbl-personal-yes': 'jc-p2-chk-personal-yes',
  'jc-p2-lbl-personal-no': 'jc-p2-chk-personal-no'
};

const isCheckboxField = (f: TextField): boolean => {
  return f.id.includes('chk') ||
    (f.width <= 7 && f.height <= 7 && f.borderStyle === 'box') ||
    f.name.toLowerCase().includes('checkbox');
};

export const LiveFormCanvas: React.FC<LiveFormCanvasProps> = ({
  template,
  values,
  images,
  zoom,
  highlightedFieldId,
  onSelectField,
  onChangeValue,
  onOpenCropModal,
  onUploadImageForField
}) => {
  const paperWidthPx = mmToScreenPx(template.widthMm, zoom);
  const paperHeightPx = mmToScreenPx(template.heightMm, zoom);

  const handleToggleCheckbox = (chkId: string) => {
    if (!onChangeValue) return;
    const currentVal = values[chkId] || '';
    const isChecked = currentVal === '✓' || currentVal === 'true' || currentVal === 'yes' || currentVal === '1';
    const nextVal = isChecked ? '' : '✓';
    
    onChangeValue(chkId, nextVal);

    // Mutual exclusivity for Yes/No radio checkboxes
    if (chkId === 'jc-p2-chk-personal-yes' && nextVal === '✓') {
      onChangeValue('jc-p2-chk-personal-no', '');
    } else if (chkId === 'jc-p2-chk-personal-no' && nextVal === '✓') {
      onChangeValue('jc-p2-chk-personal-yes', '');
    }

    if (onSelectField) onSelectField(chkId);
  };

  const isHalfPageBottom = template.pageLayout === 'half-page-bottom';
  const maxPage = Math.max(1, template.pageCount || 1, ...template.fields.map(f => f.pageNumber || 1));
  const pagesList = Array.from({ length: maxPage }, (_, i) => i + 1);

  return (
    <div className="flex flex-col items-center space-y-8 pb-12">
      {/* Sticky Quick-Jump Bar for Multi-Page Navigation */}
      {maxPage > 1 && (
        <div className="sticky top-2 z-30 flex items-center space-x-2 bg-slate-900/90 backdrop-blur-md text-white px-3.5 py-1.5 rounded-full shadow-xl border border-slate-700/80 text-xs font-semibold">
          <span className="text-slate-400 text-[10px] uppercase font-mono tracking-wider mr-1">Page Navigation:</span>
          {pagesList.map(pNum => {
            const pageLabel = pNum === 1 
              ? 'Page 1: Registration' 
              : pNum === 2 
              ? 'Page 2: Family 1–3' 
              : pNum === 3 
              ? 'Page 3: Family 4–6' 
              : `Page ${pNum}`;

            return (
              <button
                key={pNum}
                onClick={() => {
                  const targetEl = document.getElementById(pNum === 1 ? 'live-form-preview-paper' : `live-form-preview-paper-page-${pNum}`);
                  if (targetEl) {
                    targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }
                }}
                className="px-3 py-1 rounded-full bg-slate-800 hover:bg-blue-600 text-slate-200 hover:text-white transition-all cursor-pointer text-[11px] font-medium flex items-center space-x-1.5 shadow-sm"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-amber-400" />
                <span>{pageLabel}</span>
              </button>
            );
          })}
        </div>
      )}

      {pagesList.map(pageNum => {
        const pageFields = template.fields.filter(f => (f.pageNumber || 1) === pageNum);
        const isPage1 = pageNum === 1;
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
          <div key={`page-${pageNum}`} className="relative flex flex-col items-center">
            {maxPage > 1 && (
              <div className="mb-2 px-3.5 py-1 bg-slate-800 text-white rounded-full text-[11px] font-bold shadow-md flex items-center space-x-2">
                <span className="w-2 h-2 rounded-full bg-amber-400"></span>
                <span>PAGE {pageNum} OF {maxPage}</span>
                <span className="text-slate-300 font-normal">
                  {pageNum === 1 && '• JOB CARD REGISTRATION DETAILS'}
                  {pageNum === 2 && '• FAMILY MEMBER DETAILS (સભ્યોની વિગત - ૧ થી ૬)'}
                </span>
              </div>
            )}

            <div 
              id={isPage1 ? "live-form-preview-paper" : `live-form-preview-paper-page-${pageNum}`}
              className="relative shadow-2xl transition-all border border-slate-300 mx-auto select-none rounded-xs overflow-hidden"
              style={{
                width: `${paperWidthPx}px`,
                height: `${paperHeightPx}px`,
                backgroundColor: isGradient ? undefined : solidBgColor,
                backgroundImage: computedBgImage,
                backgroundSize: '100% 100%',
                backgroundRepeat: 'no-repeat',
                transform: template.pageRotations?.[pageNum] ? `rotate(${template.pageRotations[pageNum]}deg)` : undefined,
                transition: 'transform 0.3s ease'
              }}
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
                  <div 
                    className="absolute pointer-events-none z-0"
                    style={{
                      top: `${mmToScreenPx(145, zoom)}px`,
                      left: `${mmToScreenPx((template.widthMm - 10) / 2, zoom)}px`,
                      width: `${mmToScreenPx(10, zoom)}px`,
                      height: `${mmToScreenPx(Math.max(0, template.heightMm - 150), zoom)}px`,
                      backgroundColor: '#3f4d9b'
                    }}
                  />
                </>
              )}

              {/* Visual Center Fold indicator for half-page bottom layout */}
              {isPage1 && isHalfPageBottom && (
                <div 
                  className="absolute left-0 right-0 pointer-events-none z-10 flex items-center justify-center border-t-2 border-dashed border-amber-600/70"
                  style={{ top: '50%' }}
                >
                  <span className="bg-amber-100 text-amber-900 border border-amber-400/80 px-3 py-0.5 rounded-full text-[9px] font-bold tracking-wider -translate-y-1/2 shadow-xs flex items-center space-x-1">
                    <span>✂ A4 CENTER FOLD (148.5 mm)</span>
                    <span className="opacity-60">•</span>
                    <span>HALF-PAGE FORM PLACED BELOW</span>
                  </span>
                </div>
              )}

              {/* Render fields for this page */}
              {pageFields.map(field => {
        const leftPx = mmToScreenPx(field.x, zoom);
        const topPx = mmToScreenPx(field.y, zoom);
        const widthPx = mmToScreenPx(field.width, zoom);
        const heightPx = mmToScreenPx(field.height, zoom);
        const isHighlighted = field.id === highlightedFieldId;

        if (field.type === 'static-text') {
          const sf = field as StaticField;
          const linkedCheckboxId = LABEL_TO_CHECKBOX_MAP[sf.id];
          const isLinkedLabel = !!linkedCheckboxId;

          return (
            <div
              key={sf.id}
              onClick={isLinkedLabel ? (e) => {
                e.stopPropagation();
                handleToggleCheckbox(linkedCheckboxId);
              } : undefined}
              title={isLinkedLabel ? 'Click to toggle tick (✓)' : undefined}
              className={`absolute flex items-center overflow-hidden ${
                isLinkedLabel
                  ? 'cursor-pointer hover:text-blue-800 hover:underline select-none z-10 transition-colors'
                  : 'pointer-events-none'
              }`}
              style={{
                left: `${leftPx}px`,
                top: `${topPx}px`,
                width: `${widthPx}px`,
                height: `${heightPx}px`,
                fontFamily: sf.fontFamily || 'Helvetica',
                fontSize: `${(sf.fontSizePt || 11) * zoom * 1.1}px`,
                fontWeight: sf.fontWeight || 'normal',
                color: sf.fontColor || '#0f172a',
                backgroundColor: sf.backgroundColor || undefined,
                borderRadius: sf.borderRadiusMm ? `${mmToScreenPx(sf.borderRadiusMm, zoom)}px` : undefined,
                border: sf.border || undefined,
                justifyContent: sf.textAlign === 'center' ? 'center' : sf.textAlign === 'right' ? 'flex-end' : 'flex-start',
                transform: sf.rotation ? `rotate(${sf.rotation}deg)` : undefined,
                transformOrigin: 'center center'
              }}
            >
              <span style={{ width: '100%', textAlign: sf.textAlign || 'left', whiteSpace: 'nowrap' }}>{sf.content}</span>
            </div>
          );
        }

        if (field.type === 'static-image') {
          const sif = field as StaticField;
          return (
            <div
              key={sif.id}
              className="absolute pointer-events-none overflow-hidden"
              style={{
                left: `${leftPx}px`,
                top: `${topPx}px`,
                width: `${widthPx}px`,
                height: `${heightPx}px`,
                transform: sif.rotation ? `rotate(${sif.rotation}deg)` : undefined,
                transformOrigin: 'center center'
              }}
            >
              {sif.imageUrl && (
                <img
                  src={sif.imageUrl}
                  alt={sif.name}
                  className="w-full h-full"
                  style={{ objectFit: sif.fitMode || 'contain' }}
                  crossOrigin={sif.imageUrl.startsWith('http') && !sif.imageUrl.startsWith(window.location.origin) ? 'anonymous' : undefined}
                />
              )}
            </div>
          );
        }

        if (field.type === 'divider') {
          const df = field as StaticField;
          const isVertical = df.height > df.width;
          return (
            <div
              key={df.id}
              className="absolute pointer-events-none flex items-center justify-center"
              style={{
                left: `${leftPx}px`,
                top: `${topPx}px`,
                width: `${widthPx}px`,
                height: `${heightPx}px`,
                transform: df.rotation ? `rotate(${df.rotation}deg)` : undefined,
                transformOrigin: 'center center'
              }}
            >
              <div 
                style={{
                  width: isVertical ? `${Math.max(1, ((df.dividerThicknessMm || 0.4) * zoom * 3.78))}px` : '100%',
                  height: isVertical ? '100%' : `${Math.max(1, ((df.dividerThicknessMm || 0.4) * zoom * 3.78))}px`,
                  backgroundColor: df.dividerColor || '#1e3a8a'
                }}
              />
            </div>
          );
        }

        if (field.type === 'text') {
          const tf = field as TextField;
          let rawVal = values[tf.id] !== undefined ? values[tf.id] : (tf.defaultValue || '');

          // Extra safety: Never render 'household' or 'Head of Household' in Job Card number boxes
          if ((tf.id === 'jc-val-number' || tf.id === 'jc-val-digits') && 
              (rawVal.toLowerCase().includes('household') || rawVal.toLowerCase().includes('head') || !/\d/.test(rawVal))) {
            rawVal = tf.defaultValue || 'GJ-22-007-017-001/123';
          }

          // Registration Date / Issue Date: format cleanly to date only like 12/4/2007
          if (tf.id === 'jc-val-date' && rawVal) {
            const clean = cleanDateOnly(rawVal);
            if (clean) rawVal = clean;
          }

          if (tf.transform === 'uppercase') rawVal = rawVal.toUpperCase();
          else if (tf.transform === 'lowercase') rawVal = rawVal.toLowerCase();
          else if (tf.transform === 'capitalize') {
            rawVal = rawVal.replace(/\b\w/g, l => l.toUpperCase());
          }

          // Special Segmented Box rendering (e.g. 13 boxes [GJ + 11 digits] + 4 boxes for Job Card)
          if (tf.borderStyle === 'segmented-boxes' && tf.boxGroups && tf.boxGroups.length > 0) {
            // For Job Card digit boxes, ALWAYS ensure it matches the above Job Card Number field
            const rawBoxVal = (tf.id === 'jc-val-digits' ? (values['jc-val-number'] || rawVal) : rawVal) || '';
            const effectiveGroups =
              tf.boxGroups.length === 2 && tf.boxGroups[0] === 11 && tf.boxGroups[1] === 4
                ? [13, 4]
                : tf.boxGroups;
            const boxChars = getSegmentedBoxChars(rawBoxVal, effectiveGroups);
            let globalCharIdx = 0;
            const groupGapPx = mmToScreenPx(tf.boxGapMm || 6, zoom);

            return (
              <div
                key={tf.id}
                id={`live-field-${tf.id}`}
                onClick={() => onSelectField && onSelectField(tf.id)}
                className={`absolute cursor-pointer transition-all flex items-center ${
                  isHighlighted ? 'ring-2 ring-blue-500 bg-blue-50/40 z-20' : 'hover:ring-1 hover:ring-blue-400'
                }`}
                style={{
                  left: `${leftPx}px`,
                  top: `${topPx}px`,
                  width: `${widthPx}px`,
                  height: `${heightPx}px`,
                  transform: tf.rotation ? `rotate(${tf.rotation}deg)` : undefined,
                  transformOrigin: 'center center'
                }}
              >
                <div className="flex items-center space-x-0" style={{ gap: `${groupGapPx}px` }}>
                  {effectiveGroups.map((groupCount, gIdx) => (
                    <div key={`group-${gIdx}`} className="flex items-center">
                      {Array.from({ length: groupCount }).map((_, bIdx) => {
                        const char = boxChars[globalCharIdx++] || '';
                        return (
                          <div
                            key={`box-${gIdx}-${bIdx}`}
                            className="bg-white/95 border border-slate-900 flex items-center justify-center -ml-[1px] first:ml-0 shadow-2xs font-mono font-bold"
                            style={{
                              width: `${mmToScreenPx(6.2, zoom)}px`,
                              height: `${heightPx}px`,
                              fontSize: `${(tf.fontSizePt || 10.5) * zoom * 1.1}px`,
                              color: tf.fontColor || '#0f172a'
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

          const isCheckbox = isCheckboxField(tf);
          const isChecked = rawVal === '✓' || rawVal === 'true' || rawVal === 'yes' || rawVal === '1';

          if (isCheckbox) {
            return (
              <div
                key={tf.id}
                id={`live-field-${tf.id}`}
                title={isChecked ? `${tf.name}: Click to uncheck` : `${tf.name}: Click to tick (✓)`}
                onClick={(e) => {
                  e.stopPropagation();
                  handleToggleCheckbox(tf.id);
                }}
                className={`absolute cursor-pointer transition-all flex items-center justify-center bg-white border border-slate-900 rounded-2xs shadow-2xs group ${
                  isHighlighted ? 'ring-2 ring-blue-500 z-20' : 'hover:border-blue-600 hover:ring-2 hover:ring-blue-400'
                }`}
                style={{
                  left: `${leftPx}px`,
                  top: `${topPx}px`,
                  width: `${widthPx}px`,
                  height: `${heightPx}px`,
                  transform: tf.rotation ? `rotate(${tf.rotation}deg)` : undefined,
                  transformOrigin: 'center center'
                }}
              >
                {isChecked ? (
                  <svg 
                    className="w-full h-full p-[1px] text-[#002570]" 
                    viewBox="0 0 24 24" 
                    fill="none" 
                    stroke="currentColor" 
                    strokeWidth="4" 
                    strokeLinecap="round" 
                    strokeLinejoin="round"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                ) : (
                  <div className="w-full h-full opacity-0 group-hover:opacity-40 transition-opacity flex items-center justify-center text-blue-600 font-bold text-xs select-none">
                    ✓
                  </div>
                )}
                
                {/* Tooltip on hover */}
                <div className="absolute -top-5 left-1/2 -translate-x-1/2 hidden group-hover:flex items-center space-x-1 bg-slate-900 text-white text-[9px] px-1.5 py-0.5 rounded shadow-sm z-30 pointer-events-none whitespace-nowrap">
                  <span>{isChecked ? 'Ticked (✓)' : 'Click to tick (✓)'}</span>
                </div>
              </div>
            );
          }

          const displayVal = rawVal ? `${tf.prefix || ''}${rawVal}${tf.suffix || ''}` : '';
          const hasValue = !!displayVal;

          // Responsive auto-fit font size so the whole name/value is always fully visible without truncation
          let effectiveFontSizePt = tf.fontSizePt || 11;
          if (!tf.wrapText && displayVal && tf.width > 0) {
            const approxCharWidthMm = effectiveFontSizePt * 0.20;
            const textWidthMm = displayVal.length * approxCharWidthMm;
            if (textWidthMm > tf.width - 2) {
              const scale = (tf.width - 2) / textWidthMm;
              effectiveFontSizePt = Math.max(7.5, Math.round(effectiveFontSizePt * scale * 10) / 10);
            }
          }

          return (
            <div
              key={tf.id}
              id={`live-field-${tf.id}`}
              onClick={() => onSelectField && onSelectField(tf.id)}
              className={`absolute cursor-pointer transition-all flex flex-col justify-center px-1 group ${
                isHighlighted ? 'ring-2 ring-blue-500 bg-blue-50/40 z-20' : 'hover:ring-1 hover:ring-blue-400'
              } ${
                tf.borderStyle === 'box'
                  ? 'border border-slate-700/80'
                  : tf.borderStyle === 'dotted-box'
                  ? 'border border-dotted border-slate-400'
                  : ''
              }`}
              style={{
                left: `${leftPx}px`,
                top: `${topPx}px`,
                width: `${widthPx}px`,
                height: `${heightPx}px`,
                transform: tf.rotation ? `rotate(${tf.rotation}deg)` : undefined,
                transformOrigin: 'center center'
              }}
            >
              <div
                className={`w-full ${tf.wrapText ? 'whitespace-normal break-words overflow-hidden' : 'whitespace-nowrap overflow-visible'}`}
                style={{
                  fontFamily: tf.fontFamily || 'Helvetica',
                  fontSize: `${effectiveFontSizePt * zoom * 1.1}px`,
                  fontWeight: tf.fontWeight || 'normal',
                  color: tf.fontColor || '#0f172a',
                  textAlign: tf.textAlign || 'left'
                }}
              >
                {displayVal || (tf.borderStyle === 'box' && tf.width <= 10 ? null : (
                  <span className="text-slate-400 dark:text-slate-500 font-sans italic text-[10px] select-none opacity-60">
                    {tf.placeholder || tf.name}
                  </span>
                ))}
              </div>

              {/* Status indicator on hover */}
              <div className="absolute -top-4 left-0 hidden group-hover:flex items-center space-x-1 bg-slate-900 text-white text-[9px] px-1.5 py-0.5 rounded shadow-sm z-30 pointer-events-none">
                <span>{tf.name}</span>
                {hasValue && <CheckCircle2 className="w-2.5 h-2.5 text-emerald-400" />}
              </div>
            </div>
          );
        }

        if (field.type === 'image') {
          const imgField = field as ImageField;
          const cropData = images[imgField.id] || 
            (imgField.id === 'jc-p1-photo-head' ? (images['jc-p2-photo-head'] || images['jc-img-photo']) : undefined) ||
            (imgField.id === 'jc-p2-photo-head' ? (images['jc-p1-photo-head'] || images['jc-img-photo']) : undefined);
          const hasImage = !!cropData?.dataUrl;

          return (
            <div
              key={imgField.id}
              id={`live-photo-box-${imgField.id}`}
              tabIndex={0}
              className={`absolute group cursor-pointer transition-all outline-none ${
                isHighlighted ? 'ring-2 ring-amber-500 z-20' : 'hover:ring-2 hover:ring-amber-400 focus:ring-2 focus:ring-amber-500'
              } ${
                imgField.borderStyle === 'dashed'
                  ? 'border border-dashed border-slate-500'
                  : imgField.borderStyle === 'solid'
                  ? 'border border-slate-800'
                  : ''
              }`}
              style={{
                left: `${leftPx}px`,
                top: `${topPx}px`,
                width: `${widthPx}px`,
                height: `${heightPx}px`,
                backgroundColor: hasImage ? 'transparent' : (pageNum === 2 ? 'rgba(255, 255, 255, 0.3)' : '#f8fafc'),
                transform: imgField.rotation ? `rotate(${imgField.rotation}deg)` : undefined,
                transformOrigin: 'center center'
              }}
              onDragOver={(e) => {
                e.preventDefault();
                e.stopPropagation();
              }}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                const file = e.dataTransfer.files?.[0];
                if (file && file.type.startsWith('image/')) {
                  onUploadImageForField(imgField, file);
                }
              }}
              onClick={() => {
                if (onSelectField) onSelectField(imgField.id);
                if (hasImage) {
                  onOpenCropModal(imgField);
                }
              }}
            >
              {hasImage ? (
                <div key={cropData.dataUrl} className="w-full h-full relative overflow-hidden flex items-center justify-center">
                  <img
                    src={cropData.dataUrl}
                    alt={imgField.name}
                    className="w-full h-full pointer-events-none"
                    style={{
                      objectFit: cropData.fitMode === 'fill' ? 'fill' : cropData.fitMode === 'fit' ? 'contain' : 'cover'
                    }}
                    onError={(e) => {
                       if (!e.currentTarget.src.startsWith('data:')) {
                           e.currentTarget.style.display = 'none';
                           if (e.currentTarget.nextElementSibling) {
                               const overlay = e.currentTarget.nextElementSibling as HTMLElement;
                               overlay.classList.remove('opacity-0', 'group-hover:opacity-100', 'bg-black/40', 'text-white');
                               overlay.classList.add('opacity-100', 'bg-red-50', 'text-red-600');
                               overlay.innerHTML = '<span style="font-size: 10px; font-weight: 600; text-align: center; padding: 4px;">Image Protected<br/><span style="font-size: 8px; font-weight: normal;">Use Snipping Tool<br/>(Win+Shift+S)</span></span>';
                           }
                       }
                    }}
                  />
                  {/* Hover overlay to adjust crop */}
                  <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center text-white text-[10px] space-y-1 p-1 text-center">
                    <Crop className="w-4 h-4 text-amber-300" />
                    <span className="font-semibold">Adjust Crop / Pan</span>
                    <span className="text-[8px] opacity-80">{imgField.exactDimensionsLabel || `${imgField.width}×${imgField.height}mm`}</span>
                  </div>
                </div>
              ) : (
                <label className="w-full h-full flex flex-col items-center justify-center p-1 text-center cursor-pointer hover:bg-amber-50/50 transition-colors">
                  <Camera className="w-4 h-4 text-slate-400 group-hover:text-amber-600 mb-0.5" />
                  <span className="text-[8px] font-bold text-slate-700 leading-tight">
                    {imgField.name}
                  </span>
                  <span className="text-[8px] font-mono text-slate-500 mt-0.5">
                    {imgField.exactDimensionsLabel || `${imgField.width}×${imgField.height}mm`}
                  </span>
                  <span className="text-[7px] text-amber-700 font-medium mt-0.5 px-1 py-0.2 bg-amber-100/80 rounded">
                    Click / Paste (Ctrl+V) / Drop
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) onUploadImageForField(imgField, file);
                    }}
                  />
                </label>
              )}

              {/* Exact millimeter tag */}
              <div className="absolute -bottom-4 right-0 text-[8px] font-mono bg-slate-800 text-slate-200 px-1 rounded pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity">
                {imgField.exactDimensionsLabel || `${imgField.width}×${imgField.height}mm`}
              </div>
            </div>
          );
        }

        return null;
      })}
            </div>
          </div>
        );
      })}
    </div>
  );
};
