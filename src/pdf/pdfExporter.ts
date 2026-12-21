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
  PageNumberSettings,
  ShapeElement,
  TableElement,
  TextElement,
  WatermarkSettings,
} from '../types/editor';
import { cssFontFamily, editorRectToPdfRect, hexToRgbNormalized } from '../utils/units';
import { getPdfBaseFont, isStandardPdfFontKey } from '../utils/fonts';
import { parseRichHtmlToRuns, type StyledRun } from '../utils/richText';
import { getSourcePdfBytes } from './pdfLoader';

type FontCache = Record<string, PDFFont>;

function getStandardFontEnum(
  family: FontFamilyKey,
  bold: boolean,
  italic: boolean
): StandardFonts {
  const base = getPdfBaseFont(family);
  if (base === 'times') {
    if (bold && italic) return StandardFonts.TimesRomanBoldItalic;
    if (bold) return StandardFonts.TimesRomanBold;
    if (italic) return StandardFonts.TimesRomanItalic;
    return StandardFonts.TimesRoman;
  }
  if (base === 'courier') {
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
  const base = getPdfBaseFont(family);
  const key = `${base}_${bold ? 'b' : 'n'}_${italic ? 'i' : 'n'}`;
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

function canFontEncodeText(text: string, font: PDFFont): boolean {
  try {
    font.encodeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * Render rich inline formatted text (mixed bold/italic/underline/colors/sizes) OR non-WinAnsi text
 * (Hebrew, Arabic, Unicode bullets "•", preserved custom PDF fonts) onto a crisp 3x HiDPI PNG
 * so exported PDFs preserve exact inline formatting, RTL, weight, and glyphs.
 */
function rasterizeUnicodeTextToPngBytes(el: TextElement): Uint8Array | null {
  if (typeof document === 'undefined') return null;
  const scale = 3;
  const pxPerPt = 96 / 72;
  const widthPx = Math.max(8, Math.ceil(el.width * pxPerPt * scale));
  const heightPx = Math.max(8, Math.ceil(el.height * pxPerPt * scale));

  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, widthPx, heightPx);
  ctx.scale(scale, scale);

  const boxWidthPx = el.width * pxPerPt;
  const padX = el.isPdfReplacement ? 0 : 4 * pxPerPt;
  const padTop = el.isPdfReplacement ? 0 : 4 * pxPerPt;
  const maxLineWidth = Math.max(10, boxWidthPx - padX * 2);
  const isRtl =
    el.direction === 'rtl' ||
    (!el.direction && /[\u0590-\u05FF\u0600-\u06FF]/.test(el.text));

  const runs = parseRichHtmlToRuns(el);

  const applyRunFont = (run: StyledRun) => {
    const sizePx = run.fontSizePt * pxPerPt;
    const style = run.italic ? 'italic' : 'normal';
    ctx.font = `${style} ${run.fontWeight} ${sizePx}px ${run.fontFamilyCss}`;
    return sizePx;
  };

  // Tokenize runs into words/spaces while preserving style per token, then wrap into lines
  interface Segment {
    run: StyledRun;
    text: string;
    width: number;
    sizePx: number;
  }

  const lines: Segment[][] = [[]];
  let curLineWidth = 0;

  for (const run of runs) {
    if (run.isNewline) {
      lines.push([]);
      curLineWidth = 0;
      continue;
    }
    const sizePx = applyRunFont(run);
    const parts = run.text.split(/(\s+)/);
    for (const part of parts) {
      if (!part) continue;
      if (part.includes('\n')) {
        lines.push([]);
        curLineWidth = 0;
        continue;
      }
      const w = ctx.measureText(part).width;
      const curLine = lines[lines.length - 1];
      if (curLine.length > 0 && curLineWidth + w > maxLineWidth && part.trim()) {
        lines.push([{ run, text: part, width: w, sizePx }]);
        curLineWidth = w;
      } else {
        curLine.push({ run, text: part, width: w, sizePx });
        curLineWidth += w;
      }
    }
  }

  ctx.textBaseline = 'top';
  ctx.direction = isRtl ? 'rtl' : 'ltr';

  let cursorY = padTop;
  for (const rawLine of lines) {
    // Trim trailing whitespace segments so right/center alignment is pixel-accurate
    const line = [...rawLine];
    while (line.length > 0 && !line[line.length - 1].text.trim()) {
      line.pop();
    }
    const maxSizePx = line.reduce((m, seg) => Math.max(m, seg.sizePx), el.fontSize * pxPerPt);
    const totalLineWidth = line.reduce((s, seg) => s + seg.width, 0);

    if (!isRtl) {
      let drawX = padX;
      if (el.align === 'center') drawX = (boxWidthPx - totalLineWidth) / 2;
      else if (el.align === 'right') drawX = boxWidthPx - padX - totalLineWidth;

      ctx.textAlign = 'left';
      for (const seg of line) {
        applyRunFont(seg.run);
        ctx.fillStyle = seg.run.color;
        const yOffset = maxSizePx - seg.sizePx;
        ctx.fillText(seg.text, drawX, cursorY + yOffset);
        if (seg.run.underline && seg.text.trim()) {
          ctx.fillRect(
            drawX,
            cursorY + yOffset + seg.sizePx * 0.96,
            seg.width,
            Math.max(1, seg.sizePx * 0.06)
          );
        }
        drawX += seg.width;
      }
    } else {
      // RTL: lay out visual runs starting from the right edge moving leftward
      let drawRightX = boxWidthPx - padX;
      if (el.align === 'center') drawRightX = (boxWidthPx + totalLineWidth) / 2;
      else if (el.align === 'left') drawRightX = padX + totalLineWidth;

      ctx.textAlign = 'right';
      for (const seg of line) {
        applyRunFont(seg.run);
        ctx.fillStyle = seg.run.color;
        const yOffset = maxSizePx - seg.sizePx;
        ctx.fillText(seg.text, drawRightX, cursorY + yOffset);
        if (seg.run.underline && seg.text.trim()) {
          ctx.fillRect(
            drawRightX - seg.width,
            cursorY + yOffset + seg.sizePx * 0.96,
            seg.width,
            Math.max(1, seg.sizePx * 0.06)
          );
        }
        drawRightX -= seg.width;
      }
    }

    cursorY += maxSizePx * (el.lineHeight || 1.2);
  }

  const dataUrl = canvas.toDataURL('image/png');
  return dataUrlToBytes(dataUrl);
}

async function drawTextElement(
  pdfPage: PDFPage,
  doc: PDFDocument,
  fontCache: FontCache,
  el: TextElement,
  pageHeightPt: number
): Promise<void> {
  const rect = editorRectToPdfRect(el.x, el.y, el.width, el.height, pageHeightPt);

  // Background fill (for PDF replacements, paint strictly over tight originalMask so adjacent bullets/numbers stay untouched!)
  if (el.backgroundColor && el.backgroundColor !== 'transparent') {
    const bg = hexToRgbNormalized(el.backgroundColor);
    const maskSource = el.isPdfReplacement && el.originalMask ? el.originalMask : el;
    const maskRect = editorRectToPdfRect(
      maskSource.x,
      maskSource.y,
      maskSource.width,
      maskSource.height,
      pageHeightPt
    );
    const pad = el.isPdfReplacement ? 0.5 : 0;
    pdfPage.drawRectangle({
      x: maskRect.x - pad,
      y: maskRect.y - pad,
      width: maskRect.width + pad * 2,
      height: maskRect.height + pad * 2,
      color: rgb(bg.r, bg.g, bg.b),
      opacity: el.opacity,
    });
  }

  if (!el.text.trim()) return;

  const font = await resolveFont(doc, fontCache, el.fontFamily, el.bold, el.italic);

  // If text has inline rich formatting, Hebrew/Arabic/Unicode bullets, non-standard web font, rotation, or preserved custom PDF font,
  // embed crisp 3x HiDPI rasterized text so mixed bold/italic/colors, fonts, RTL, and bullets export verbatim!
  const hasInlineRichTags = Boolean(el.richHtml && /<(b|strong|i|em|u|span)\b/i.test(el.richHtml));
  const needsUnicodeOrCustomFontRender =
    hasInlineRichTags ||
    !isStandardPdfFontKey(el.fontFamily) ||
    Boolean(el.rotation) ||
    !canFontEncodeText(el.text, font) ||
    el.direction === 'rtl' ||
    Boolean(el.originalFontName && el.isPdfReplacement);

  if (needsUnicodeOrCustomFontRender) {
    const pngBytes = rasterizeUnicodeTextToPngBytes(el);
    if (pngBytes) {
      const embedded = await doc.embedPng(pngBytes);
      if (el.rotation) {
        const rad = (-el.rotation * Math.PI) / 180;
        const cx = rect.x + rect.width / 2;
        const cy = rect.y + rect.height / 2;
        const dx = -rect.width / 2;
        const dy = -rect.height / 2;
        pdfPage.drawImage(embedded, {
          x: cx + dx * Math.cos(rad) - dy * Math.sin(rad),
          y: cy + dx * Math.sin(rad) + dy * Math.cos(rad),
          width: rect.width,
          height: rect.height,
          rotate: degrees(-el.rotation),
          opacity: el.opacity,
        });
      } else {
        pdfPage.drawImage(embedded, {
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          opacity: el.opacity,
        });
      }
      return;
    }
  }

  const paddingX = el.isPdfReplacement ? 0 : 4;
  const paddingTop = el.isPdfReplacement ? 0 : 4;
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
  if (el.rotation) {
    const rad = (-el.rotation * Math.PI) / 180;
    const cx = rect.x + rect.width / 2;
    const cy = rect.y + rect.height / 2;
    const dx = -rect.width / 2;
    const dy = -rect.height / 2;
    pdfPage.drawImage(embedded, {
      x: cx + dx * Math.cos(rad) - dy * Math.sin(rad),
      y: cy + dx * Math.sin(rad) + dy * Math.cos(rad),
      width: rect.width,
      height: rect.height,
      rotate: degrees(-el.rotation),
      opacity: el.opacity,
    });
  } else {
    pdfPage.drawImage(embedded, {
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      opacity: el.opacity,
    });
  }
}

async function drawTableElement(
  pdfPage: PDFPage,
  doc: PDFDocument,
  fontCache: FontCache,
  el: TableElement,
  pageHeightPt: number
): Promise<void> {
  const rowH = el.height / Math.max(1, el.rows);
  const colW = el.width / Math.max(1, el.cols);
  const borderRgb = hexToRgbNormalized(el.borderColor || '#cbd5e1');
  const headerRgb = hexToRgbNormalized(el.headerBgColor || '#eff6ff');
  const textRgb = hexToRgbNormalized(el.textColor || '#0f172a');

  const regularFont = await resolveFont(doc, fontCache, el.fontFamily, false, false);
  const boldFont = await resolveFont(doc, fontCache, el.fontFamily, true, false);

  for (let r = 0; r < el.rows; r += 1) {
    for (let c = 0; c < el.cols; c += 1) {
      const cellX = el.x + c * colW;
      const cellY = el.y + r * rowH;
      const cellRect = editorRectToPdfRect(cellX, cellY, colW, rowH, pageHeightPt);
      const isHeader = r === 0 && el.headerRow;

      pdfPage.drawRectangle({
        x: cellRect.x,
        y: cellRect.y,
        width: cellRect.width,
        height: cellRect.height,
        color: isHeader ? rgb(headerRgb.r, headerRgb.g, headerRgb.b) : rgb(1, 1, 1),
        borderColor: rgb(borderRgb.r, borderRgb.g, borderRgb.b),
        borderWidth: 0.75,
        opacity: el.opacity,
        borderOpacity: el.opacity,
      });

      const cellText = (el.cells[r]?.[c] ?? '').trim();
      if (!cellText) continue;

      const font = isHeader ? boldFont : regularFont;
      const isRtlCell = /[\u0590-\u05FF\u0600-\u06FF]/.test(cellText);
      if (
        typeof document !== 'undefined' &&
        (!canFontEncodeText(cellText, font) || isRtlCell || !isStandardPdfFontKey(el.fontFamily))
      ) {
        const fakeTextEl: TextElement = {
          id: `${el.id}_${r}_${c}`,
          type: 'text',
          x: cellX + 3,
          y: cellY + 3,
          width: Math.max(12, colW - 6),
          height: Math.max(12, rowH - 6),
          opacity: el.opacity,
          text: cellText,
          fontFamily: el.fontFamily,
          fontSize: el.fontSize,
          bold: isHeader,
          italic: false,
          underline: false,
          color: el.textColor,
          backgroundColor: 'transparent',
          align: isRtlCell ? 'right' : 'left',
          direction: isRtlCell ? 'rtl' : 'ltr',
          lineHeight: 1.2,
        };
        const pngBytes = rasterizeUnicodeTextToPngBytes(fakeTextEl);
        if (pngBytes) {
          const embedded = await doc.embedPng(pngBytes);
          const textRect = editorRectToPdfRect(
            fakeTextEl.x,
            fakeTextEl.y,
            fakeTextEl.width,
            fakeTextEl.height,
            pageHeightPt
          );
          pdfPage.drawImage(embedded, {
            x: textRect.x,
            y: textRect.y,
            width: textRect.width,
            height: textRect.height,
            opacity: el.opacity,
          });
          continue;
        }
      }

      const safe = sanitizeForFont(cellText, font);
      pdfPage.drawText(safe, {
        x: cellRect.x + 4,
        y: cellRect.y + cellRect.height / 2 - el.fontSize * 0.35,
        size: el.fontSize,
        font,
        color: rgb(textRgb.r, textRgb.g, textRgb.b),
        opacity: el.opacity,
      });
    }
  }
}

async function drawWatermark(
  pdfPage: PDFPage,
  doc: PDFDocument,
  fontCache: FontCache,
  watermark: WatermarkSettings,
  pageWidthPt: number,
  pageHeightPt: number
): Promise<void> {
  if (!watermark.enabled || !watermark.text.trim()) return;
  const font = await resolveFont(doc, fontCache, 'helvetica', true, false);
  const text = watermark.text.trim();
  const color = hexToRgbNormalized(watermark.color);

  if (typeof document !== 'undefined' && !canFontEncodeText(text, font)) {
    const scale = 2;
    const w = Math.max(100, Math.ceil(pageWidthPt * scale));
    const h = Math.max(100, Math.ceil(pageHeightPt * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(scale, scale);
      ctx.translate(pageWidthPt / 2, pageHeightPt / 2);
      ctx.rotate((-35 * Math.PI) / 180);
      ctx.globalAlpha = watermark.opacity;
      ctx.fillStyle = watermark.color;
      ctx.font = `700 ${watermark.fontSize}px ${cssFontFamily('heebo')}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 0, 0);
      const pngBytes = dataUrlToBytes(canvas.toDataURL('image/png'));
      const embedded = await doc.embedPng(pngBytes);
      pdfPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: pageWidthPt,
        height: pageHeightPt,
      });
      return;
    }
  }

  const safe = sanitizeForFont(text, font);
  const tw = font.widthOfTextAtSize(safe, watermark.fontSize);
  pdfPage.drawText(safe, {
    x: pageWidthPt / 2 - tw * 0.35,
    y: pageHeightPt / 2 - watermark.fontSize * 0.3,
    size: watermark.fontSize,
    font,
    color: rgb(color.r, color.g, color.b),
    opacity: watermark.opacity,
    rotate: degrees(35),
  });
}

async function drawPageNumber(
  pdfPage: PDFPage,
  doc: PDFDocument,
  fontCache: FontCache,
  settings: PageNumberSettings,
  pageNumber: number,
  totalPages: number,
  pageWidthPt: number,
  pageHeightPt: number
): Promise<void> {
  if (!settings.enabled) return;
  const label =
    settings.format === 'number-only'
      ? `${pageNumber}`
      : settings.format === 'hebrew'
      ? `עמוד ${pageNumber} מתוך ${totalPages}`
      : `Page ${pageNumber} of ${totalPages}`;

  const font = await resolveFont(doc, fontCache, 'helvetica', false, false);
  const color = hexToRgbNormalized(settings.color);

  if (typeof document !== 'undefined' && !canFontEncodeText(label, font)) {
    const fakeEl: TextElement = {
      id: `pgnum_${pageNumber}`,
      type: 'text',
      x: 24,
      y: pageHeightPt - 26,
      width: pageWidthPt - 48,
      height: 20,
      opacity: 1,
      text: label,
      fontFamily: 'heebo',
      fontSize: settings.fontSize,
      bold: false,
      italic: false,
      underline: false,
      color: settings.color,
      backgroundColor: 'transparent',
      align:
        settings.position === 'bottom-left'
          ? 'left'
          : settings.position === 'bottom-right'
          ? 'right'
          : 'center',
      direction: settings.format === 'hebrew' ? 'rtl' : 'ltr',
      lineHeight: 1.2,
    };
    const pngBytes = rasterizeUnicodeTextToPngBytes(fakeEl);
    if (pngBytes) {
      const embedded = await doc.embedPng(pngBytes);
      pdfPage.drawImage(embedded, {
        x: 24,
        y: 6,
        width: pageWidthPt - 48,
        height: 20,
      });
      return;
    }
  }

  const safe = sanitizeForFont(label, font);
  const tw = font.widthOfTextAtSize(safe, settings.fontSize);
  let x = (pageWidthPt - tw) / 2;
  if (settings.position === 'bottom-left') x = 32;
  else if (settings.position === 'bottom-right') x = pageWidthPt - tw - 32;

  pdfPage.drawText(safe, {
    x,
    y: 16,
    size: settings.fontSize,
    font,
    color: rgb(color.r, color.g, color.b),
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
  watermark?: WatermarkSettings;
  pageNumbers?: PageNumberSettings;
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

  for (let pageIdx = 0; pageIdx < pages.length; pageIdx += 1) {
    const pageModel = pages[pageIdx];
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
        const intrinsicAngle = ((srcPage.getRotation()?.angle ?? 0) % 360 + 360) % 360;
        const totalRotation = ((intrinsicAngle + pageModel.rotation) % 360) as 0 | 90 | 180 | 270;
        const embedded = await outDoc.embedPage(srcPage);
        // Anchor imported PDF page to the top-left so extending page height adds space below!
        if (totalRotation === 0) {
          pdfPage.drawPage(embedded, {
            x: 0,
            y: pageModel.heightPt - embedded.height,
            width: embedded.width,
            height: embedded.height,
          });
        } else if (totalRotation === 90) {
          pdfPage.drawPage(embedded, {
            x: 0,
            y: pageModel.heightPt,
            width: embedded.width,
            height: embedded.height,
            rotate: degrees(-90),
          });
        } else if (totalRotation === 180) {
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
      } else if (el.type === 'table') {
        await drawTableElement(pdfPage, outDoc, fontCache, el, pageModel.heightPt);
      }
    }

    if (options.watermark?.enabled) {
      await drawWatermark(
        pdfPage,
        outDoc,
        fontCache,
        options.watermark,
        pageModel.widthPt,
        pageModel.heightPt
      );
    }

    if (options.pageNumbers?.enabled) {
      await drawPageNumber(
        pdfPage,
        outDoc,
        fontCache,
        options.pageNumbers,
        pageIdx + 1,
        pages.length,
        pageModel.widthPt,
        pageModel.heightPt
      );
    }
  }

  return outDoc.save();
}
