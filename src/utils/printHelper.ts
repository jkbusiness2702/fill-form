import { FormTemplate, FilledFormRecord, StaticField } from '../types';

const assetDataUrlCache = new Map<string, string>();

/**
 * Returns a pre-cached base64 data: URL for a static asset path if available.
 */
export function getCachedAssetDataUrl(url?: string): string | undefined {
  if (!url) return undefined;
  return assetDataUrlCache.get(url);
}

/**
 * Preloads template static images and backgrounds into base64 data: URLs
 * so both direct printing and standalone print tabs render 100% of images instantly
 * without external requests or auth cookie mismatches.
 */
export async function preloadTemplateAssets(template: FormTemplate): Promise<void> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return;

  const urls = new Set<string>();
  if (template.backgroundImageUrl) urls.add(template.backgroundImageUrl);
  if (template.pageBackgrounds) {
    Object.values(template.pageBackgrounds).forEach(u => {
      if (u) urls.add(u);
    });
  }
  template.fields.forEach(f => {
    if (f.type === 'static-image') {
      const sf = f as StaticField;
      if (sf.imageUrl) urls.add(sf.imageUrl);
    }
  });

  await Promise.all(
    Array.from(urls).map(async (url) => {
      if (!url || url.startsWith('data:') || assetDataUrlCache.has(url)) return;
      try {
        const res = await fetch(url, { credentials: 'include' });
        if (!res.ok) return;
        const blob = await res.blob();
        const dataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(reader.error);
          reader.readAsDataURL(blob);
        });
        if (dataUrl.startsWith('data:')) {
          assetDataUrlCache.set(url, dataUrl);
        }
      } catch {
        // Ignore network errors during background preload
      }
    })
  );
}

/**
 * Computes valid CSS @page size string.
 * Note: CSS Paged Media forbids combining numeric dimensions with portrait/landscape keywords
 * (e.g. "210mm 297mm portrait" is invalid CSS and ignored by Chrome).
 */
function getValidCssPageSize(template: FormTemplate): { cssSize: string; widthMm: number; heightMm: number } {
  const orientation = template.orientation || 'portrait';
  let widthMm = template.widthMm || 210;
  let heightMm = template.heightMm || 297;

  if (orientation === 'landscape' && widthMm < heightMm) {
    [widthMm, heightMm] = [heightMm, widthMm];
  } else if (orientation === 'portrait' && widthMm > heightMm) {
    [widthMm, heightMm] = [heightMm, widthMm];
  }

  return {
    cssSize: `${widthMm}mm ${heightMm}mm`,
    widthMm,
    heightMm
  };
}

/**
 * Configure the dynamic @page size, paper orientation, and millimeter boundaries
 */
export function applyPrintPageStyles(template: FormTemplate): void {
  if (typeof document === 'undefined') return;

  let styleEl = document.getElementById('dynamic-print-page-style') as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = document.createElement('style');
    styleEl.id = 'dynamic-print-page-style';
    document.head.appendChild(styleEl);
  }

  const { cssSize } = getValidCssPageSize(template);

  styleEl.textContent = `
    @page {
      size: ${cssSize};
      margin: 0mm;
    }
    @page :left {
      margin: 0mm;
    }
    @page :right {
      margin: 0mm;
    }
  `;
}

/**
 * Synchronous native browser print trigger that preserves active user gesture
 * and accurately detects whether the browser / iframe sandbox allowed window.print().
 *
 * Returns true ONLY if the browser genuinely initiated printing (beforeprint fired).
 * Returns false if blocked by a sandboxed iframe (missing allow-modals) or an error.
 */
export function triggerNativePrint(template: FormTemplate): boolean {
  if (typeof window === 'undefined') return false;

  try {
    // 1. Apply accurate @page paper dimensions
    applyPrintPageStyles(template);

    // 2. Remove focus from any active input to prevent blue focus rings or carats in print
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    // 3. Track whether the browser actually fires 'beforeprint'.
    // Chrome/Edge/Firefox/Safari silently drop window.print() inside sandboxed iframes
    // lacking 'allow-modals', in which case beforeprint NEVER fires.
    let beforePrintFired = false;
    const onBeforePrint = () => {
      beforePrintFired = true;
    };

    window.addEventListener('beforeprint', onBeforePrint);
    try {
      window.print();
    } finally {
      window.removeEventListener('beforeprint', onBeforePrint);
    }

    return beforePrintFired;
  } catch (err) {
    console.warn('Native window.print() failed or was blocked by browser sandbox:', err);
    return false;
  }
}

/**
 * Escapes HTML special characters for safe embedding in generated print document title.
 */
function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Replaces relative asset paths in rendered markup with cached base64 data URLs
 * or full origin URLs, and removes crossOrigin="anonymous" attributes that strip cookies.
 */
function inlineAssetUrlsInMarkup(markup: string, origin: string): string {
  let result = markup.replace(/\s+crossorigin=(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // Replace any cached asset paths directly with inline base64 data URLs
  assetDataUrlCache.forEach((dataUrl, assetPath) => {
    const escapedPath = assetPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    result = result.replace(new RegExp(escapedPath, 'g'), dataUrl);
  });

  // Fallback for any remaining root-relative /assets/ paths
  result = result
    .replace(/src="\/assets\//g, `src="${origin}/assets/`)
    .replace(/src='\/assets\//g, `src='${origin}/assets/`)
    .replace(/url\((["']?)\/assets\//g, `url($1${origin}/assets/`);

  return result;
}

/**
 * Builds a self-contained HTML Blob URL from the rendered #printable-form-container.
 * Opening this Blob URL in a new top-level browser tab bypasses iframe sandbox
 * restrictions on window.print(), preserves all Gujarati fonts, yellow/blue backgrounds,
 * inlined images/photos, checkboxes, and auto-opens the OS print dialog on load.
 */
export function buildPrintableHtmlBlobUrl(
  template: FormTemplate,
  record?: FilledFormRecord
): string | null {
  if (typeof document === 'undefined' || typeof window === 'undefined') return null;

  const container = document.getElementById('printable-form-container');
  if (!container) return null;

  const origin = window.location.origin;
  const { cssSize, widthMm, heightMm } = getValidCssPageSize(template);
  const orientation = template.orientation || 'portrait';
  const docTitle = escapeHtml(record?.title || template.name || 'Print Form');

  const bodyMarkup = inlineAssetUrlsInMarkup(container.innerHTML, origin);

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <base href="${origin}/" />
  <title>${docTitle} - Print</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;600&family=Playfair+Display:ital,wght@0,600;1,400&family=Noto+Sans+Gujarati:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>
    *, *::before, *::after {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      color-adjust: exact !important;
    }

    @page {
      size: ${cssSize};
      margin: 0mm;
    }
    @page :left { margin: 0mm; }
    @page :right { margin: 0mm; }

    html, body {
      margin: 0;
      padding: 0;
      background: #cbd5e1;
      font-family: 'Plus Jakarta Sans', 'Noto Sans Gujarati', sans-serif;
    }

    .print-toolbar {
      position: sticky;
      top: 0;
      z-index: 9999;
      background: #0f172a;
      color: #f8fafc;
      padding: 12px 20px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.25);
    }

    .print-toolbar-title {
      font-size: 14px;
      font-weight: 700;
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .print-toolbar-badge {
      font-size: 11px;
      font-weight: 600;
      padding: 3px 8px;
      border-radius: 6px;
      background: rgba(59, 130, 246, 0.2);
      color: #93c5fd;
      border: 1px solid rgba(59, 130, 246, 0.35);
    }

    .print-toolbar-actions {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .print-btn {
      background: #2563eb;
      color: #ffffff;
      border: none;
      padding: 8px 18px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .print-btn:hover { background: #1d4ed8; }

    .sheets-wrapper {
      padding: 24px 0 40px 0;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 20px;
    }

    .print-page {
      box-shadow: 0 12px 30px rgba(15, 23, 42, 0.25);
      background-color: #ffffff;
      flex-shrink: 0;
    }

    @media print {
      html, body {
        width: ${widthMm}mm !important;
        margin: 0 !important;
        padding: 0 !important;
        background: transparent !important;
      }
      .print-toolbar {
        display: none !important;
      }
      .sheets-wrapper {
        padding: 0 !important;
        margin: 0 !important;
        gap: 0 !important;
        display: block !important;
        width: ${widthMm}mm !important;
      }
      .print-page {
        box-shadow: none !important;
        margin: 0 !important;
        width: ${widthMm}mm !important;
        height: ${Math.max(10, heightMm - 0.5)}mm !important;
        page-break-inside: avoid !important;
        break-inside: avoid !important;
        page-break-after: always !important;
        break-after: page !important;
      }
      .print-page-last,
      .print-page:last-child {
        page-break-after: avoid !important;
        break-after: avoid !important;
      }
    }
  </style>
</head>
<body>
  <div class="print-toolbar">
    <div class="print-toolbar-title">
      <span>${docTitle}</span>
      <span class="print-toolbar-badge">${widthMm} × ${heightMm} mm (${orientation})</span>
    </div>
    <div class="print-toolbar-actions">
      <span style="font-size: 12px; color: #94a3b8;">Tip: Choose A4 Paper & enable "Background graphics"</span>
      <button class="print-btn" onclick="window.print()">Print Now (Ctrl+P)</button>
    </div>
  </div>
  <div class="sheets-wrapper">
    ${bodyMarkup}
  </div>
  <script>
    (function() {
      function readyAndPrint() {
        var imgs = Array.prototype.slice.call(document.images || []);
        var imgPromises = imgs.map(function(img) {
          if (img.complete && img.naturalWidth > 0) return Promise.resolve();
          return new Promise(function(res) {
            img.addEventListener('load', res, { once: true });
            img.addEventListener('error', res, { once: true });
            setTimeout(res, 1500);
          });
        });
        var fontsPromise = (document.fonts && document.fonts.ready)
          ? document.fonts.ready.catch(function() {})
          : Promise.resolve();
        Promise.all([fontsPromise].concat(imgPromises)).then(function() {
          setTimeout(function() {
            try { window.print(); } catch (e) {}
          }, 300);
        });
      }
      if (document.readyState === 'complete') {
        readyAndPrint();
      } else {
        window.addEventListener('load', readyAndPrint, { once: true });
      }
    })();
  </script>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  return URL.createObjectURL(blob);
}

/**
 * Opens a Blob URL in a new unsandboxed browser tab using an anchor element click
 * (avoids window.open while honoring user gesture activation).
 */
export function openBlobUrlInNewTab(blobUrl: string): boolean {
  if (typeof document === 'undefined' || !blobUrl) return false;
  try {
    const a = document.createElement('a');
    a.href = blobUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      if (a.parentNode) a.parentNode.removeChild(a);
    }, 100);
    return true;
  } catch (err) {
    console.warn('Failed to open printable view in new tab:', err);
    return false;
  }
}

/**
 * Prepares the printable DOM and triggers native printing.
 * Called when the user initiates a print command.
 */
export async function prepareAndPrintForm(
  template: FormTemplate,
  _record?: FilledFormRecord
): Promise<boolean> {
  return triggerNativePrint(template);
}
