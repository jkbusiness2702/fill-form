import { ImageCropData, ImageFitMode } from '../types';

/**
 * Extract image data URL from ClipboardEvent items
 */
export async function getImagesFromClipboard(event: ClipboardEvent): Promise<string[]> {
  const images: string[] = [];
  const items = event.clipboardData?.items;
  if (!items) return images;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.type.indexOf('image') !== -1) {
      const blob = item.getAsFile();
      if (blob) {
        const dataUrl = await fileToDataUrl(blob);
        images.push(dataUrl);
      }
    }
  }

  return images;
}

/**
 * Read File to Base64 Data URL
 */
export function fileToDataUrl(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = (err) => reject(err);
    reader.readAsDataURL(file);
  });
}

/**
 * Fetch or load an image from any URL/blob/base64 string and convert it into a pure data:image/png;base64 Data URL
 */
export async function fetchAndAddImage(src: string): Promise<string | null> {
  if (!src) return null;
  if (src.startsWith('data:image')) {
    return src;
  }

  // 1. Try direct fetch -> Blob -> FileReader
  try {
    const response = await fetch(src);
    if (response.ok) {
      const blob = await response.blob();
      if (blob.type.startsWith('image/')) {
        return await fileToDataUrl(blob);
      }
    }
  } catch (err) {
    console.warn('Direct fetch failed (likely CORS), trying proxy:', src);
  }

  // 2. Try proxy fetch -> Blob -> FileReader
  try {
    const proxyUrl = 'https://corsproxy.io/?' + encodeURIComponent(src);
    const response = await fetch(proxyUrl);
    if (response.ok) {
      const blob = await response.blob();
      return await fileToDataUrl(blob);
    }
  } catch (err) {
    console.warn('Proxy fetch failed for:', src, err);
  }

  // 3. Try Canvas drawing with crossOrigin = 'anonymous'
  try {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          canvas.width = img.width || 300;
          canvas.height = img.height || 400;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0);
            resolve(canvas.toDataURL('image/png'));
          } else {
            reject(new Error('No canvas context'));
          }
        } catch (e) {
          reject(e);
        }
      };
      img.onerror = reject;
      img.src = src;
    });
    if (dataUrl && dataUrl.startsWith('data:image')) {
      return dataUrl;
    }
  } catch (err) {
    console.warn('Canvas render load failed for:', src, err);
  }

  // 4. Fallback to original src if all else fails
  return src;
}

/**
 * Render image into a canvas with exact width/height in px based on fitMode & pan/zoom
 */
export async function renderProcessedImage(
  dataUrl: string,
  targetWidthPx: number,
  targetHeightPx: number,
  cropData: Partial<ImageCropData> = {}
): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = targetWidthPx;
      canvas.height = targetHeightPx;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        return resolve(dataUrl);
      }

      const fitMode: ImageFitMode = cropData.fitMode || 'crop';
      const zoom = cropData.zoom || 1;
      const panXPercent = cropData.panX || 0; // -100 to 100
      const panYPercent = cropData.panY || 0; // -100 to 100
      const rotation = cropData.rotation || 0;

      ctx.clearRect(0, 0, targetWidthPx, targetHeightPx);

      if (rotation !== 0) {
        ctx.save();
        ctx.translate(targetWidthPx / 2, targetHeightPx / 2);
        ctx.rotate((rotation * Math.PI) / 180);
        ctx.translate(-targetWidthPx / 2, -targetHeightPx / 2);
      }

      if (fitMode === 'fill') {
        // Stretch to exact dimensions
        ctx.drawImage(img, 0, 0, targetWidthPx, targetHeightPx);
      } else if (fitMode === 'fit') {
        // Fit inside box preserving aspect ratio, centered
        const hRatio = targetWidthPx / img.width;
        const vRatio = targetHeightPx / img.height;
        const ratio = Math.min(hRatio, vRatio) * zoom;

        const renderW = img.width * ratio;
        const renderH = img.height * ratio;

        const panX = (panXPercent / 100) * (targetWidthPx / 2);
        const panY = (panYPercent / 100) * (targetHeightPx / 2);

        const x = (targetWidthPx - renderW) / 2 + panX;
        const y = (targetHeightPx - renderH) / 2 + panY;

        ctx.drawImage(img, x, y, renderW, renderH);
      } else {
        // 'crop' mode (fill entire container preserving aspect ratio, with zoom & pan)
        const hRatio = targetWidthPx / img.width;
        const vRatio = targetHeightPx / img.height;
        const ratio = Math.max(hRatio, vRatio) * zoom;

        const renderW = img.width * ratio;
        const renderH = img.height * ratio;

        const panX = (panXPercent / 100) * ((renderW - targetWidthPx) / 2);
        const panY = (panYPercent / 100) * ((renderH - targetHeightPx) / 2);

        const x = (targetWidthPx - renderW) / 2 + panX;
        const y = (targetHeightPx - renderH) / 2 + panY;

        ctx.drawImage(img, x, y, renderW, renderH);
      }

      if (rotation !== 0) {
        ctx.restore();
      }

      try {
        resolve(canvas.toDataURL('image/png', 0.95));
      } catch (e) {
        reject(e);
      }
    };
    img.onerror = reject;
    img.src = dataUrl;
  });
}
