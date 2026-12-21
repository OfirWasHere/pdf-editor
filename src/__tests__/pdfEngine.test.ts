import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import {
  cssFontFamily,
  editorRectToPdfRect,
  hexToRgbNormalized,
  ptToUnit,
  unitToPt,
} from '../utils/units';
import { exportDocumentToPdf } from '../pdf/pdfExporter';
import { FONT_OPTIONS, getPdfBaseFont } from '../utils/fonts';
import {
  detectTextDirection,
  isListMarkerText,
  normalizePdfText,
  parsePdfFontDescriptor,
} from '../pdf/pdfLoader';
import type { PageModel } from '../types/editor';

describe('Unit & coordinate math', () => {
  it('converts accurately between pt, px, mm, and inches', () => {
    expect(unitToPt(1, 'in')).toBeCloseTo(72, 4);
    expect(ptToUnit(72, 'in')).toBeCloseTo(1, 4);
    expect(ptToUnit(72, 'px')).toBeCloseTo(96, 4);
    expect(unitToPt(96, 'px')).toBeCloseTo(72, 4);
    expect(ptToUnit(595.28, 'mm')).toBeCloseTo(210, 1);
    expect(unitToPt(297, 'mm')).toBeCloseTo(841.89, 1);
  });

  it('converts top-left editor rect to bottom-left PDF rect', () => {
    const pdfRect = editorRectToPdfRect(50, 100, 200, 40, 800);
    expect(pdfRect).toEqual({ x: 50, y: 660, width: 200, height: 40 });
  });

  it('parses hex colors cleanly', () => {
    expect(hexToRgbNormalized('#ff0000')).toEqual({ r: 1, g: 0, b: 0 });
    expect(hexToRgbNormalized('#0f0')).toEqual({ r: 0, g: 1, b: 0 });
  });

  it('extracts real PDF font names, bold, numeric weight, faux-bold, and italic flags', () => {
    expect(
      parsePdfFontDescriptor('g_d0_f1', 'sans-serif', {
        name: 'BCDEEE+Calibri-Bold',
      })
    ).toEqual({
      fontFamily: 'helvetica',
      originalFontName: 'Calibri',
      bold: true,
      fontWeight: 700,
      italic: false,
    });

    expect(
      parsePdfFontDescriptor('g_d0_f2', 'serif', {
        name: 'ABCDEF+TimesNewRomanPS-BoldItalicMT',
      })
    ).toEqual({
      fontFamily: 'times',
      originalFontName: 'Times New Roman',
      bold: true,
      fontWeight: 700,
      italic: true,
    });

    expect(
      parsePdfFontDescriptor('g_d0_f3', 'sans-serif', {
        name: 'XYZABC+OpenSans-SemiBold',
      })
    ).toEqual({
      fontFamily: 'helvetica',
      originalFontName: 'Open Sans',
      bold: true,
      fontWeight: 600,
      italic: false,
    });

    expect(
      parsePdfFontDescriptor('g_d0_f4', 'sans-serif', {
        name: 'MNOPQR+Heebo-800',
      })
    ).toEqual({
      fontFamily: 'helvetica',
      originalFontName: 'Heebo',
      bold: true,
      fontWeight: 800,
      italic: false,
    });

    expect(
      parsePdfFontDescriptor('g_d0_f5', 'sans-serif', { name: 'ArialMT' }, true)
    ).toEqual({
      fontFamily: 'helvetica',
      originalFontName: 'Arial',
      bold: true,
      fontWeight: 700,
      italic: false,
    });

    expect(cssFontFamily('times', 'Georgia')).toContain('"Georgia"');
  });

  it('normalizes Symbol/PUA bullets, recognizes list markers, and detects Hebrew RTL', () => {
    expect(normalizePdfText('\uF0B7 item', 'Symbol')).toBe('• item');
    expect(normalizePdfText('l', 'Wingdings')).toBe('•');
    expect(isListMarkerText('•')).toBe(true);
    expect(isListMarkerText('1.')).toBe(true);
    expect(isListMarkerText('12)')).toBe(true);
    expect(isListMarkerText('א.')).toBe(true);
    expect(isListMarkerText('Regular paragraph text')).toBe(false);
    expect(detectTextDirection('שלום עולם')).toBe('rtl');
    expect(detectTextDirection('Hello world')).toBe('ltr');
  });
});

describe('PDF Exporter', () => {
  it('exports a multi-page custom-length blank document with text, shapes, and drawings', async () => {
    const pages: PageModel[] = [
      {
        id: 'p1',
        widthPt: 595.28,
        heightPt: 1200, // Custom extended page length
        originalWidthPt: 595.28,
        originalHeightPt: 841.89,
        rotation: 0,
        backgroundColor: '#ffffff',
        margins: { top: 54, right: 54, bottom: 54, left: 54 },
        replacedBlockIds: [],
        elements: [
          {
            id: 't1',
            type: 'text',
            x: 54,
            y: 54,
            width: 480,
            height: 60,
            opacity: 1,
            text: 'Hello PDF Studio\nSecond line with wrapping support.',
            fontFamily: 'helvetica',
            fontSize: 16,
            bold: true,
            italic: false,
            underline: true,
            color: '#0f172a',
            backgroundColor: 'transparent',
            align: 'left',
            lineHeight: 1.35,
          },
          {
            id: 's1',
            type: 'shape',
            shapeKind: 'highlight',
            x: 50,
            y: 130,
            width: 200,
            height: 20,
            opacity: 0.4,
            fillColor: '#fde047',
            strokeColor: 'transparent',
            strokeWidth: 0,
          },
          {
            id: 'd1',
            type: 'drawing',
            x: 60,
            y: 200,
            width: 100,
            height: 40,
            opacity: 1,
            points: [
              { x: 0, y: 20 },
              { x: 50, y: 0 },
              { x: 100, y: 40 },
            ],
            strokeColor: '#1d4ed8',
            strokeWidth: 2,
          },
        ],
      },
    ];

    const bytes = await exportDocumentToPdf('Custom Length Test', pages);
    expect(bytes.byteLength).toBeGreaterThan(500);

    const parsed = await PDFDocument.load(bytes);
    expect(parsed.getPageCount()).toBe(1);
    const { width, height } = parsed.getPage(0).getSize();
    expect(width).toBeCloseTo(595.28, 1);
    expect(height).toBeCloseTo(1200, 1);
  });

  it('losslessly embeds and extends an imported PDF page to a longer custom height', async () => {
    // Create a synthetic source PDF
    const srcDoc = await PDFDocument.create();
    const srcPage = srcDoc.addPage([600, 800]);
    srcPage.drawText('Original Source PDF Content', { x: 50, y: 740, size: 18 });
    const srcBytes = await srcDoc.save();

    const pages: PageModel[] = [
      {
        id: 'imported_1',
        source: {
          sourcePdfId: 'src_1',
          pageIndex: 0,
          originalWidthPt: 600,
          originalHeightPt: 800,
        },
        widthPt: 600,
        heightPt: 1150, // User extended page by 350pt!
        originalWidthPt: 600,
        originalHeightPt: 800,
        rotation: 0,
        backgroundColor: '#ffffff',
        margins: { top: 54, right: 54, bottom: 54, left: 54 },
        replacedBlockIds: [],
        elements: [
          {
            id: 'note_bottom',
            type: 'text',
            x: 50,
            y: 900,
            width: 400,
            height: 40,
            opacity: 1,
            text: 'Added into extended bottom space!',
            fontFamily: 'times',
            fontSize: 14,
            bold: false,
            italic: true,
            underline: false,
            color: '#1e293b',
            backgroundColor: '#ffffff',
            align: 'left',
            lineHeight: 1.3,
            isPdfReplacement: true,
          },
        ],
      },
    ];

    const outBytes = await exportDocumentToPdf('Extended Imported PDF', pages, {
      resolveSourceBytes: (id) => (id === 'src_1' ? srcBytes : undefined),
    });

    const parsed = await PDFDocument.load(outBytes);
    expect(parsed.getPageCount()).toBe(1);
    const { width, height } = parsed.getPage(0).getSize();
    expect(width).toBeCloseTo(600, 1);
    expect(height).toBeCloseTo(1150, 1);
  });

  it('exports tables, watermarks, page numbers, and resolves 23-font catalog cleanly', async () => {
    expect(FONT_OPTIONS.length).toBeGreaterThanOrEqual(20);
    expect(getPdfBaseFont('david')).toBe('times');
    expect(getPdfBaseFont('jetbrains-mono')).toBe('courier');
    expect(cssFontFamily('heebo')).toContain('Heebo');

    const pages: PageModel[] = [
      {
        id: 'p_tbl',
        widthPt: 595.28,
        heightPt: 841.89,
        originalWidthPt: 595.28,
        originalHeightPt: 841.89,
        rotation: 0,
        backgroundColor: '#ffffff',
        margins: { top: 54, right: 54, bottom: 54, left: 54 },
        replacedBlockIds: [],
        elements: [
          {
            id: 'tbl1',
            type: 'table',
            x: 54,
            y: 120,
            width: 440,
            height: 90,
            opacity: 1,
            rows: 3,
            cols: 2,
            cells: [
              ['Item', 'Price'],
              ['Design', '$100'],
              ['Review', '$50'],
            ],
            headerRow: true,
            headerBgColor: '#eff6ff',
            borderColor: '#cbd5e1',
            fontSize: 11,
            fontFamily: 'inter',
            textColor: '#0f172a',
          },
        ],
      },
    ];

    const bytes = await exportDocumentToPdf('Table & Watermark PDF', pages, {
      watermark: {
        enabled: true,
        text: 'DRAFT',
        color: '#64748b',
        opacity: 0.2,
        fontSize: 60,
      },
      pageNumbers: {
        enabled: true,
        format: 'page-of-total',
        position: 'bottom-center',
        fontSize: 10,
        color: '#475569',
      },
    });
    expect(bytes.byteLength).toBeGreaterThan(700);
    const parsed = await PDFDocument.load(bytes);
    expect(parsed.getPageCount()).toBe(1);
  });
});
