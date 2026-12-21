import {
  PDFDocument,
  StandardFonts,
  rgb,
  degrees,
  type PDFFont,
  type PDFPage,
} from 'pdf-lib';
import type {
  DrawingElement,
  FontFamilyKey,
  ImageElement,
  PageModel,
  ShapeElement,
  TextElement,
} from '../types/editor';
import { editorRectToPdfRect, hexToRgbNormalized } from '../utils/units';
import { getSourcePdfBytes } from './pdfLoader';

type FontCache = Record<string, PDFFont>;

function getStandardFontEnum(
  family: FontFamilyKey,
  bold: boolean,
  italic: boolean
): StandardFonts {
  if (family === 'times') {
    if (bold && italic) return StandardFonts.TimesRomanBoldItalic;
    if (bold) return StandardFonts.TimesRomanBold;
    if (italic) return StandardFonts.TimesRomanItalic;
    return StandardFonts.TimesRoman;
  }
  if (family === 'courier') {
    if (bold && italic) return StandardFonts.CourierBoldOblique;
    if (bold) return StandardFonts.CourierBold;
    if (italic) return StandardFonts.CourierOblique;
    return StandardFonts.Courier;
  }
  if (bold && italic) return StandardFonts.HelveticaBoldOblique;
  if (bold) return StandardFonts.HelveticaBold;
  if (italic) return StandardFonts.HelveticaOblique;
  return StandardFonts.Helvetica;
}

async function resolveFont(
  doc: PDFDocument,
  cache: FontCache,
  family: FontFamilyKey,
  bold: boolean,
  italic: boolean
): Promise<PDFFont> {
  const key = `${family}_${bold ? 'b' : 'n'}_${italic ? 'i' : 'n'}`;
  if (!cache[key]) {
    cache[key] = await doc.embedFont(getStandardFontEnum(family, bold, italic));
  }
  return cache[key];
}

/**
 * Standard PDF Type1 fonts use WinAnsi encoding.
 * Stage 2 will add @pdf-lib/fontkit + embedded TTF fonts for full Unicode (Hebrew/Arabic/CJK).
 * For Stage 1, sanitize any unencodable glyphs so export never crashes.
 */
function sanitizeForFont(text: string, font: PDFFont): string {
  try {
    font.encodeText(text);
    return text;
  } catch {
    let safe = '';
    for (const ch of text) {
      try {
        font.encodeText(ch);
        safe += ch;
      } catch {
        safe += '?';
      }
    }
    return safe;
  }
}

export function wrapTextToLines(
  text: string,
  maxWidth: number,
  font: PDFFont,
  fontSize: number
): string[] {
  const paragraphs = text.replace(/\r\n/g, '\n').split('\n');
  const lines: string[] = [];
  const effectiveMaxWidth = Math.max(maxWidth, fontSize);

  for (const para of paragraphs) {
    if (!para) {
      lines.push('');
      continue;
    }
    const words = para.split(' ');
    let currentLine = '';

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      const safeCandidate = sanitizeForFont(candidate, font);
      const width = font.widthOfTextAtSize(safeCandidate, fontSize);

      if (width <= effectiveMaxWidth || !currentLine) {
        currentLine = candidate;
      } else {
        lines.push(currentLine);
        currentLine = word;
      }
    }
    if (currentLine) {
      lines.push(currentLine);
    }
  }

  return lines;
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] ?? '';
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function drawTextElement(
  pdfPage: PDFPage,
  doc: PDFDocument,
  fontCache: FontCache,
  el: TextElement,
  pageHeightPt: number
): Promise<void> {
  const rect = editorRectToPdfRect(el.x, el.y, el.width, el.height, pageHeightPt);

  // Background fill (used for highlights, boxes, and Acrobat-style whiteout text replacements)
  if (el.backgroundColor && el.backgroundColor !== 'transparent') {
    const bg = hexToRgbNormalized(el.backgroundColor);
    const pad = el.isPdfReplacement ? 1.5 : 0;
    pdfPage.drawRectangle({
      x: rect.x - pad,
      y: rect.y - pad,
      width: rect.width + pad * 2,
      height: rect.height + pad * 2,
      color: rgb(bg.r, bg.g, bg.b),
      opacity: el.opacity,
    });
  }

  if (!el.text.trim()) return;

  const font = await resolveFont(doc, fontCache, el.fontFamily, el.bold, el.italic);
  const paddingX = el.isPdfReplacement ? 1 : 4;
  const paddingTop = el.isPdfReplacement ? 1 : 4;
  const maxTextWidth = Math.max(10, el.width - paddingX * 2);
  const lines = wrapTextToLines(el.text, maxTextWidth, font, el.fontSize);

  const lineStep = el.fontSize * (el.lineHeight || 1.3);
  const color = hexToRgbNormalized(el.color);

  for (let i = 0; i < lines.length; i += 1) {
    const safeLine = sanitizeForFont(lines[i], font);
    if (!safeLine) continue;

    const lineWidth = font.widthOfTextAtSize(safeLine, el.fontSize);
    let drawX = el.x + paddingX;
    if (el.align === 'center') {
      drawX = el.x + (el.width - lineWidth) / 2;
    } else if (el.align === 'right') {
      drawX = el.x + el.width - paddingX - lineWidth;
    }

    // Baseline in top-left coords -> convert to PDF bottom-left coords
    const baselineFromTop = el.y + paddingTop + el.fontSize * 0.85 + i * lineStep;
    const drawY = pageHeightPt - baselineFromTop;

    if (drawY < -el.fontSize) break;

    pdfPage.drawText(safeLine, {
      x: drawX,
      y: drawY,
      size: el.fontSize,
      font,
      color: rgb(color.r, color.g, color.b),
      opacity: el.opacity,
    });

    if (el.underline) {
      pdfPage.drawLine({
        start: { x: drawX, y: drawY - el.fontSize * 0.12 },
        end: { x: drawX + lineWidth, y: drawY - el.fontSize * 0.12 },
        thickness: Math.max(0.6, el.fontSize * 0.06),
        color: rgb(color.r, color.g, color.b),
        opacity: el.opacity,
      });
    }
  }
}

async function drawImageElement(
  pdfPage: PDFPage,
  doc: PDFDocument,
  el: ImageElement,
  pageHeightPt: number
): Promise<void> {
  const bytes = dataUrlToBytes(el.dataUrl);
  const embedded =
    el.mimeType === 'image/jpeg' ? await doc.embedJpg(bytes) : await doc.embedPng(bytes);
  const rect = editorRectToPdfRect(el.x, el.y, el.width, el.height, pageHeightPt);
  pdfPage.drawImage(embedded, {
    x: rect.x,
    y: rect.y,
    width: rect.width,
    height: rect.height,
    opacity: el.opacity,
  });
}

function drawShapeElement(pdfPage: PDFPage, el: ShapeElement, pageHeightPt: number): void {
  const rect = editorRectToPdfRect(el.x, el.y, el.width, el.height, pageHeightPt);
  const hasFill = el.fillColor && el.fillColor !== 'transparent';
  const hasStroke = el.strokeColor && el.strokeColor !== 'transparent' && el.strokeWidth > 0;
  const fillRgb = hasFill ? hexToRgbNormalized(el.fillColor) : null;
  const strokeRgb = hasStroke ? hexToRgbNormalized(el.strokeColor) : null;

  if (el.shapeKind === 'line') {
    const color = strokeRgb ?? fillRgb ?? { r: 0.1, g: 0.1, b: 0.1 };
    pdfPage.drawLine({
      start: { x: rect.x, y: rect.y + rect.height / 2 },
      end: { x: rect.x + rect.width, y: rect.y + rect.height / 2 },
      thickness: Math.max(1, el.strokeWidth),
      color: rgb(color.r, color.g, color.b),
      opacity: el.opacity,
    });
    return;
  }

  if (el.shapeKind === 'ellipse') {
    pdfPage.drawEllipse({
      x: rect.x + rect.width / 2,
      y: rect.y + rect.height / 2,
      xScale: rect.width / 2,
      yScale: rect.height / 2,
      color: fillRgb ? rgb(fillRgb.r, fillRgb.g, fillRgb.b) : undefined,
      borderColor: strokeRgb ? rgb(strokeRgb.r, strokeRgb.g, strokeRgb.b) : undefined,
      borderWidth: hasStroke ? el.strokeWidth : 0,
      opacity: el.opacity,
      borderOpacity: el.opacity,
    });
    return;
  }

  // rect, highlight, whiteout
  pdfPage.drawRectangle({
    x: rect.x,
    y: rect.y,
    width: rect.width,
    height: rect.height,
    color: fillRgb ? rgb(fillRgb.r, fillRgb.g, fillRgb.b) : undefined,
    borderColor: strokeRgb ? rgb(strokeRgb.r, strokeRgb.g, strokeRgb.b) : undefined,
    borderWidth: hasStroke ? el.strokeWidth : 0,
    opacity: el.opacity,
    borderOpacity: el.opacity,
  });
}

function drawDrawingElement(pdfPage: PDFPage, el: DrawingElement, pageHeightPt: number): void {
  if (el.points.length < 2) return;
  const color = hexToRgbNormalized(el.strokeColor);
  for (let i = 1; i < el.points.length; i += 1) {
    const p0 = el.points[i - 1];
    const p1 = el.points[i];
    pdfPage.drawLine({
      start: {
        x: el.x + p0.x,
        y: pageHeightPt - (el.y + p0.y),
      },
      end: {
        x: el.x + p1.x,
        y: pageHeightPt - (el.y + p1.y),
      },
      thickness: Math.max(0.8, el.strokeWidth),
      color: rgb(color.r, color.g, color.b),
      opacity: el.opacity,
    });
  }
}

export interface ExportOptions {
  /** Optional override to resolve raw PDF bytes in tests or custom stores */
  resolveSourceBytes?: (sourcePdfId: string) => Uint8Array | undefined;
}

/**
 * Export the current multi-page editor document to a standard .pdf Uint8Array.
 * Preserves vector quality of imported PDF pages, applies custom page length/width resizing,
 * rotations, background colors, and renders all editor overlays in exact PDF coordinates.
 */
export async function exportDocumentToPdf(
  title: string,
  pages: PageModel[],
  options: ExportOptions = {}
): Promise<Uint8Array> {
  const outDoc = await PDFDocument.create();
  outDoc.setTitle(title || 'Untitled Document');
  outDoc.setCreator('PDF Studio');
  outDoc.setProducer('PDF Studio (pdf-lib)');

  const resolveBytes = options.resolveSourceBytes ?? getSourcePdfBytes;
  const loadedSources = new Map<string, PDFDocument>();
  const fontCache: FontCache = {};

  for (const pageModel of pages) {
    let pdfPage: PDFPage;

    if (pageModel.source) {
      const { sourcePdfId, pageIndex, originalWidthPt, originalHeightPt } = pageModel.source;
      let srcDoc = loadedSources.get(sourcePdfId);
      if (!srcDoc) {
        const rawBytes = resolveBytes(sourcePdfId);
        if (rawBytes) {
          srcDoc = await PDFDocument.load(rawBytes, { ignoreEncryption: true });
          loadedSources.set(sourcePdfId, srcDoc);
        }
      }

      const isSameSize =
        Math.abs(pageModel.widthPt - originalWidthPt) < 0.5 &&
        Math.abs(pageModel.heightPt - originalHeightPt) < 0.5;
      const isDefaultBg =
        !pageModel.backgroundColor ||
        pageModel.backgroundColor.toLowerCase() === '#ffffff';

      if (srcDoc && isSameSize && pageModel.rotation === 0 && isDefaultBg) {
        const [copied] = await outDoc.copyPages(srcDoc, [pageIndex]);
        pdfPage = outDoc.addPage(copied);
      } else if (srcDoc) {
        // Custom page length / width / rotation: create target canvas and embed original page losslessly!
        pdfPage = outDoc.addPage([pageModel.widthPt, pageModel.heightPt]);
        if (!isDefaultBg) {
          const bg = hexToRgbNormalized(pageModel.backgroundColor);
          pdfPage.drawRectangle({
            x: 0,
            y: 0,
            width: pageModel.widthPt,
            height: pageModel.heightPt,
            color: rgb(bg.r, bg.g, bg.b),
          });
        }

        const srcPage = srcDoc.getPage(pageIndex);
        const embedded = await outDoc.embedPage(srcPage);
        // Anchor imported PDF page to the top-left so extending page height adds space below!
        if (pageModel.rotation === 0) {
          pdfPage.drawPage(embedded, {
            x: 0,
            y: pageModel.heightPt - embedded.height,
            width: embedded.width,
            height: embedded.height,
          });
        } else if (pageModel.rotation === 90) {
          pdfPage.drawPage(embedded, {
            x: 0,
            y: pageModel.heightPt,
            width: embedded.width,
            height: embedded.height,
            rotate: degrees(-90),
          });
        } else if (pageModel.rotation === 180) {
          pdfPage.drawPage(embedded, {
            x: embedded.width,
            y: pageModel.heightPt,
            width: embedded.width,
            height: embedded.height,
            rotate: degrees(180),
          });
        } else {
          // 270
          pdfPage.drawPage(embedded, {
            x: embedded.height,
            y: pageModel.heightPt - embedded.width,
            width: embedded.width,
            height: embedded.height,
            rotate: degrees(90),
          });
        }
      } else {
        pdfPage = outDoc.addPage([pageModel.widthPt, pageModel.heightPt]);
      }
    } else {
      pdfPage = outDoc.addPage([pageModel.widthPt, pageModel.heightPt]);
      if (
        pageModel.backgroundColor &&
        pageModel.backgroundColor.toLowerCase() !== '#ffffff'
      ) {
        const bg = hexToRgbNormalized(pageModel.backgroundColor);
        pdfPage.drawRectangle({
          x: 0,
          y: 0,
          width: pageModel.widthPt,
          height: pageModel.heightPt,
          color: rgb(bg.r, bg.g, bg.b),
        });
      }
    }

    // Draw all editor elements on top in z-order
    for (const el of pageModel.elements) {
      if (el.type === 'text') {
        await drawTextElement(pdfPage, outDoc, fontCache, el, pageModel.heightPt);
      } else if (el.type === 'image') {
        await drawImageElement(pdfPage, outDoc, el, pageModel.heightPt);
      } else if (el.type === 'shape') {
        drawShapeElement(pdfPage, el, pageModel.heightPt);
      } else if (el.type === 'drawing') {
        drawDrawingElement(pdfPage, el, pageModel.heightPt);
      }
    }
  }

  return outDoc.save();
}
