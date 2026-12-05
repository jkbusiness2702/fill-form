import { PhysicalUnit, PageSize } from '../types';

export const MM_PER_INCH = 25.4;
export const PTS_PER_INCH = 72;
export const MM_PER_PT = MM_PER_INCH / PTS_PER_INCH; // ~0.352778 mm
export const PT_PER_MM = PTS_PER_INCH / MM_PER_INCH; // ~2.83465 pt

export const PAGE_SIZES_MM: Record<PageSize, { width: number; height: number; name: string }> = {
  A4: { width: 210, height: 297, name: 'A4 (210 × 297 mm)' },
  Letter: { width: 215.9, height: 279.4, name: 'Letter (8.5 × 11 in)' },
  Legal: { width: 215.9, height: 355.6, name: 'Legal (8.5 × 14 in)' },
  'ID-1': { width: 85.6, height: 53.98, name: 'ID-1 Standard Card (85.6 × 54 mm)' },
  Custom: { width: 210, height: 297, name: 'Custom Dimensions' }
};

/**
 * Convert any physical value to millimeters
 */
export function toMm(value: number, unit: PhysicalUnit, dpi = 96): number {
  if (isNaN(value)) return 0;
  switch (unit) {
    case 'mm':
      return value;
    case 'cm':
      return value * 10;
    case 'in':
      return value * MM_PER_INCH;
    case 'pt':
      return value * MM_PER_PT;
    case 'px':
      return (value / dpi) * MM_PER_INCH;
    default:
      return value;
  }
}

/**
 * Convert millimeters to target unit
 */
export function fromMm(mmValue: number, unit: PhysicalUnit, dpi = 96): number {
  if (isNaN(mmValue)) return 0;
  switch (unit) {
    case 'mm':
      return mmValue;
    case 'cm':
      return mmValue / 10;
    case 'in':
      return mmValue / MM_PER_INCH;
    case 'pt':
      return mmValue * PT_PER_MM;
    case 'px':
      return (mmValue / MM_PER_INCH) * dpi;
    default:
      return mmValue;
  }
}

/**
 * Helper to convert mm to screen pixels at given zoom scale & base DPI
 */
export function mmToScreenPx(mm: number, zoom = 1, dpi = 96): number {
  const basePx = (mm / MM_PER_INCH) * dpi;
  return basePx * zoom;
}

/**
 * Helper to convert screen pixels back to mm
 */
export function screenPxToMm(px: number, zoom = 1, dpi = 96): number {
  if (zoom === 0) return 0;
  const unscaledPx = px / zoom;
  return (unscaledPx / dpi) * MM_PER_INCH;
}

/**
 * Round a number to given decimal places
 */
export function roundTo(num: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(num * factor) / factor;
}

/**
 * Format value with unit string
 */
export function formatWithUnit(mmValue: number, unit: PhysicalUnit, decimals = 1, dpi = 96): string {
  const converted = fromMm(mmValue, unit, dpi);
  return `${roundTo(converted, decimals)} ${unit}`;
}

/**
 * Snap a value in mm to the closest grid interval in mm
 */
export function snapToGridMm(valueMm: number, gridSizeMm: number): number {
  if (gridSizeMm <= 0) return valueMm;
  return Math.round(valueMm / gridSizeMm) * gridSizeMm;
}

/**
 * Rotate a 2D vector (dx, dy) clockwise by angleDeg degrees.
 */
export function rotateVector(dx: number, dy: number, angleDeg: number): { x: number; y: number } {
  if (!angleDeg) return { x: dx, y: dy };
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return {
    x: dx * cos - dy * sin,
    y: dx * sin + dy * cos
  };
}

/**
 * Compute axis-aligned bounding box dimensions of a rectangle rotated around its center.
 */
export function getRotatedBoundingBoxSize(
  width: number,
  height: number,
  rotationDeg = 0
): { width: number; height: number } {
  if (!rotationDeg) return { width, height };
  const rad = (rotationDeg * Math.PI) / 180;
  const absCos = Math.abs(Math.cos(rad));
  const absSin = Math.abs(Math.sin(rad));
  return {
    width: width * absCos + height * absSin,
    height: width * absSin + height * absCos
  };
}

/**
 * Clamp a field's (x, y) position so its rotated visual bounding box can move
 * across every corner and side right up to the paper edges.
 */
export function clampFieldToPaper(
  x: number,
  y: number,
  width: number,
  height: number,
  fieldRotationDeg: number,
  paperWidthMm: number,
  paperHeightMm: number,
  snapGridMm = 0
): { x: number; y: number } {
  const rotBox = getRotatedBoundingBoxSize(width, height, fieldRotationDeg);
  const offsetX = (width - rotBox.width) / 2;
  const offsetY = (height - rotBox.height) / 2;

  let visX = x + offsetX;
  let visY = y + offsetY;

  if (snapGridMm > 0) {
    visX = snapToGridMm(visX, snapGridMm);
    visY = snapToGridMm(visY, snapGridMm);
  }

  const rawMaxVisX = paperWidthMm - rotBox.width;
  const minVisX = Math.min(0, rawMaxVisX);
  const maxVisX = Math.max(0, rawMaxVisX);

  const rawMaxVisY = paperHeightMm - rotBox.height;
  const minVisY = Math.min(0, rawMaxVisY);
  const maxVisY = Math.max(0, rawMaxVisY);

  visX = Math.max(minVisX, Math.min(maxVisX, visX));
  visY = Math.max(minVisY, Math.min(maxVisY, visY));

  return {
    x: roundTo(visX - offsetX, 1),
    y: roundTo(visY - offsetY, 1)
  };
}
