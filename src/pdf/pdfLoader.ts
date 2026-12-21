import * as pdfjsLib from 'pdfjs-dist';
import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from 'pdfjs-dist/types/src/display/api';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type { DetectedTextBlock, FontFamilyKey, PageModel } from '../types/editor';
import { createId } from '../utils/units';
import { ensureWebFontLoaded } from '../utils/webFonts';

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
 * Re-hydrate a saved source PDF binary (e.g. from IndexedDB Auto-Save) back into the worker store.
 */
export async function hydrateSourcePdfBytes(
  sourcePdfId: string,
  bytes: Uint8Array,
  name = 'restored.pdf'
): Promise<void> {
  if (sourceStore.has(sourcePdfId)) return;
  const workerCopy = bytes.slice();
  const proxy = await pdfjsLib.getDocument({
    data: workerCopy,
    useSystemFonts: true,
    isEvalSupported: false,
  }).promise;
  sourceStore.set(sourcePdfId, {
    id: sourcePdfId,
    name,
    bytes,
    proxy,
  });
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
  [/frank\s*ruhl|frankruehl/i, 'Frank Ruhl Libre', 'times'],
  [/narkisim/i, 'Narkisim', 'times'],
  [/miriam/i, 'Miriam', 'helvetica'],
  [/aharoni/i, 'Aharoni', 'helvetica'],
  [/gisha/i, 'Gisha', 'helvetica'],
  [/levenim/i, 'Levenim MT', 'helvetica'],
  [/alef/i, 'Alef', 'helvetica'],
  [/courier\s*new|couriernew/i, 'Courier New', 'courier'],
  [/^courier/i, 'Courier New', 'courier'],
  [/consolas/i, 'Consolas', 'courier'],
  [/menlo/i, 'Menlo', 'courier'],
  [/monaco/i, 'Monaco', 'courier'],
  [/jetbrains\s*mono/i, 'JetBrains Mono', 'courier'],
  [/calibri/i, 'Calibri', 'helvetica'],
  [/aptos/i, 'Aptos', 'helvetica'],
  [/arial/i, 'Arial', 'helvetica'],
  [/helvetica\s*neue/i, 'Helvetica Neue', 'helvetica'],
  [/helvetica/i, 'Helvetica', 'helvetica'],
  [/segoe\s*ui|segoeui/i, 'Segoe UI', 'helvetica'],
  [/verdana/i, 'Verdana', 'helvetica'],
  [/tahoma/i, 'Tahoma', 'helvetica'],
  [/trebuchet/i, 'Trebuchet MS', 'helvetica'],
  [/century\s*gothic/i, 'Century Gothic', 'helvetica'],
  [/roboto/i, 'Roboto', 'helvetica'],
  [/open\s*sans|opensans/i, 'Open Sans', 'helvetica'],
  [/lato/i, 'Lato', 'helvetica'],
  [/inter/i, 'Inter', 'helvetica'],
  [/montserrat/i, 'Montserrat', 'helvetica'],
  [/poppins/i, 'Poppins', 'helvetica'],
  [/noto\s*sans\s*hebrew/i, 'Noto Sans Hebrew', 'helvetica'],
  [/noto\s*serif\s*hebrew/i, 'Noto Serif Hebrew', 'times'],
  [/noto\s*sans/i, 'Noto Sans', 'helvetica'],
  [/heebo/i, 'Heebo', 'helvetica'],
  [/assistant/i, 'Assistant', 'helvetica'],
  [/rubik/i, 'Rubik', 'helvetica'],
  [/varela\s*round/i, 'Varela Round', 'helvetica'],
  [/secular\s*one/i, 'Secular One', 'helvetica'],
];

const RTL_CHAR_RE = /[\u0590-\u05FF\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/;

/**
 * Normalize Private Use Area bullet characters from Word/Symbol/Wingdings PDFs
 * into real Unicode bullets so they never disappear or render as tofu boxes.
 */
export function normalizePdfText(str: string, rawFontName = ''): string {
  let out = str
    .replace(/\uF0B7|\uF09F|\uF06C/g, '•')
    .replace(/\uF0A7|\uF06E/g, '▪')
    .replace(/\uF06F|\uF0A1/g, '○')
    .replace(/\uF0D8|\uF076/g, '➢')
    .replace(/\uF0FC/g, '✓')
    .replace(/\uF02D/g, '–');

  if (/symbol|wingdings|webdings/i.test(rawFontName)) {
    const trimmed = out.trim();
    if (trimmed === '·' || trimmed === 'l' || trimmed === '•' || trimmed === '\u00B7') {
      out = out.replace(trimmed, '•');
    } else if (trimmed === 'o') {
      out = out.replace(trimmed, '○');
    } else if (trimmed === 'n' || trimmed === 'q') {
      out = out.replace(trimmed, '▪');
    }
  }
  return out;
}

/** Detect standalone list markers (e.g. "•", "1.", "2)", "א.", "-") so we never accidentally swallow or corrupt them */
export function isListMarkerText(text: string): boolean {
  const t = text.trim();
  if (!t || t.length > 6) return false;
  return /^([•▪○●◆◇■□➢✓\-–—]|\d{1,3}[.)]|[a-zA-Z][.)]|[\u05D0-\u05EA][.)'])$/.test(t);
}

export function detectTextDirection(text: string, pdfDir?: string): 'ltr' | 'rtl' {
  if (RTL_CHAR_RE.test(text)) return 'rtl';
  if (pdfDir === 'rtl') return 'rtl';
  return 'ltr';
}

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
  originalCssFont?: string;
  bold: boolean;
  fontWeight: number;
  italic: boolean;
} {
  // Strip 6-letter PDF subset prefix like "BCDEEE+"
  const rawName = fontObj?.name || fontObj?.loadedName || rawDescriptor || '';
  const stripped = rawName.replace(/^[A-Z]{6}\+/, '').trim();
  const sysStyle = fontObj?.systemFontInfo?.style ?? '';
  const originalCssFont = fontObj?.systemFontInfo?.css || undefined;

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
        originalCssFont,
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

  return { fontFamily, originalFontName, originalCssFont, bold, fontWeight, italic };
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
  originalCssFont?: string;
  bold: boolean;
  fontWeight: number;
  italic: boolean;
  direction: 'ltr' | 'rtl';
  isMarker: boolean;
}

/**
 * Extract editable text lines/blocks from an imported PDF page for Acrobat-style in-place editing.
 * Results are cached per (sourcePdfId, pageIndex, rotation).
 */
export async function extractPageTextBlocks(
  sourcePdfId: string,
  pageIndex: number,
  rotation: 0 | 90 | 180 | 270 = 0
): Promise<DetectedTextBlock[]> {
  const cacheKey = `${sourcePdfId}:${pageIndex}:${rotation}`;
  const cached = textBlocksCache.get(cacheKey);
  if (cached) return cached;

  const entry = sourceStore.get(sourcePdfId);
  if (!entry) return [];

  const page = await entry.proxy.getPage(pageIndex + 1);
  const viewport = page.getViewport({
    scale: 1,
    rotation: (page.rotate + rotation) % 360,
  });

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
    const rawStr = item.str;
    if (!rawStr || !rawStr.trim()) continue;

    // Transform PDF text matrix into viewport (top-left origin) coordinates
    const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
    const fontSize = Math.max(6, Math.hypot(tx[2], tx[3]) || Math.hypot(tx[0], tx[1]) || 12);
    const x = tx[4];
    const styleObj = styles?.[item.fontName];
    const ascentRatio =
      styleObj?.ascent && styleObj.ascent > 0.4 && styleObj.ascent < 1.3
        ? styleObj.ascent
        : 0.85;
    // tx[5] is baseline in top-left coords; slight allowance for CSS line-height half-leading
    const yTop = tx[5] - fontSize * (ascentRatio + 0.05);
    const width = Math.max(item.width || rawStr.length * fontSize * 0.5, 4);
    const height = Math.max(item.height || fontSize * 1.2, fontSize * 1.15);

    const styleFamily = styleObj?.fontFamily ?? '';
    const commonFontObj = resolvedFonts.get(item.fontName);
    const str = normalizePdfText(rawStr, commonFontObj?.name || item.fontName);
    if (!str.trim()) continue;

    const parsedFont = parsePdfFontDescriptor(
      item.fontName,
      styleFamily,
      commonFontObj,
      fauxBoldFonts.has(item.fontName)
    );

    const direction = detectTextDirection(str, 'dir' in item ? item.dir : undefined);

    spans.push({
      str,
      x,
      yTop,
      width,
      height,
      fontSize,
      fontFamily: parsedFont.fontFamily,
      originalFontName: parsedFont.originalFontName,
      originalCssFont: parsedFont.originalCssFont,
      bold: parsedFont.bold,
      fontWeight: parsedFont.fontWeight,
      italic: parsedFont.italic,
      direction,
      isMarker: isListMarkerText(str),
    });
  }

  // Group spans into horizontal visual lines first so RTL lines merge right-to-left
  // and LTR lines merge left-to-right!
  spans.sort((a, b) => a.yTop - b.yTop);
  const visualLines: RawSpan[][] = [];
  for (const s of spans) {
    const existingLine = visualLines.find(
      (line) =>
        Math.abs(s.yTop - line[0].yTop) <= Math.max(line[0].fontSize, s.fontSize) * 0.48
    );
    if (existingLine) {
      existingLine.push(s);
    } else {
      visualLines.push([s]);
    }
  }

  const blocks: DetectedTextBlock[] = [];

  for (const lineSpans of visualLines) {
    // Determine dominant reading direction for this line
    const rtlCount = lineSpans.filter((s) => s.direction === 'rtl').length;
    const isRtlLine = rtlCount > 0;

    // Sort in natural reading order: right-to-left for Hebrew/Arabic, left-to-right otherwise
    lineSpans.sort((a, b) => (isRtlLine ? b.x - a.x : a.x - b.x));

    let current: {
      texts: string[];
      x: number;
      y: number;
      right: number;
      bottom: number;
      fontSize: number;
      fontFamily: FontFamilyKey;
      originalFontName?: string;
      originalCssFont?: string;
      bold: boolean;
      fontWeight: number;
      italic: boolean;
      direction: 'ltr' | 'rtl';
      isMarker: boolean;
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
        x: Math.max(0, current.x),
        y: Math.max(0, current.y),
        width: Math.max(12, current.right - current.x + 1),
        height: Math.max(current.fontSize * 1.2, current.bottom - current.y + 1),
        fontSize: Math.round(current.fontSize * 10) / 10,
        fontFamily: current.fontFamily,
        originalFontName: current.originalFontName,
        originalCssFont: current.originalCssFont,
        bold: current.bold,
        fontWeight: current.fontWeight,
        italic: current.italic,
        direction: current.direction,
      });
      current = null;
    };

    for (const s of lineSpans) {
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
          originalCssFont: s.originalCssFont,
          bold: s.bold,
          fontWeight: s.fontWeight,
          italic: s.italic,
          direction: isRtlLine ? 'rtl' : s.direction,
          isMarker: s.isMarker,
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

      // Compute horizontal gap in reading direction
      const gap = isRtlLine ? current.x - (s.x + s.width) : s.x - current.right;
      const closeHorizontally = gap >= -s.fontSize * 0.5 && gap <= s.fontSize * 2.0;
      const similarSize = Math.abs(s.fontSize - current.fontSize) <= Math.max(2, current.fontSize * 0.25);
      const sameFontStyle =
        s.fontFamily === current.fontFamily &&
        s.originalFontName === current.originalFontName &&
        s.bold === current.bold &&
        s.italic === current.italic;

      // Keep standalone list markers ("•", "1.", "2.", "א.") separate when separated by a tab/indent gap
      // so editing list text NEVER deletes or shifts the original PDF bullet or number!
      const separateListMarker =
        (current.isMarker || s.isMarker) && gap > s.fontSize * 0.45;

      if (closeHorizontally && similarSize && sameFontStyle && !separateListMarker) {
        const needsSpace =
          gap > s.fontSize * 0.16 &&
          !current.texts[current.texts.length - 1].endsWith(' ') &&
          !s.str.startsWith(' ');
        if (needsSpace) current.texts.push(' ');
        current.texts.push(s.str);
        current.x = Math.min(current.x, s.x);
        current.y = Math.min(current.y, s.yTop);
        current.right = Math.max(current.right, s.x + s.width);
        current.bottom = Math.max(current.bottom, s.yTop + s.height);
        current.fontWeight = Math.max(current.fontWeight, s.fontWeight);
        current.isMarker = false;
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
          originalCssFont: s.originalCssFont,
          bold: s.bold,
          fontWeight: s.fontWeight,
          italic: s.italic,
          direction: isRtlLine ? 'rtl' : s.direction,
          isMarker: s.isMarker,
        };
      }
    }
    flush();
  }

  // Preload any known web/Google fonts (e.g. Heebo, Assistant, Rubik, Open Sans) before user clicks text
  for (const b of blocks) {
    if (b.originalFontName) ensureWebFontLoaded(b.originalFontName);
  }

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
