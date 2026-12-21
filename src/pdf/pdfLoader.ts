import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from 'pdfjs-dist/types/src/display/api';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { DetectedTextBlock, FontFamilyKey, PageModel } from '../types/editor';
import { createId } from '../utils/units';

// Configure dedicated Web Worker so PDF parsing/rendering never blocks the UI thread
pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface LoadedSourcePdf {
  id: string;
  name: string;
  /** Raw bytes preserved for lossless pdf-lib export */
  bytes: Uint8Array;
  proxy: PDFDocumentProxy;
}

const sourceStore = new Map<string, LoadedSourcePdf>();
const textBlocksCache = new Map<string, DetectedTextBlock[]>();

export function getSourcePdfBytes(sourcePdfId: string): Uint8Array | undefined {
  return sourceStore.get(sourcePdfId)?.bytes;
}

export function getSourcePdfProxy(sourcePdfId: string): PDFDocumentProxy | undefined {
  return sourceStore.get(sourcePdfId)?.proxy;
}

/**
 * Load an existing PDF file into the worker-backed store and return PageModels.
 */
export async function loadPdfFile(
  file: File
): Promise<{ sourcePdfId: string; title: string; pages: PageModel[] }> {
  const buffer = await file.arrayBuffer();
  const originalBytes = new Uint8Array(buffer);
  // pdf.js transfers/detaches the buffer it receives, so always clone a copy for pdf.js
  // and keep `originalBytes` intact for pdf-lib export!
  const workerCopy = originalBytes.slice();

  const loadingTask = pdfjsLib.getDocument({
    data: workerCopy,
    useSystemFonts: true,
    isEvalSupported: false,
  });

  const proxy = await loadingTask.promise;
  const sourcePdfId = createId('pdf');

  sourceStore.set(sourcePdfId, {
    id: sourcePdfId,
    name: file.name,
    bytes: originalBytes,
    proxy,
  });

  const pages: PageModel[] = [];
  for (let i = 0; i < proxy.numPages; i += 1) {
    const page = await proxy.getPage(i + 1);
    const viewport = page.getViewport({ scale: 1 });
    pages.push({
      id: createId('page'),
      source: {
        sourcePdfId,
        pageIndex: i,
        originalWidthPt: viewport.width,
        originalHeightPt: viewport.height,
      },
      widthPt: viewport.width,
      heightPt: viewport.height,
      originalWidthPt: viewport.width,
      originalHeightPt: viewport.height,
      rotation: 0,
      backgroundColor: '#ffffff',
      margins: { top: 54, right: 54, bottom: 54, left: 54 },
      elements: [],
      replacedBlockIds: [],
    });
  }

  const title = file.name.replace(/\.pdf$/i, '') || 'Untitled Document';
  return { sourcePdfId, title, pages };
}

/**
 * Render a PDF page onto an HTMLCanvasElement at the requested scale.
 * Returns the pdf.js RenderTask so callers can cancel stale renders on rapid zoom.
 */
export async function renderSourcePageToCanvas(
  sourcePdfId: string,
  pageIndex: number,
  canvas: HTMLCanvasElement,
  scale: number,
  rotation: 0 | 90 | 180 | 270 = 0
): Promise<RenderTask | null> {
  const entry = sourceStore.get(sourcePdfId);
  if (!entry) return null;

  const page: PDFPageProxy = await entry.proxy.getPage(pageIndex + 1);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const viewport = page.getViewport({
    scale: scale * dpr,
    rotation: (page.rotate + rotation) % 360,
  });

  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));

  const ctx = canvas.getContext('2d', { alpha: false });
  if (!ctx) return null;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  const task = page.render({
    canvasContext: ctx,
    viewport,
  });
  return task;
}

interface PdfCommonFontObj {
  name?: string;
  loadedName?: string;
  bold?: boolean;
  italic?: boolean;
  black?: boolean;
  fallbackName?: string;
  systemFontInfo?: {
    css?: string;
    loadedName?: string;
    style?: string;
  } | null;
}

const KNOWN_FONT_ALIASES: Array<[RegExp, string, FontFamilyKey]> = [
  [/times\s*new\s*roman|timesnewroman/i, 'Times New Roman', 'times'],
  [/^times/i, 'Times New Roman', 'times'],
  [/georgia/i, 'Georgia', 'times'],
  [/cambria/i, 'Cambria', 'times'],
  [/garamond/i, 'Garamond', 'times'],
  [/palatino/i, 'Palatino Linotype', 'times'],
  [/david/i, 'David', 'times'],
  [/frank\s*ruhl/i, 'Frank Ruhl Libre', 'times'],
  [/courier\s*new|couriernew/i, 'Courier New', 'courier'],
  [/^courier/i, 'Courier New', 'courier'],
  [/consolas/i, 'Consolas', 'courier'],
  [/menlo/i, 'Menlo', 'courier'],
  [/monaco/i, 'Monaco', 'courier'],
  [/jetbrains\s*mono/i, 'JetBrains Mono', 'courier'],
  [/calibri/i, 'Calibri', 'helvetica'],
  [/arial/i, 'Arial', 'helvetica'],
  [/helvetica\s*neue/i, 'Helvetica Neue', 'helvetica'],
  [/helvetica/i, 'Helvetica', 'helvetica'],
  [/segoe\s*ui|segoeui/i, 'Segoe UI', 'helvetica'],
  [/verdana/i, 'Verdana', 'helvetica'],
  [/tahoma/i, 'Tahoma', 'helvetica'],
  [/trebuchet/i, 'Trebuchet MS', 'helvetica'],
  [/roboto/i, 'Roboto', 'helvetica'],
  [/open\s*sans|opensans/i, 'Open Sans', 'helvetica'],
  [/lato/i, 'Lato', 'helvetica'],
  [/inter/i, 'Inter', 'helvetica'],
  [/montserrat/i, 'Montserrat', 'helvetica'],
  [/noto\s*sans/i, 'Noto Sans', 'helvetica'],
  [/heebo/i, 'Heebo', 'helvetica'],
  [/assistant/i, 'Assistant', 'helvetica'],
  [/rubik/i, 'Rubik', 'helvetica'],
];

/**
 * Parse a real PDF font descriptor (e.g. "BCDEEE+Calibri-Bold" or "TimesNewRomanPS-BoldItalicMT")
 * into a clean display font name, PDF export base family, bold, numeric fontWeight, and italic flags.
 */
export function parsePdfFontDescriptor(
  rawDescriptor: string,
  styleFamily = '',
  fontObj?: PdfCommonFontObj,
  isFauxBold = false
): {
  fontFamily: FontFamilyKey;
  originalFontName?: string;
  bold: boolean;
  fontWeight: number;
  italic: boolean;
} {
  // Strip 6-letter PDF subset prefix like "BCDEEE+"
  const rawName = fontObj?.name || fontObj?.loadedName || rawDescriptor || '';
  const stripped = rawName.replace(/^[A-Z]{6}\+/, '').trim();
  const sysStyle = fontObj?.systemFontInfo?.style ?? '';

  const combined = `${stripped} ${styleFamily} ${fontObj?.fallbackName ?? ''} ${sysStyle}`.toLowerCase();

  // Detect exact weight tier (check ExtraBold/Black and SemiBold/DemiBold before generic Bold)
  let fontWeight = 400;
  if (fontObj?.black || /(black|heavy|ultrabold|ultra-bold|extrabold|extra-bold|\b800\b|\b900\b|[-_]800|[-_]900|w8|w9)/i.test(stripped)) {
    fontWeight = 800;
  } else if (/(semibold|semi-bold|demibold|demi-bold|demi|[-_]600|\b600\b|w6)/i.test(stripped)) {
    fontWeight = 600;
  } else if (
    isFauxBold ||
    fontObj?.bold ||
    /bold/i.test(sysStyle) ||
    /(bold|\bbd\b|,bold|[-_]700|\b700\b|w7|[-_]b$)/i.test(stripped)
  ) {
    fontWeight = 700;
  } else if (/(medium|[-_]500|\b500\b|w5)/i.test(stripped)) {
    fontWeight = 500;
  }

  const bold = fontWeight >= 600;
  const italic =
    Boolean(fontObj?.italic) ||
    /italic|oblique/i.test(sysStyle) ||
    /(italic|oblique|slant|\bit\b|,italic|[-_]i$)/i.test(stripped);

  // Check known real font names first
  for (const [pattern, cleanName, familyKey] of KNOWN_FONT_ALIASES) {
    if (pattern.test(stripped)) {
      return {
        fontFamily: familyKey,
        originalFontName: cleanName,
        bold,
        fontWeight,
        italic,
      };
    }
  }

  // Fallback category from descriptor/style
  let fontFamily: FontFamilyKey = 'helvetica';
  if (
    combined.includes('mono') ||
    combined.includes('courier') ||
    combined.includes('code') ||
    combined.includes('consolas')
  ) {
    fontFamily = 'courier';
  } else if (
    (combined.includes('serif') && !combined.includes('sans-serif') && !combined.includes('sans')) ||
    combined.includes('roman') ||
    combined.includes('garamond') ||
    combined.includes('georgia') ||
    combined.includes('cambria')
  ) {
    fontFamily = 'times';
  }

  // Clean generic PDF font name (skip opaque pdf.js internal IDs like "g_d0_f1" or "CIDFont+F1")
  let originalFontName: string | undefined;
  if (
    stripped &&
    !/^g_d\d+_f\d+$/i.test(stripped) &&
    !/^cidfont/i.test(stripped) &&
    !/^f\d+$/i.test(stripped)
  ) {
    const cleaned = stripped
      .replace(/[,_-](bolditalic|boldoblique|semibold|extrabold|ultrabold|demibold|bold|italic|oblique|regular|roman|medium|light|thin|black|heavy|mt|ps|std|pro|lt|\d{3}|w\d)$/gi, '')
      .replace(/(BoldItalic|BoldOblique|SemiBold|ExtraBold|UltraBold|Bold|Italic|Oblique|Regular|Medium|Light|PSMT|MT|PS)$/g, '')
      .replace(/[-_]+/g, ' ')
      .replace(/([a-z])([A-Z])/g, '$1 $2')
      .replace(/\s+/g, ' ')
      .trim();
    if (cleaned.length >= 2) {
      originalFontName = cleaned;
    }
  }

  return { fontFamily, originalFontName, bold, fontWeight, italic };
}

/**
 * Safely await a PDF.js font object from page.commonObjs / page.objs.
 * Required when pdf.js runs in a Web Worker, where commonObjs.has(id) may still be false
 * immediately after getOperatorList() returns.
 */
async function resolveCommonFontObj(
  page: PDFPageProxy,
  fontName: string
): Promise<PdfCommonFontObj | undefined> {
  try {
    if (page.commonObjs.has(fontName)) {
      return page.commonObjs.get(fontName) as PdfCommonFontObj;
    }
    if (page.objs.has(fontName)) {
      return page.objs.get(fontName) as PdfCommonFontObj;
    }
  } catch {
    // Fall through to async callback wait
  }

  return new Promise<PdfCommonFontObj | undefined>((resolve) => {
    let settled = false;
    const finish = (val: PdfCommonFontObj | undefined) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(val);
    };
    const timer = setTimeout(() => finish(undefined), 600);
    try {
      page.commonObjs.get(fontName, (obj: unknown) => {
        finish(obj as PdfCommonFontObj | undefined);
      });
    } catch {
      finish(undefined);
    }
  });
}

interface RawSpan {
  str: string;
  x: number;
  yTop: number;
  width: number;
  height: number;
  fontSize: number;
  fontFamily: FontFamilyKey;
  originalFontName?: string;
  bold: boolean;
  fontWeight: number;
  italic: boolean;
}

/**
 * Extract editable text lines/blocks from an imported PDF page for Acrobat-style in-place editing.
 * Results are cached per (sourcePdfId, pageIndex).
 */
export async function extractPageTextBlocks(
  sourcePdfId: string,
  pageIndex: number
): Promise<DetectedTextBlock[]> {
  const cacheKey = `${sourcePdfId}:${pageIndex}`;
  const cached = textBlocksCache.get(cacheKey);
  if (cached) return cached;

  const entry = sourceStore.get(sourcePdfId);
  if (!entry) return [];

  const page = await entry.proxy.getPage(pageIndex + 1);
  const viewport = page.getViewport({ scale: 1 });

  // Inspect operator list to populate commonObjs AND detect PDF faux-bold (setTextRenderingMode === 2: Fill+Stroke)
  const fauxBoldFonts = new Set<string>();
  try {
    const opList = await page.getOperatorList();
    let activeOpFont = '';
    let textRenderMode = 0;
    const OPS = pdfjsLib.OPS;
    for (let i = 0; i < opList.fnArray.length; i += 1) {
      const fn = opList.fnArray[i];
      const args = opList.argsArray[i];
      if (fn === OPS.setFont && Array.isArray(args) && typeof args[0] === 'string') {
        activeOpFont = args[0];
      } else if (fn === OPS.setTextRenderingMode && Array.isArray(args)) {
        textRenderMode = Number(args[0]) || 0;
      } else if (
        (fn === OPS.showText || fn === OPS.showSpacedText) &&
        activeOpFont &&
        textRenderMode === 2
      ) {
        fauxBoldFonts.add(activeOpFont);
      }
    }
  } catch {
    // Operator list inspection is best-effort
  }

  const textContent = await page.getTextContent();
  const styles = textContent.styles as
    | Record<string, { fontFamily?: string; ascent?: number; descent?: number }>
    | undefined;

  // Collect all unique font names on this page and await their real descriptors asynchronously!
  const uniqueFontNames = new Set<string>();
  for (const item of textContent.items) {
    if ('str' in item && item.str.trim() && item.fontName) {
      uniqueFontNames.add(item.fontName);
    }
  }

  const resolvedFonts = new Map<string, PdfCommonFontObj | undefined>();
  await Promise.all(
    Array.from(uniqueFontNames).map(async (fn) => {
      const obj = await resolveCommonFontObj(page, fn);
      resolvedFonts.set(fn, obj);
    })
  );

  const spans: RawSpan[] = [];
  for (const item of textContent.items) {
    if (!('str' in item)) continue;
    const str = item.str;
    if (!str || !str.trim()) continue;

    // Transform PDF text matrix into viewport (top-left origin) coordinates
    const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
    const fontSize = Math.max(6, Math.hypot(tx[2], tx[3]) || Math.hypot(tx[0], tx[1]) || 12);
    const x = tx[4];
    const styleObj = styles?.[item.fontName];
    const ascentRatio =
      styleObj?.ascent && styleObj.ascent > 0.4 && styleObj.ascent < 1.3
        ? styleObj.ascent
        : 0.85;
    // tx[5] is baseline in top-left coords
    const yTop = tx[5] - fontSize * ascentRatio;
    const width = Math.max(item.width || str.length * fontSize * 0.5, 4);
    const height = Math.max(item.height || fontSize * 1.2, fontSize * 1.15);

    const styleFamily = styleObj?.fontFamily ?? '';
    const commonFontObj = resolvedFonts.get(item.fontName);
    const parsedFont = parsePdfFontDescriptor(
      item.fontName,
      styleFamily,
      commonFontObj,
      fauxBoldFonts.has(item.fontName)
    );

    spans.push({
      str,
      x,
      yTop,
      width,
      height,
      fontSize,
      fontFamily: parsedFont.fontFamily,
      originalFontName: parsedFont.originalFontName,
      bold: parsedFont.bold,
      fontWeight: parsedFont.fontWeight,
      italic: parsedFont.italic,
    });
  }

  // Sort spans top-to-bottom, then left-to-right
  spans.sort((a, b) => {
    const dy = a.yTop - b.yTop;
    if (Math.abs(dy) > Math.min(a.fontSize, b.fontSize) * 0.45) return dy;
    return a.x - b.x;
  });

  // Group spans on the same horizontal line into clean editable blocks
  const blocks: DetectedTextBlock[] = [];
  let current: {
    texts: string[];
    x: number;
    y: number;
    right: number;
    bottom: number;
    fontSize: number;
    fontFamily: FontFamilyKey;
    originalFontName?: string;
    bold: boolean;
    fontWeight: number;
    italic: boolean;
  } | null = null;

  const flush = () => {
    if (!current) return;
    const mergedText = current.texts.join('').replace(/\s+/g, ' ').trim();
    if (!mergedText) {
      current = null;
      return;
    }
    blocks.push({
      id: `blk_${sourcePdfId}_${pageIndex}_${blocks.length}`,
      text: mergedText,
      x: Math.max(0, current.x - 1),
      y: Math.max(0, current.y - 1),
      width: Math.max(24, current.right - current.x + 4),
      height: Math.max(current.fontSize * 1.25, current.bottom - current.y + 2),
      fontSize: Math.round(current.fontSize * 10) / 10,
      fontFamily: current.fontFamily,
      originalFontName: current.originalFontName,
      bold: current.bold,
      fontWeight: current.fontWeight,
      italic: current.italic,
    });
    current = null;
  };

  for (const s of spans) {
    if (!current) {
      current = {
        texts: [s.str],
        x: s.x,
        y: s.yTop,
        right: s.x + s.width,
        bottom: s.yTop + s.height,
        fontSize: s.fontSize,
        fontFamily: s.fontFamily,
        originalFontName: s.originalFontName,
        bold: s.bold,
        fontWeight: s.fontWeight,
        italic: s.italic,
      };
      continue;
    }

    // Detect double-struck faux-bold (identical text drawn twice within ~1.8pt offset)
    const lastText = current.texts[current.texts.length - 1];
    if (
      lastText.trim() === s.str.trim() &&
      Math.abs(s.x - current.x) < 2 &&
      Math.abs(s.yTop - current.y) < 2
    ) {
      current.bold = true;
      current.fontWeight = Math.max(current.fontWeight, 700);
      continue;
    }

    const sameLine = Math.abs(s.yTop - current.y) <= Math.max(current.fontSize, s.fontSize) * 0.45;
    const gap = s.x - current.right;
    const closeHorizontally = gap >= -s.fontSize * 0.5 && gap <= s.fontSize * 2.2;
    const similarSize = Math.abs(s.fontSize - current.fontSize) <= Math.max(2, current.fontSize * 0.25);
    const sameFontStyle =
      s.fontFamily === current.fontFamily &&
      s.originalFontName === current.originalFontName &&
      s.bold === current.bold &&
      s.italic === current.italic;

    if (sameLine && closeHorizontally && similarSize && sameFontStyle) {
      const needsSpace = gap > s.fontSize * 0.18 && !current.texts[current.texts.length - 1].endsWith(' ') && !s.str.startsWith(' ');
      if (needsSpace) current.texts.push(' ');
      current.texts.push(s.str);
      current.x = Math.min(current.x, s.x);
      current.y = Math.min(current.y, s.yTop);
      current.right = Math.max(current.right, s.x + s.width);
      current.bottom = Math.max(current.bottom, s.yTop + s.height);
      current.fontWeight = Math.max(current.fontWeight, s.fontWeight);
    } else {
      flush();
      current = {
        texts: [s.str],
        x: s.x,
        y: s.yTop,
        right: s.x + s.width,
        bottom: s.yTop + s.height,
        fontSize: s.fontSize,
        fontFamily: s.fontFamily,
        originalFontName: s.originalFontName,
        bold: s.bold,
        fontWeight: s.fontWeight,
        italic: s.italic,
      };
    }
  }
  flush();

  textBlocksCache.set(cacheKey, blocks);
  return blocks;
}

export function clearUnusedSources(activeSourceIds: Set<string>): void {
  for (const [id, entry] of sourceStore.entries()) {
    if (!activeSourceIds.has(id)) {
      void entry.proxy.destroy();
      sourceStore.delete(id);
      for (const key of textBlocksCache.keys()) {
        if (key.startsWith(`${id}:`)) textBlocksCache.delete(key);
      }
    }
  }
}
