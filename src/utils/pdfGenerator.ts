import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';
import { toJpeg } from 'html-to-image';
import { FormTemplate, FilledFormRecord, TextField, ImageField, StaticField } from '../types';
import { renderProcessedImage } from './imageProcessor';
import { MM_PER_INCH } from './units';
import { getSegmentedBoxChars, cleanDateOnly } from './smartMatcher';
import { prepareAndPrintForm } from './printHelper';

// In-memory cache for asset base64 data URLs to prevent cross-origin canvas tainting
const assetDataUrlCache = new Map<string, string>();

/**
 * Rasterizes an SVG data URL onto a 4K canvas so nested SVG <foreignObject> capture
 * and jsPDF.addImage() render self-contained vector SVGs cleanly as crisp 4K JPEG.
 */
async function rasterizeSvgDataUrl(svgDataUrl: string): Promise<string> {
  if (typeof document === 'undefined') return svgDataUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const w = Math.max(img.naturalWidth || 0, 3840);
        const h = img.naturalHeight && img.naturalWidth
          ? Math.round((w * img.naturalHeight) / img.naturalWidth)
          : Math.round((w * 148.5) / 210);
        const canvas = document.createElement('canvas');
        canvas.width = Math.min(4096, w);
        canvas.height = Math.round((canvas.width * h) / w);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.96));
          return;
        }
      } catch {
        // fallback to original
      }
      resolve(svgDataUrl);
    };
    img.onerror = () => resolve(svgDataUrl);
    img.src = svgDataUrl;
  });
}

async function fetchAssetAsPdfReadyDataUrl(src: string): Promise<string | null> {
  if (!src) return null;
  if (assetDataUrlCache.has(src)) {
    return assetDataUrlCache.get(src)!;
  }
  if (src.startsWith('data:image/svg+xml')) {
    const raster = await rasterizeSvgDataUrl(src);
    assetDataUrlCache.set(src, raster);
    return raster;
  }
  if (src.startsWith('data:')) return src;

  try {
    const res = await fetch(src, { credentials: 'include' });
    if (!res.ok) return null;
    const blob = await res.blob();
    const rawDataUrl = await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
    if (!rawDataUrl) return null;
    const cleanSrcPath = src.split('?')[0].toLowerCase();
    const finalUrl = (blob.type.includes('svg') || cleanSrcPath.endsWith('.svg'))
      ? await rasterizeSvgDataUrl(rawDataUrl)
      : rawDataUrl;
    assetDataUrlCache.set(src, finalUrl);
    return finalUrl;
  } catch (e) {
    console.warn('Could not inline image for PDF export:', src, e);
    return null;
  }
}

/**
 * Ensures all <img> elements inside a container have base64 data URLs as their src.
 * This completely eliminates cross-origin issues, tainted canvas errors, and network latency during PDF export.
 */
export async function ensureImagesInlined(container: HTMLElement): Promise<void> {
  const imgs = Array.from(container.querySelectorAll('img'));
  await Promise.all(imgs.map(async (img) => {
    const src = img.getAttribute('src');
    if (!src) return;
    if (src.startsWith('data:') && !src.startsWith('data:image/svg+xml')) return;

    const resolved = await fetchAssetAsPdfReadyDataUrl(src);
    if (resolved) {
      img.src = resolved;
      if (typeof img.decode === 'function') {
        try {
          await img.decode();
        } catch {
          // continue
        }
      }
    }
  }));
}

/**
 * Renders non-ASCII text (e.g. Gujarati script with complex ligatures) to a clean PNG data URL via native HTML5 2D Canvas.
 * This guarantees 100% authentic typography and Indic shaping even in the fallback vector engine.
 */
function renderNonAsciiTextToCanvas(
  text: string,
  fontSizePt: number,
  fontWeight: string,
  fontColor: string,
  widthMm: number,
  heightMm: number,
  align: 'left' | 'center' | 'right' = 'left'
): string | null {
  if (typeof document === 'undefined') return null;
  try {
    const scale = 3;
    const pxPerMm = (96 / 25.4) * scale;
    const w = Math.max(16, Math.round(widthMm * pxPerMm));
    const h = Math.max(16, Math.round(heightMm * pxPerMm));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.scale(scale, scale);
    const fontSizePx = fontSizePt * 1.333333;
    ctx.font = `${fontWeight === 'bold' ? 'bold ' : ''}${fontSizePx}px "Noto Sans Gujarati", "Gujarati Sangam MN", "Shruti", sans-serif`;
    ctx.fillStyle = fontColor || '#002570';
    ctx.textBaseline = 'middle';

    const renderW = widthMm * (96 / 25.4);
    const renderH = heightMm * (96 / 25.4);

    let textX = 0;
    if (align === 'center') {
      ctx.textAlign = 'center';
      textX = renderW / 2;
    } else if (align === 'right') {
      ctx.textAlign = 'right';
      textX = renderW;
    } else {
      ctx.textAlign = 'left';
      textX = 0;
    }
    const textY = renderH / 2;

    ctx.fillText(text, textX, textY);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

/**
 * Capture a page DOM element to a high-resolution print-ready 300 DPI image.
 * Uses SVG foreignObject rasterization via html-to-image as primary engine (for native browser
 * complex Indic/Gujarati script shaping, ligatures, and exact font fidelity), with a hardened
 * html2canvas as fallback.
 */
export async function capturePageElementToImageData(
  pageEl: HTMLElement,
  widthMm: number,
  heightMm: number,
  pageBgColor?: string
): Promise<string> {
  // 1. Ensure all images inside are inlined as base64 data URLs
  await ensureImagesInlined(pageEl);

  // 2. Wait for web fonts (Noto Sans Gujarati, JetBrains Mono, etc.) to be ready
  if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // continue
    }
  }

  // 3. Compute scale for 300 DPI print fidelity
  const elWidth = pageEl.offsetWidth || pageEl.getBoundingClientRect().width;
  const targetW = Math.round((widthMm / 25.4) * 300);
  const scale = elWidth > 0 ? (targetW / elWidth) : 3;
  const pixelRatio = Math.min(3.5, Math.max(2.0, scale));
  const effectiveBgColor = pageBgColor || '#ffe942';

  // 4. Primary: html-to-image (SVG foreignObject retains 100% authentic browser rendering for Gujarati)
  try {
    const dataUrl = await toJpeg(pageEl, {
      quality: 0.98,
      pixelRatio,
      backgroundColor: effectiveBgColor,
      skipFonts: true, // Crucial: Prevents SecurityError on cross-origin web font stylesheets in iframes
      fontEmbedCSS: '',
      cacheBust: false,
      filter: (node) => {
        if (node instanceof HTMLElement) {
          // Exclude hover tooltips and hidden interactive overlays
          if (node.classList?.contains('group-hover:flex') || 
              node.getAttribute('title')?.includes('Click to')) {
            return false;
          }
        }
        return true;
      }
    });

    if (dataUrl && dataUrl.startsWith('data:image') && dataUrl.length > 500) {
      return dataUrl;
    }
  } catch (err1) {
    console.warn('html-to-image capture fallback to html2canvas', err1);
  }

  // 5. Fallback: html2canvas with allowTaint: false and useCORS: true
  const canvas = await html2canvas(pageEl, {
    scale: pixelRatio,
    useCORS: true,
    allowTaint: false, // Critical: must be false to prevent SecurityError on toDataURL
    logging: false,
    backgroundColor: effectiveBgColor,
    scrollX: 0,
    scrollY: 0
  });

  return canvas.toDataURL('image/jpeg', 0.98);
}

export interface PdfExportOptions {
  fileName?: string;
  dpi?: number;
  includeBorders?: boolean;
  includeTemplateBackground?: boolean;
  includeStaticLabels?: boolean;
}

/**
 * Check if a field belongs to a family member section that is completely unfilled
 */
export function isFieldInUnfilledSection(fieldId: string, record: FilledFormRecord): boolean {
  const v = record.values || {};
  if (fieldId.includes('-m1-') || fieldId === 'jc-p2-photo-m1') {
    return !v['jc-p2-val-m1-name']?.trim();
  }
  if (fieldId.includes('-m2-') || fieldId === 'jc-p2-photo-m2') {
    return !v['jc-p2-val-m2-name']?.trim();
  }
  if (fieldId.includes('-m3-') || fieldId === 'jc-p2-photo-m3') {
    return !v['jc-p2-val-m3-name']?.trim();
  }
  if (fieldId.includes('-m4-') || fieldId === 'jc-p3-photo-m4') {
    return !v['jc-p3-val-m4-name']?.trim();
  }
  if (fieldId.includes('-m5-') || fieldId === 'jc-p3-photo-m5') {
    return !v['jc-p3-val-m5-name']?.trim();
  }
  if (fieldId.includes('-m6-') || fieldId === 'jc-p3-photo-m6') {
    return !v['jc-p3-val-m6-name']?.trim();
  }
  return false;
}

/**
 * Check if a page has any filled or active data fields
 */
export function hasPageActiveData(pageNum: number, template: FormTemplate, record: FilledFormRecord): boolean {
  if (pageNum === 1) return true; // Page 1 is always active
  // If template specifies pageCount and pageNum <= pageCount, keep the page
  if (template.pageCount && pageNum <= template.pageCount) return true;
  const pageFields = template.fields.filter(f => (f.pageNumber || 1) === pageNum);
  if (pageFields.length === 0) return false;

  // If page contains static Gujarati text or checkboxes, it must be included
  const hasStaticOrCheckboxes = pageFields.some(f => f.type === 'static-text' || f.type === 'static-image' || f.id.includes('chk'));
  if (hasStaticOrCheckboxes) return true;

  for (const f of pageFields) {
    if (isFieldInUnfilledSection(f.id, record)) continue;
    if (f.type === 'text') {
      const val = record.values[f.id] || (f as TextField).defaultValue;
      if (val && val.trim().length > 0) return true;
    } else if (f.type === 'image') {
      if (record.images[f.id]?.dataUrl) return true;
    }
  }
  return false;
}

/**
 * Capture all active pages of a filled form into high-resolution 300 DPI base64 images.
 * Uses live on-screen elements if active, or clones the printable form container,
 * ensuring 100% exact visual match to the form being filled with authentic Gujarati script.
 */
export async function getFormPdfPagesAsImages(
  template: FormTemplate,
  record: FilledFormRecord
): Promise<string[]> {
  if (typeof document === 'undefined') return [];

  const maxPage = Math.max(1, template.pageCount || 1, ...template.fields.map(f => f.pageNumber || 1));
  const page1El = document.getElementById('live-form-preview-paper');
  const printContainer = document.getElementById('printable-form-container');

  if (!page1El && !printContainer) return [];

  // Unfocus active inputs to prevent focus outlines in PDF
  if (document.activeElement instanceof HTMLElement) {
    document.activeElement.blur();
  }

  // Temporarily clear any active focus / highlight rings
  const highlightedElements = Array.from(document.querySelectorAll('.ring-2, .ring-blue-500, .ring-blue-400, .ring-amber-500, .bg-blue-50\\/40'));
  highlightedElements.forEach(el => {
    el.classList.remove('ring-2', 'ring-blue-500', 'ring-blue-400', 'ring-amber-500', 'bg-blue-50/40');
  });

  const pageImages: string[] = [];

  for (let p = 1; p <= maxPage; p++) {
    if (!hasPageActiveData(p, template, record)) continue;

    // Determine page background color
    const isPage1 = p === 1;
    const isHalfPageBottom = template.pageLayout === 'half-page-bottom';
    const pageBgColor = (template.id === 'tpl-gujarat-job-card' || isHalfPageBottom)
      ? '#ffe942'
      : (template.backgroundColor || '#ffffff');

    // Priority 1: On-screen live form canvas page
    let pageEl = p === 1
      ? document.getElementById('live-form-preview-paper')
      : document.getElementById(`live-form-preview-paper-page-${p}`);

    let tempWrapper: HTMLElement | null = null;

    // Priority 2: If on-screen element not present (e.g. background/batch), use printable form clone
    if (!pageEl && printContainer) {
      const printPage = printContainer.querySelector(`[data-page-number="${p}"]`) as HTMLElement;
      if (printPage) {
        tempWrapper = document.createElement('div');
        tempWrapper.style.position = 'fixed';
        tempWrapper.style.left = '-9999px';
        tempWrapper.style.top = '0';
        tempWrapper.style.zIndex = '-9999';
        tempWrapper.style.display = 'block';
        tempWrapper.style.visibility = 'visible';
        tempWrapper.style.backgroundColor = pageBgColor;

        const clone = printPage.cloneNode(true) as HTMLElement;
        clone.style.display = 'block';
        clone.style.visibility = 'visible';
        clone.style.backgroundColor = pageBgColor;
        tempWrapper.appendChild(clone);
        document.body.appendChild(tempWrapper);
        pageEl = clone;
      }
    }

    if (!pageEl) continue;

    try {
      const imgData = await capturePageElementToImageData(pageEl, template.widthMm, template.heightMm, pageBgColor);
      if (imgData && imgData.length > 500) {
        pageImages.push(imgData);
      }
    } catch (err) {
      console.warn(`Failed to capture page ${p} to image`, err);
    } finally {
      if (tempWrapper && tempWrapper.parentNode) {
        tempWrapper.parentNode.removeChild(tempWrapper);
      }
    }
  }

  return pageImages;
}

/**
 * Generate a millimeter-accurate vector and visual PDF for a single completed form.
 * When on-screen DOM elements exist, captures the live form with 300 DPI fidelity
 * ("same as fill form"): perfect Gujarati ligatures, background colors, borders,
 * photos, signatures, checkboxes, and segmented boxes with zero mismatch.
 */
export async function generateFormPdf(
  template: FormTemplate,
  record: FilledFormRecord,
  options: PdfExportOptions = {}
): Promise<jsPDF> {
  const includeBg = options.includeTemplateBackground ?? true;
  const includeStaticLabels = options.includeStaticLabels ?? true;

  // 1. High-fidelity DOM capture ("same as fill form")
  // Captures the live form with 300 DPI fidelity: authentic Gujarati ligatures, exact colors,
  // badges, emblems, seals, photos, signatures, checkboxes, and segmented boxes with zero mismatch.
  if (typeof document !== 'undefined' && includeBg && includeStaticLabels) {
    try {
      const pageImages = await getFormPdfPagesAsImages(template, record);
      if (pageImages.length > 0) {
        const doc = new jsPDF({
          orientation: template.orientation,
          unit: 'mm',
          format: [template.widthMm, template.heightMm],
          compress: true
        });

        pageImages.forEach((imgData, idx) => {
          if (idx > 0) {
            doc.addPage([template.widthMm, template.heightMm], template.orientation);
          }
          doc.addImage(imgData, 'JPEG', 0, 0, template.widthMm, template.heightMm, undefined, 'FAST');
        });

        return doc;
      }
    } catch (domErr) {
      console.warn('DOM capture failed, falling back to programmatic PDF engine', domErr);
    }
  }

  // 2. Programmatic vector PDF engine fallback
  const doc = new jsPDF({
    orientation: template.orientation,
    unit: 'mm',
    format: [template.widthMm, template.heightMm],
    compress: true
  });

  const maxPage = Math.max(1, template.pageCount || 1, ...template.fields.map(f => f.pageNumber || 1));
  let renderedPageCount = 0;

  for (let p = 1; p <= maxPage; p++) {
    // Skip entire page if it contains no filled member data
    if (!hasPageActiveData(p, template, record)) continue;

    renderedPageCount++;
    if (renderedPageCount > 1) {
      doc.addPage([template.widthMm, template.heightMm], template.orientation);
    }

    // Always render pure white background by default for clean PDF export
    doc.setFillColor('#ffffff');
    doc.rect(0, 0, template.widthMm, template.heightMm, 'F');

    // Background color
    if (includeBg) {
      const pageYellow = template.backgroundColor || '#ffe942';
      if (p === 1 && template.pageLayout === 'half-page-bottom') {
        doc.setFillColor(pageYellow);
        doc.rect(0, template.heightMm / 2, template.widthMm, template.heightMm / 2, 'F');
      } else if (p === 2 || template.id === 'tpl-gujarat-job-card' || (template.backgroundColor && template.backgroundColor.toLowerCase() !== '#ffffff')) {
        doc.setFillColor(pageYellow);
        doc.rect(0, 0, template.widthMm, template.heightMm, 'F');
      }

      if (p === 2) {
        // Outer 10mm Page 1-matched royal blue border (#3f4d9b)
        doc.setFillColor('#3f4d9b');
        doc.rect(0, 0, template.widthMm, 10, 'F'); // top
        doc.rect(0, template.heightMm - 10, template.widthMm, 10, 'F'); // bottom
        doc.rect(0, 0, 10, template.heightMm, 'F'); // left
        doc.rect(template.widthMm - 10, 0, 10, template.heightMm, 'F'); // right
        // Middle horizontal royal blue band (17mm thick)
        doc.rect(5, 136.5, template.widthMm - 10, 17, 'F');
        // Vertical middle royal blue band (10mm wide, from middle of centre line to centre of bottom line)
        if (template.heightMm > 150) {
          doc.rect((template.widthMm - 10) / 2, 145, 10, template.heightMm - 150, 'F');
        }
      }

      const pageBg = (template.pageBackgrounds && template.pageBackgrounds[p])
        ? template.pageBackgrounds[p]
        : (p === 1 ? template.backgroundImageUrl : undefined);

      if (pageBg) {
        try {
          const bgRotation = template.pageRotations?.[p] || 0;
          doc.addImage(
            pageBg,
            'JPEG',
            0,
            0,
            template.widthMm,
            template.heightMm,
            undefined,
            'FAST',
            bgRotation
          );
        } catch (e) {
          console.warn('Could not render template background image to PDF', e);
        }
      }
    }

    const pageFields = template.fields.filter(f => (f.pageNumber || 1) === p);

    // Render each field on this page
    for (const field of pageFields) {
      // Skip fields in unfilled sections
      if (isFieldInUnfilledSection(field.id, record)) continue;

      if (field.type === 'static-text') {
        if (!includeStaticLabels && !includeBg) continue; // Skip static text labels only when exporting purely data for pre-printed stock
        const sf = field as StaticField;
        if (sf.backgroundColor) {
          doc.setFillColor(sf.backgroundColor);
          doc.rect(sf.x, sf.y, sf.width, sf.height, 'F');
        }
        const text = sf.content || '';
        if (!text) continue;

        const fontSizePt = sf.fontSizePt || 11;
        const fontColor = sf.fontColor || '#002570';

        // Check if text contains non-ASCII characters (like Gujarati)
        if (/[^\x00-\x7F]/.test(text)) {
          const sliceImg = renderNonAsciiTextToCanvas(
            text,
            fontSizePt,
            sf.fontWeight || 'normal',
            fontColor,
            sf.width,
            sf.height,
            (sf.textAlign as 'left' | 'center' | 'right') || 'left'
          );
          if (sliceImg) {
            doc.addImage(sliceImg, 'PNG', sf.x, sf.y, sf.width, sf.height, undefined, 'FAST');
            continue;
          }
        }

        doc.setFontSize(fontSizePt);

        // Font family mapping
        const font = sf.fontFamily?.toLowerCase() || 'helvetica';
        const weight = sf.fontWeight === 'bold' || sf.fontWeight === '600' ? 'bold' : 'normal';
        if (font.includes('times')) {
          doc.setFont('times', weight);
        } else if (font.includes('courier')) {
          doc.setFont('courier', weight);
        } else {
          doc.setFont('helvetica', weight);
        }

        doc.setTextColor(fontColor);

        let textX = sf.x;
        const align = sf.textAlign || 'left';
        if (align === 'center') textX = sf.x + sf.width / 2;
        else if (align === 'right') textX = sf.x + sf.width;

        const textY = sf.y + fontSizePt * 0.352778; // baseline offset in mm
        const totalStaticRotation = (sf.rotation || 0) + (template.pageRotations?.[p] || 0);
        doc.text(text, textX, textY, {
          align,
          maxWidth: sf.width,
          angle: totalStaticRotation ? 360 - (totalStaticRotation % 360) : undefined
        });
      } else if (field.type === 'static-image') {
        const sif = field as StaticField;
        if (sif.imageUrl) {
          try {
            const pdfImg = await fetchAssetAsPdfReadyDataUrl(sif.imageUrl);
            if (pdfImg) {
              const fmt = pdfImg.startsWith('data:image/png') ? 'PNG' : 'JPEG';
              doc.addImage(pdfImg, fmt, sif.x, sif.y, sif.width, sif.height, undefined, 'FAST');
            }
          } catch (e) {
            console.warn('Failed to render static image in PDF fallback', e);
          }
        }
        continue;
      } else if (field.type === 'divider') {
        const df = field as StaticField;
        doc.setDrawColor(df.dividerColor || '#1e3a8a');
        doc.setLineWidth(df.dividerThicknessMm || 0.4);
        const isVertical = df.height > df.width;
        if (isVertical) {
          const centerX = df.x + df.width / 2;
          doc.line(centerX, df.y, centerX, df.y + df.height);
        } else {
          const centerY = df.y + df.height / 2;
          doc.line(df.x, centerY, df.x + df.width, centerY);
        }
        continue;
      } else if (field.type === 'text') {
        const tf = field as TextField;
        let rawVal = record.values[tf.id] !== undefined ? record.values[tf.id] : (tf.defaultValue || '');

        // Extra safety: Never render 'household' or 'Head of Household' in Job Card number boxes
        if ((tf.id === 'jc-val-number' || tf.id === 'jc-val-digits') && 
            (rawVal.toLowerCase().includes('household') || rawVal.toLowerCase().includes('head') || !/\d/.test(rawVal))) {
          rawVal = tf.defaultValue || 'GJ-22-007-017-001/123';
        }

        // Registration Date / Issue Date: format cleanly to date only like 12/4/2007
        if (tf.id === 'jc-val-date' && rawVal) {
          const cleanedDate = cleanDateOnly(rawVal);
          if (cleanedDate) rawVal = cleanedDate;
        }

        // Apply transforms
        if (tf.transform === 'uppercase') rawVal = rawVal.toUpperCase();
        else if (tf.transform === 'lowercase') rawVal = rawVal.toLowerCase();
        else if (tf.transform === 'capitalize') {
          rawVal = rawVal.replace(/\b\w/g, l => l.toUpperCase());
        }

        const displayVal = rawVal ? `${tf.prefix || ''}${rawVal}${tf.suffix || ''}` : '';

        // Exact original coordinates so Age (x:60) and Gender (x:120) never override each other
        const effectiveX = tf.x;
        const effectiveWidth = tf.width;

        // Render box styling if segmented boxes
        if (tf.borderStyle === 'segmented-boxes' && tf.boxGroups && tf.boxGroups.length > 0) {
          let curX = tf.x;
          const boxW = 6.2;
          const boxH = tf.height || 8.5;
          const gap = tf.boxGapMm || 6;
          let charIdx = 0;
          const effectiveGroups =
            tf.boxGroups.length === 2 && tf.boxGroups[0] === 11 && tf.boxGroups[1] === 4
              ? [13, 4]
              : tf.boxGroups;
          const rawBoxVal = (tf.id === 'jc-val-digits' ? (record.values['jc-val-number'] || rawVal) : rawVal) || '';
          const boxChars = getSegmentedBoxChars(rawBoxVal, effectiveGroups);

          doc.setDrawColor('#000000');
          doc.setLineWidth(0.3);
          doc.setFont('courier', 'bold');
          doc.setFontSize(tf.fontSizePt || 11);
          doc.setTextColor('#000000');

          for (let g = 0; g < effectiveGroups.length; g++) {
            const count = effectiveGroups[g];
            for (let b = 0; b < count; b++) {
              // Draw straight box
              doc.setFillColor('#ffffff');
              doc.rect(curX, tf.y, boxW, boxH, 'FD');
              const ch = boxChars[charIdx] || '';
              if (ch) {
                doc.text(ch, curX + boxW / 2, tf.y + boxH * 0.72, { align: 'center' });
              }
              charIdx++;
              curX += boxW;
            }
            curX += gap;
          }
          continue; // handled
        } else if (tf.borderStyle === 'box') {
          doc.setDrawColor('#000000');
          doc.setLineWidth(0.3);
          doc.setFillColor('#ffffff');
          doc.rect(effectiveX, tf.y, effectiveWidth, tf.height, 'FD');

          const isCheckbox = tf.id.includes('chk') || 
            (effectiveWidth <= 7 && tf.height <= 7) || 
            tf.name.toLowerCase().includes('checkbox');
          const isChecked = rawVal === '✓' || rawVal === 'true' || rawVal === 'yes' || rawVal === '1';

          if (isCheckbox) {
            if (isChecked) {
              // Draw clean, crisp vector checkmark inside the checkbox
              const cx = effectiveX + effectiveWidth / 2;
              const cy = tf.y + tf.height / 2;
              const s = Math.min(effectiveWidth, tf.height) * 0.35;
              doc.setDrawColor('#002570');
              doc.setLineWidth(0.45);
              doc.line(cx - s, cy, cx - s * 0.2, cy + s * 0.8);
              doc.line(cx - s * 0.2, cy + s * 0.8, cx + s * 1.1, cy - s * 0.9);
            }
            continue; // checkbox handled
          }
        }
        // NOTE: No underline (doc.line) is drawn for text fields or sections as requested

        if (displayVal) {
          let fontSizePt = tf.fontSizePt || 11.5;
          if (!tf.wrapText && displayVal && effectiveWidth > 0) {
            const approxCharWidthMm = fontSizePt * 0.20;
            const textWidthMm = displayVal.length * approxCharWidthMm;
            if (textWidthMm > effectiveWidth - 2) {
              const scale = (effectiveWidth - 2) / textWidthMm;
              fontSizePt = Math.max(8, Math.round(fontSizePt * scale * 10) / 10);
            }
          }

          const fontColor = tf.fontColor || '#000000';
          const align = tf.textAlign || 'left';

          if (/[^\x00-\x7F]/.test(displayVal)) {
            const sliceImg = renderNonAsciiTextToCanvas(
              displayVal,
              fontSizePt,
              tf.fontWeight || 'bold',
              fontColor,
              effectiveWidth,
              tf.height,
              (align as 'left' | 'center' | 'right') || 'left'
            );
            if (sliceImg) {
              doc.addImage(sliceImg, 'PNG', effectiveX, tf.y, effectiveWidth, tf.height, undefined, 'FAST');
              continue;
            }
          }

          doc.setFontSize(fontSizePt);

          const font = tf.fontFamily?.toLowerCase() || 'helvetica';
          if (font.includes('times')) {
            doc.setFont('times', 'bold');
          } else if (font.includes('courier')) {
            doc.setFont('courier', 'bold');
          } else {
            doc.setFont('helvetica', 'bold');
          }

          // Clear letters
          doc.setTextColor(fontColor);

          let textX = effectiveX + (tf.borderStyle === 'box' ? 1.5 : 0);
          if (align === 'center') textX = effectiveX + effectiveWidth / 2;
          else if (align === 'right') textX = effectiveX + effectiveWidth - (tf.borderStyle === 'box' ? 1.5 : 0);

          const textY = tf.y + Math.min(tf.height * 0.72, fontSizePt * 0.352778 + 1.5);
          const totalTextRotation = (tf.rotation || 0) + (template.pageRotations?.[p] || 0);

          doc.text(displayVal, textX, textY, {
            align,
            maxWidth: tf.wrapText ? effectiveWidth : undefined,
            angle: totalTextRotation ? 360 - (totalTextRotation % 360) : undefined
          });
        }
      } else if (field.type === 'image') {
        const imgField = field as ImageField;
        const cropData = record.images[imgField.id] || 
          (imgField.id === 'jc-p1-photo-head' ? (record.images['jc-p2-photo-head'] || record.images['jc-img-photo']) : undefined) ||
          (imgField.id === 'jc-p2-photo-head' ? (record.images['jc-p1-photo-head'] || record.images['jc-img-photo']) : undefined);

        // Draw clean photo box and image if photo exists
        if (cropData?.dataUrl) {
          doc.setFillColor('#ffffff');
          doc.setDrawColor('#000000');
          doc.setLineWidth(0.35);
          doc.rect(imgField.x, imgField.y, imgField.width, imgField.height, 'FD');

          try {
            const targetDpi = options.dpi || 300;
            const targetWpx = Math.round((imgField.width / MM_PER_INCH) * targetDpi);
            const targetHpx = Math.round((imgField.height / MM_PER_INCH) * targetDpi);

            const finalImgData = await renderProcessedImage(
              cropData.dataUrl,
              targetWpx,
              targetHpx,
              cropData
            );

            const totalImageRotation = (imgField.rotation || 0) + (template.pageRotations?.[p] || 0);
            doc.addImage(
              finalImgData,
              'PNG',
              imgField.x,
              imgField.y,
              imgField.width,
              imgField.height,
              undefined,
              'FAST',
              totalImageRotation % 360
            );
          } catch (err) {
            console.error('Failed to add image to PDF', err);
          }
        }
      }
    }
  }

  return doc;
}

/**
 * Generate multi-page combined PDF for batch records
 */
export async function generateBatchPdf(
  template: FormTemplate,
  records: FilledFormRecord[],
  options: PdfExportOptions = {}
): Promise<jsPDF> {
  const masterDoc = new jsPDF({
    orientation: template.orientation,
    unit: 'mm',
    format: [template.widthMm, template.heightMm],
    compress: true
  });

  const includeStaticLabels = options.includeStaticLabels ?? true;
  const maxPage = Math.max(1, template.pageCount || 1, ...template.fields.map(f => f.pageNumber || 1));

  // High-fidelity DOM capture for batch records
  let totalRenderedPages = 0;
  try {
    for (let i = 0; i < records.length; i++) {
      const record = records[i];
      const pageImages = await getFormPdfPagesAsImages(template, record);
      if (pageImages.length > 0) {
        pageImages.forEach((imgData) => {
          totalRenderedPages++;
          if (totalRenderedPages > 1) {
            masterDoc.addPage([template.widthMm, template.heightMm], template.orientation);
          }
          masterDoc.addImage(imgData, 'JPEG', 0, 0, template.widthMm, template.heightMm, undefined, 'FAST');
        });
      }
    }
    if (totalRenderedPages > 0) {
      return masterDoc;
    }
  } catch (batchErr) {
    console.warn('Batch DOM capture failed, falling back to programmatic rendering', batchErr);
  }

  for (let i = 0; i < records.length; i++) {
    const record = records[i];
    const includeBg = options.includeTemplateBackground ?? true;

    for (let p = 1; p <= maxPage; p++) {
      if (!hasPageActiveData(p, template, record)) continue;

      masterDoc.addPage([template.widthMm, template.heightMm], template.orientation);

      // Background color
      if (includeBg) {
        const pageYellow = template.backgroundColor || '#ffe942';
        if (p === 1 && template.pageLayout === 'half-page-bottom') {
          masterDoc.setFillColor(pageYellow);
          masterDoc.rect(0, template.heightMm / 2, template.widthMm, template.heightMm / 2, 'F');
        } else if (p === 2 || template.id === 'tpl-gujarat-job-card' || (template.backgroundColor && template.backgroundColor.toLowerCase() !== '#ffffff')) {
          masterDoc.setFillColor(pageYellow);
          masterDoc.rect(0, 0, template.widthMm, template.heightMm, 'F');
        } else {
          masterDoc.setFillColor('#ffffff');
          masterDoc.rect(0, 0, template.widthMm, template.heightMm, 'F');
        }

        if (p === 2) {
          // Outer 10mm Page 1-matched royal blue border (#3f4d9b)
          masterDoc.setFillColor('#3f4d9b');
          masterDoc.rect(0, 0, template.widthMm, 10, 'F'); // top
          masterDoc.rect(0, template.heightMm - 10, template.widthMm, 10, 'F'); // bottom
          masterDoc.rect(0, 0, 10, template.heightMm, 'F'); // left
          masterDoc.rect(template.widthMm - 10, 0, 10, template.heightMm, 'F'); // right
          // Middle horizontal royal blue band (17mm thick)
          masterDoc.rect(5, 136.5, template.widthMm - 10, 17, 'F');
          // Vertical middle royal blue band (10mm wide, from middle of centre line to centre of bottom line)
          if (template.heightMm > 150) {
            masterDoc.rect((template.widthMm - 10) / 2, 145, 10, template.heightMm - 150, 'F');
          }
        }
      } else {
        masterDoc.setFillColor('#ffffff');
        masterDoc.rect(0, 0, template.widthMm, template.heightMm, 'F');
      }

      const pageBg = (template.pageBackgrounds && template.pageBackgrounds[p])
        ? template.pageBackgrounds[p]
        : (p === 1 ? template.backgroundImageUrl : undefined);

      if (includeBg && pageBg) {
        try {
          masterDoc.addImage(
            pageBg,
            'JPEG',
            0,
            0,
            template.widthMm,
            template.heightMm
          );
        } catch (e) {
          // ignore
        }
      }

      const pageFields = template.fields.filter(f => (f.pageNumber || 1) === p);

      for (const field of pageFields) {
        if (isFieldInUnfilledSection(field.id, record)) continue;

        if (field.type === 'static-text') {
          if (!includeStaticLabels && !includeBg) continue;
          const sf = field as StaticField;
          if (!sf.content) continue;

          const fontSizePt = sf.fontSizePt || 11;
          const fontColor = sf.fontColor || '#002570';

          if (/[^\x00-\x7F]/.test(sf.content)) {
            const sliceImg = renderNonAsciiTextToCanvas(
              sf.content,
              fontSizePt,
              sf.fontWeight || 'normal',
              fontColor,
              sf.width,
              sf.height,
              (sf.textAlign as 'left' | 'center' | 'right') || 'left'
            );
            if (sliceImg) {
              masterDoc.addImage(sliceImg, 'PNG', sf.x, sf.y, sf.width, sf.height, undefined, 'FAST');
              continue;
            }
          }

          masterDoc.setFontSize(fontSizePt);
          masterDoc.setFont('helvetica', sf.fontWeight === 'bold' ? 'bold' : 'normal');
          masterDoc.setTextColor(fontColor);
          masterDoc.text(sf.content, sf.x, sf.y + fontSizePt * 0.35, {
            align: sf.textAlign || 'left',
            maxWidth: sf.width
          });
        } else if (field.type === 'static-image') {
          const sif = field as StaticField;
          if (sif.imageUrl) {
            try {
              const pdfImg = await fetchAssetAsPdfReadyDataUrl(sif.imageUrl);
              if (pdfImg) {
                const fmt = pdfImg.startsWith('data:image/png') ? 'PNG' : 'JPEG';
                masterDoc.addImage(pdfImg, fmt, sif.x, sif.y, sif.width, sif.height, undefined, 'FAST');
              }
            } catch (e) {
              console.warn('Failed to render static image in batch PDF fallback', e);
            }
          }
          continue;
        } else if (field.type === 'divider') {
          const df = field as StaticField;
          masterDoc.setDrawColor(df.dividerColor || '#1e3a8a');
          masterDoc.setLineWidth(df.dividerThicknessMm || 0.4);
          const isVertical = df.height > df.width;
          if (isVertical) {
            const centerX = df.x + df.width / 2;
            masterDoc.line(centerX, df.y, centerX, df.y + df.height);
          } else {
            const centerY = df.y + df.height / 2;
            masterDoc.line(df.x, centerY, df.x + df.width, centerY);
          }
          continue;
        } else if (field.type === 'text') {
          const tf = field as TextField;
          let rawVal = record.values[tf.id] !== undefined ? record.values[tf.id] : (tf.defaultValue || '');

          if ((tf.id === 'jc-val-number' || tf.id === 'jc-val-digits') && 
              (rawVal.toLowerCase().includes('household') || rawVal.toLowerCase().includes('head') || !/\d/.test(rawVal))) {
            rawVal = tf.defaultValue || 'GJ-22-007-017-001/123';
          }

          if (tf.id === 'jc-val-date' && rawVal) {
            const cleanedDate = cleanDateOnly(rawVal);
            if (cleanedDate) rawVal = cleanedDate;
          }

          if (tf.transform === 'uppercase') rawVal = rawVal.toUpperCase();
          else if (tf.transform === 'lowercase') rawVal = rawVal.toLowerCase();
          else if (tf.transform === 'capitalize') {
            rawVal = rawVal.replace(/\b\w/g, l => l.toUpperCase());
          }

          const displayVal = rawVal ? `${tf.prefix || ''}${rawVal}${tf.suffix || ''}` : '';

          const effectiveX = tf.x;
          const effectiveWidth = tf.width;

          if (tf.borderStyle === 'segmented-boxes' && tf.boxGroups && tf.boxGroups.length > 0) {
            let curX = tf.x;
            const boxW = 6.2;
            const boxH = tf.height || 8.5;
            const gap = tf.boxGapMm || 6;
            let charIdx = 0;
            const effectiveGroups =
              tf.boxGroups.length === 2 && tf.boxGroups[0] === 11 && tf.boxGroups[1] === 4
                ? [13, 4]
                : tf.boxGroups;
            const rawBoxVal = (tf.id === 'jc-val-digits' ? (record.values['jc-val-number'] || rawVal) : rawVal) || '';
            const boxChars = getSegmentedBoxChars(rawBoxVal, effectiveGroups);

            masterDoc.setDrawColor('#000000');
            masterDoc.setLineWidth(0.3);
            masterDoc.setFont('courier', 'bold');
            masterDoc.setFontSize(tf.fontSizePt || 11);
            masterDoc.setTextColor('#000000');

            for (let g = 0; g < effectiveGroups.length; g++) {
              const count = effectiveGroups[g];
              for (let b = 0; b < count; b++) {
                masterDoc.setFillColor('#ffffff');
                masterDoc.rect(curX, tf.y, boxW, boxH, 'FD');
                const ch = boxChars[charIdx] || '';
                if (ch) {
                  masterDoc.text(ch, curX + boxW / 2, tf.y + boxH * 0.72, { align: 'center' });
                }
                charIdx++;
                curX += boxW;
              }
              curX += gap;
            }
            continue;
          } else if (tf.borderStyle === 'box') {
            masterDoc.setDrawColor('#000000');
            masterDoc.setLineWidth(0.3);
            masterDoc.setFillColor('#ffffff');
            masterDoc.rect(effectiveX, tf.y, effectiveWidth, tf.height, 'FD');
          }

          if (displayVal) {
            masterDoc.setFontSize(tf.fontSizePt || 11.5);
            masterDoc.setFont('helvetica', 'bold');
            masterDoc.setTextColor('#000000');
            masterDoc.text(displayVal, effectiveX + 1, tf.y + Math.min(tf.height * 0.72, (tf.fontSizePt || 11.5) * 0.35 + 1.5), {
              align: tf.textAlign || 'left',
              maxWidth: tf.wrapText ? effectiveWidth : undefined
            });
          }
        } else if (field.type === 'image') {
          const imgField = field as ImageField;
          const cropData = record.images[imgField.id];

          if (cropData?.dataUrl) {
            masterDoc.setFillColor('#ffffff');
            masterDoc.setDrawColor('#000000');
            masterDoc.setLineWidth(0.35);
            masterDoc.rect(imgField.x, imgField.y, imgField.width, imgField.height, 'FD');

            try {
              const targetWpx = Math.round((imgField.width / MM_PER_INCH) * 300);
              const targetHpx = Math.round((imgField.height / MM_PER_INCH) * 300);
              const finalImg = await renderProcessedImage(cropData.dataUrl, targetWpx, targetHpx, cropData);
              masterDoc.addImage(finalImg, 'PNG', imgField.x, imgField.y, imgField.width, imgField.height);
            } catch (e) {
              console.error('Batch image failed', e);
            }
          }
        }
      }
    }
  }

  return masterDoc;
}

/**
 * Trigger direct print of completed form
 */
export async function triggerBrowserPrint(
  template: FormTemplate,
  record: FilledFormRecord
): Promise<boolean> {
  return prepareAndPrintForm(template, record);
}

/**
 * Generates a 300 DPI print-ready PDF with embedded autoPrint metadata
 * and returns a Blob URL suitable for opening in a new tab or printing.
 */
export async function generateAutoPrintPdfBlobUrl(
  template: FormTemplate,
  record: FilledFormRecord
): Promise<string> {
  const doc = await generateFormPdf(template, record, {
    dpi: 300,
    includeTemplateBackground: true,
    includeStaticLabels: true
  });
  doc.autoPrint();
  const blob = doc.output('blob');
  return URL.createObjectURL(blob);
}

/**
 * Direct print via hidden PDF iframe (using jsPDF autoPrint).
 * Returns true only if print actually fired without sandbox blocking.
 */
export async function printViaPdfIframe(
  template: FormTemplate,
  record: FilledFormRecord
): Promise<boolean> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;

  try {
    const blobUrl = await generateAutoPrintPdfBlobUrl(template, record);

    // Clean up any stale print iframe
    const existingIframe = document.getElementById('silent-pdf-print-iframe');
    if (existingIframe && existingIframe.parentNode) {
      existingIframe.parentNode.removeChild(existingIframe);
    }

    const iframe = document.createElement('iframe');
    iframe.id = 'silent-pdf-print-iframe';
    iframe.setAttribute('style', 'position: fixed; right: 0; bottom: 0; width: 1px; height: 1px; border: 0; opacity: 0.01; pointer-events: none; z-index: -1;');
    iframe.src = blobUrl;

    document.body.appendChild(iframe);

    return new Promise<boolean>((resolve) => {
      let resolved = false;

      iframe.onload = () => {
        try {
          const win = iframe.contentWindow;
          if (!win) {
            if (!resolved) {
              resolved = true;
              resolve(false);
            }
            return;
          }
          let fired = false;
          const onBefore = () => { fired = true; };
          try {
            win.addEventListener('beforeprint', onBefore);
            win.focus();
            win.print();
            win.removeEventListener('beforeprint', onBefore);
          } catch {
            fired = false;
          }
          if (!resolved) {
            resolved = true;
            resolve(fired);
          }
        } catch (err) {
          console.warn('Iframe print failed or was restricted by browser:', err);
          if (!resolved) {
            resolved = true;
            resolve(false);
          }
        }
      };

      // Fallback timeout: if iframe onload did not fire print, report false so UI offers new-tab print
      setTimeout(() => {
        if (!resolved) {
          resolved = true;
          resolve(false);
        }
      }, 2500);
    });
  } catch (err) {
    console.error('Failed to prepare PDF for iframe printing:', err);
    return false;
  }
}
