import React from 'react';
import { 
  FormTemplate, 
  FilledFormRecord, 
  TextField, 
  ImageField, 
  StaticField 
} from '../../types';
import { getSegmentedBoxChars, cleanDateOnly } from '../../utils/smartMatcher';
import { hasPageActiveData } from '../../utils/pdfGenerator';
import { getCachedAssetDataUrl } from '../../utils/printHelper';

interface PrintableFormProps {
  template: FormTemplate;
  record: FilledFormRecord;
}

/**
 * PrintableForm renders a 100% millimeter-accurate, pixel-identical version of LiveFormCanvas
 * dedicated to printing. Every font size, spacing, border, badge, checkbox, image, and color
 * matches the Fill Form screen 1:1 so the printed sheet is identical to what the user filled.
 */
export const PrintableForm: React.FC<PrintableFormProps> = ({ template, record }) => {
  const isHalfPageBottom = template.pageLayout === 'half-page-bottom';
  const maxPage = Math.max(1, template.pageCount || 1, ...template.fields.map(f => f.pageNumber || 1));
  const pagesList = Array.from({ length: maxPage }, (_, i) => i + 1);

  // Always print Page 1; for multi-page templates, print all defined or filled pages
  const activePages = pagesList.filter(p => {
    if (p === 1) return true;
    if (template.pageCount && p <= template.pageCount) return true;
    return hasPageActiveData(p, template, record);
  });

  return (
    <div id="printable-form-container" className="printable-form-root" aria-hidden="true">
      {activePages.map((pageNum, pageIdx) => {
        const isPage1 = pageNum === 1;
        const pageFields = template.fields.filter(f => (f.pageNumber || 1) === pageNum);

        // Page background color & image handling matching LiveFormCanvas
        const isGradient = isPage1 && isHalfPageBottom;
        const gradientValue = `linear-gradient(to bottom, #3f4d9b 0%, #3f4d9b 50%, ${template.backgroundColor || '#ffe942'} 50%, ${template.backgroundColor || '#ffe942'} 100%)`;
        const solidBgColor = isPage1
          ? (template.backgroundColor || '#ffffff')
          : (template.backgroundColor || '#ffe942');

        const rawBgUrl = (template.pageBackgrounds && template.pageBackgrounds[pageNum])
          ? template.pageBackgrounds[pageNum]
          : (isPage1 ? template.backgroundImageUrl : undefined);
        const resolvedBgUrl = rawBgUrl ? (getCachedAssetDataUrl(rawBgUrl) || rawBgUrl) : undefined;
        const bgImageUrl = resolvedBgUrl ? `url(${resolvedBgUrl})` : undefined;

        const computedBgImage = bgImageUrl
          ? (isGradient ? `${bgImageUrl}, ${gradientValue}` : bgImageUrl)
          : (isGradient ? gradientValue : undefined);

        return (
          <div
            key={`printable-page-${pageNum}`}
            className={`print-page ${pageIdx === activePages.length - 1 ? 'print-page-last' : ''}`}
            data-page-number={pageNum}
            style={{
              width: `${template.widthMm}mm`,
              height: `${Math.max(10, template.heightMm - 0.5)}mm`,
              minWidth: `${template.widthMm}mm`,
              minHeight: `${Math.max(10, template.heightMm - 0.5)}mm`,
              maxWidth: `${template.widthMm}mm`,
              maxHeight: `${Math.max(10, template.heightMm - 0.5)}mm`,
              position: 'relative',
              overflow: 'hidden',
              boxSizing: 'border-box',
              backgroundColor: isGradient ? undefined : solidBgColor,
              backgroundImage: computedBgImage,
              backgroundSize: '100% 100%',
              backgroundRepeat: 'no-repeat',
              transform: template.pageRotations?.[pageNum] ? `rotate(${template.pageRotations[pageNum]}deg)` : undefined
            }}
          >
            {/* Page 2: Page 1-matched Royal Blue (#3f4d9b) 10mm Outer Border, 17mm Middle Divider Line & 10mm Vertical Middle Line */}
            {pageNum === 2 && (
              <>
                <div 
                  className="print-page-outer-border"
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
                  className="print-page-middle-line"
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
                  className="print-page-vertical-middle-line"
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

            {/* Page 1: Half-page bottom dashed center fold */}
            {isPage1 && isHalfPageBottom && (
              <div 
                className="print-center-fold"
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: '50%',
                  borderTop: '0.4mm dashed rgba(217, 119, 6, 0.7)',
                  pointerEvents: 'none',
                  zIndex: 10
                }}
              />
            )}

            {/* Render all fields on this page matching LiveFormCanvas 1:1 */}
            {pageFields.map(field => {
              const leftMm = field.x;
              const topMm = field.y;
              const widthMm = field.width;
              const heightMm = field.height;

              // 1. Static Text Label
              if (field.type === 'static-text') {
                const sf = field as StaticField;
                const usePreLine = sf.content.includes('\n');
                return (
                  <div
                    key={sf.id}
                    className="print-static-field"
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

              // 1b. Static Image
              if (field.type === 'static-image') {
                const sif = field as StaticField;
                const resolvedImgSrc = sif.imageUrl
                  ? (getCachedAssetDataUrl(sif.imageUrl) || sif.imageUrl)
                  : undefined;
                return (
                  <div
                    key={sif.id}
                    className="print-static-image"
                    style={{
                      position: 'absolute',
                      left: `${leftMm}mm`,
                      top: `${topMm}mm`,
                      width: `${widthMm}mm`,
                      height: `${heightMm}mm`,
                      overflow: 'hidden',
                      pointerEvents: 'none',
                      transform: sif.rotation ? `rotate(${sif.rotation}deg)` : undefined,
                      transformOrigin: 'center center'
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

              // 2. Divider (Line or Column)
              if (field.type === 'divider') {
                const df = field as StaticField;
                const isVertical = df.height > df.width;
                const thicknessPx = Math.max(1, (df.dividerThicknessMm || 0.4) * 3.78);

                return (
                  <div
                    key={df.id}
                    className="print-divider-field"
                    style={{
                      position: 'absolute',
                      left: `${leftMm}mm`,
                      top: `${topMm}mm`,
                      width: `${widthMm}mm`,
                      height: `${heightMm}mm`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transform: df.rotation ? `rotate(${df.rotation}deg)` : undefined,
                      transformOrigin: 'center center'
                    }}
                  >
                    <div 
                      style={{
                        width: isVertical ? `${thicknessPx}px` : '100%',
                        height: isVertical ? '100%' : `${thicknessPx}px`,
                        backgroundColor: df.dividerColor || '#1e3a8a'
                      }}
                    />
                  </div>
                );
              }

              // 3. Text & Data Fields
              if (field.type === 'text') {
                const tf = field as TextField;
                let rawVal = record.values[tf.id] !== undefined ? record.values[tf.id] : (tf.defaultValue || '');

                // Data sanitation for Job Card registration number
                if ((tf.id === 'jc-val-number' || tf.id === 'jc-val-digits') && 
                    (rawVal.toLowerCase().includes('household') || rawVal.toLowerCase().includes('head') || !/\d/.test(rawVal))) {
                  rawVal = tf.defaultValue || 'GJ-22-007-017-001/123';
                }

                // Date formatting
                if (tf.id === 'jc-val-date' && rawVal) {
                  const clean = cleanDateOnly(rawVal);
                  if (clean) rawVal = clean;
                }

                if (tf.transform === 'uppercase') rawVal = rawVal.toUpperCase();
                else if (tf.transform === 'lowercase') rawVal = rawVal.toLowerCase();
                else if (tf.transform === 'capitalize') {
                  rawVal = rawVal.replace(/\b\w/g, l => l.toUpperCase());
                }

                // Segmented Boxes (e.g., Job Card 13 + 4 digits)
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
                      className="print-text-field print-segmented-boxes"
                      style={{
                        position: 'absolute',
                        left: `${leftMm}mm`,
                        top: `${topMm}mm`,
                        width: `${widthMm}mm`,
                        height: `${heightMm}mm`,
                        display: 'flex',
                        alignItems: 'center',
                        transform: tf.rotation ? `rotate(${tf.rotation}deg)` : undefined,
                        transformOrigin: 'center center'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: `${groupGapMm}mm` }}>
                        {effectiveGroups.map((groupCount, gIdx) => (
                          <div key={`print-group-${gIdx}`} style={{ display: 'flex', alignItems: 'center' }}>
                            {Array.from({ length: groupCount }).map((_, bIdx) => {
                              const char = boxChars[globalCharIdx++] || '';
                              return (
                                <div
                                  key={`print-box-${gIdx}-${bIdx}`}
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

                // Checkbox Field Handling
                const isCheckbox = tf.id.includes('chk') || 
                  (tf.width <= 7 && tf.height <= 7 && tf.borderStyle === 'box') || 
                  tf.name.toLowerCase().includes('checkbox');
                const isChecked = rawVal === '✓' || rawVal === 'true' || rawVal === 'yes' || rawVal === '1';

                if (isCheckbox) {
                  return (
                    <div
                      key={tf.id}
                      className="print-checkbox-field"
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
                        boxSizing: 'border-box',
                        transform: tf.rotation ? `rotate(${tf.rotation}deg)` : undefined,
                        transformOrigin: 'center center'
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

                // Responsive auto-fit font size matching LiveFormCanvas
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
                    className="print-text-field"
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
                      boxSizing: 'border-box',
                      transform: tf.rotation ? `rotate(${tf.rotation}deg)` : undefined,
                      transformOrigin: 'center center'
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

              // 4. Image / Photograph / Logo Field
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
                    className="print-image-field"
                    style={{
                      position: 'absolute',
                      left: `${leftMm}mm`,
                      top: `${topMm}mm`,
                      width: `${widthMm}mm`,
                      height: `${heightMm}mm`,
                      border: borderStyleCss,
                      boxSizing: 'border-box',
                      backgroundColor: hasImage ? 'transparent' : (pageNum === 2 ? 'rgba(255, 255, 255, 0.3)' : '#f8fafc'),
                      transform: imgField.rotation ? `rotate(${imgField.rotation}deg)` : undefined,
                      transformOrigin: 'center center',
                      overflow: 'hidden'
                    }}
                  >
                    {hasImage && (
                      <div 
                        style={{
                          width: '100%',
                          height: '100%',
                          position: 'relative',
                          overflow: 'hidden',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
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
                      </div>
                    )}
                  </div>
                );
              }

              return null;
            })}
          </div>
        );
      })}
    </div>
  );
};
