import type { FontFamilyKey, Unit } from '../types/editor';

/** Screen pixels per PDF point at 100% zoom (96 DPI / 72 PT = 1.3333...) */
export const PT_TO_PX = 96 / 72;
export const PT_PER_INCH = 72;
export const PT_PER_MM = 72 / 25.4;

export function ptToUnit(pt: number, unit: Unit): number {
  switch (unit) {
    case 'px':
      return pt * PT_TO_PX;
    case 'mm':
      return pt / PT_PER_MM;
    case 'in':
      return pt / PT_PER_INCH;
    case 'pt':
      return pt;
  }
}

export function unitToPt(value: number, unit: Unit): number {
  switch (unit) {
    case 'px':
      return value / PT_TO_PX;
    case 'mm':
      return value * PT_PER_MM;
    case 'in':
      return value * PT_PER_INCH;
    case 'pt':
      return value;
  }
}

export function formatUnitValue(pt: number, unit: Unit): string {
  const v = ptToUnit(pt, unit);
  if (unit === 'px') return `${Math.round(v)} px`;
  if (unit === 'pt') return `${Math.round(v)} pt`;
  if (unit === 'mm') return `${Math.round(v * 10) / 10} mm`;
  return `${Math.round(v * 100) / 100} in`;
}

export function ptToPx(pt: number, zoom: number): number {
  return pt * PT_TO_PX * zoom;
}

export function pxToPt(px: number, zoom: number): number {
  return px / (PT_TO_PX * zoom);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function hexToRgbNormalized(hex: string): { r: number; g: number; b: number } {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const intVal = Number.parseInt(full, 16);
  if (Number.isNaN(intVal)) {
    return { r: 0, g: 0, b: 0 };
  }
  return {
    r: ((intVal >> 16) & 255) / 255,
    g: ((intVal >> 8) & 255) / 255,
    b: (intVal & 255) / 255,
  };
}

export function cssFontFamily(
  key: FontFamilyKey,
  originalFontName?: string,
  originalCssFont?: string
): string {
  let fallback: string;
  switch (key) {
    case 'times':
      fallback = 'Georgia, "Times New Roman", Times, serif';
      break;
    case 'courier':
      fallback = '"Courier New", Courier, monospace';
      break;
    case 'helvetica':
    default:
      fallback = 'Arial, "Segoe UI", Inter, Helvetica, sans-serif';
      break;
  }

  const parts: string[] = [];
  if (originalFontName && originalFontName.trim()) {
    const clean = originalFontName.replace(/["']/g, '').trim();
    if (clean) parts.push(`"${clean}"`);
  }
  if (originalCssFont && originalCssFont.trim()) {
    parts.push(originalCssFont.trim());
  }
  parts.push(fallback);
  return parts.join(', ');
}

let idCounter = 0;
export function createId(prefix = 'id'): string {
  idCounter += 1;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${idCounter}`;
}

/**
 * Convert top-left editor rect (x, y, width, height) in pt to bottom-left PDF space.
 */
export function editorRectToPdfRect(
  x: number,
  y: number,
  width: number,
  height: number,
  pageHeightPt: number
): { x: number; y: number; width: number; height: number } {
  return {
    x,
    y: pageHeightPt - y - height,
    width,
    height,
  };
}
