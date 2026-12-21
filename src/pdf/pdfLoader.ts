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

function inferFontFamily(fontName: string): {
  fontFamily: FontFamilyKey;
  bold: boolean;
  italic: boolean;
} {
  const lower = fontName.toLowerCase();
  const bold = lower.includes('bold') || lower.includes('black') || lower.includes('heavy');
  const italic = lower.includes('italic') || lower.includes('oblique');
  if (lower.includes('courier') || lower.includes('mono') || lower.includes('consolas')) {
    return { fontFamily: 'courier', bold, italic };
  }
  if (lower.includes('times') || lower.includes('serif') || lower.includes('georgia') || lower.includes('garamond')) {
    return { fontFamily: 'times', bold, italic };
  }
  return { fontFamily: 'helvetica', bold, italic };
}

interface RawSpan {
  str: string;
  x: number;
  yTop: number;
  width: number;
  height: number;
  fontSize: number;
  fontName: string;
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
  const textContent = await page.getTextContent();
  const styles = textContent.styles as Record<string, { fontFamily?: string }> | undefined;

  const spans: RawSpan[] = [];
  for (const item of textContent.items) {
    if (!('str' in item)) continue;
    const str = item.str;
    if (!str || !str.trim()) continue;

    // Transform PDF text matrix into viewport (top-left origin) coordinates
    const tx = pdfjsLib.Util.transform(viewport.transform, item.transform);
    const fontSize = Math.max(6, Math.hypot(tx[2], tx[3]) || Math.hypot(tx[0], tx[1]) || 12);
    const x = tx[4];
    // tx[5] is baseline in top-left coords; approximate top of glyph box
    const yTop = tx[5] - fontSize * 0.85;
    const width = Math.max(item.width || str.length * fontSize * 0.5, 4);
    const height = Math.max(item.height || fontSize * 1.2, fontSize * 1.15);

    const styleFamily = styles?.[item.fontName]?.fontFamily ?? '';
    spans.push({
      str,
      x,
      yTop,
      width,
      height,
      fontSize,
      fontName: `${item.fontName} ${styleFamily}`,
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
    fontName: string;
  } | null = null;

  const flush = () => {
    if (!current) return;
    const mergedText = current.texts.join('').replace(/\s+/g, ' ').trim();
    if (!mergedText) {
      current = null;
      return;
    }
    const fontMeta = inferFontFamily(current.fontName);
    blocks.push({
      id: `blk_${sourcePdfId}_${pageIndex}_${blocks.length}`,
      text: mergedText,
      x: Math.max(0, current.x - 1),
      y: Math.max(0, current.y - 1),
      width: Math.max(24, current.right - current.x + 4),
      height: Math.max(current.fontSize * 1.25, current.bottom - current.y + 2),
      fontSize: Math.round(current.fontSize * 10) / 10,
      fontFamily: fontMeta.fontFamily,
      bold: fontMeta.bold,
      italic: fontMeta.italic,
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
        fontName: s.fontName,
      };
      continue;
    }

    const sameLine = Math.abs(s.yTop - current.y) <= Math.max(current.fontSize, s.fontSize) * 0.45;
    const gap = s.x - current.right;
    const closeHorizontally = gap >= -s.fontSize * 0.5 && gap <= s.fontSize * 2.2;
    const similarSize = Math.abs(s.fontSize - current.fontSize) <= Math.max(2, current.fontSize * 0.25);

    if (sameLine && closeHorizontally && similarSize) {
      const needsSpace = gap > s.fontSize * 0.18 && !current.texts[current.texts.length - 1].endsWith(' ') && !s.str.startsWith(' ');
      if (needsSpace) current.texts.push(' ');
      current.texts.push(s.str);
      current.x = Math.min(current.x, s.x);
      current.y = Math.min(current.y, s.yTop);
      current.right = Math.max(current.right, s.x + s.width);
      current.bottom = Math.max(current.bottom, s.yTop + s.height);
    } else {
      flush();
      current = {
        texts: [s.str],
        x: s.x,
        y: s.yTop,
        right: s.x + s.width,
        bottom: s.yTop + s.height,
        fontSize: s.fontSize,
        fontName: s.fontName,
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
