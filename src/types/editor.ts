export type Unit = 'px' | 'mm' | 'in' | 'pt';

export type Language = 'en' | 'he';

export type RibbonTab = 'home' | 'insert' | 'layout' | 'edit-pdf';

export type ToolMode =
  | 'select'
  | 'text'
  | 'edit-pdf-text'
  | 'whiteout'
  | 'redact'
  | 'highlight'
  | 'rect'
  | 'ellipse'
  | 'line'
  | 'draw';

export type FontFamilyKey =
  | 'helvetica'
  | 'calibri'
  | 'inter'
  | 'roboto'
  | 'open-sans'
  | 'lato'
  | 'montserrat'
  | 'poppins'
  | 'verdana'
  | 'heebo'
  | 'assistant'
  | 'rubik'
  | 'alef'
  | 'david'
  | 'frank-ruhl'
  | 'noto-hebrew'
  | 'times'
  | 'georgia'
  | 'merriweather'
  | 'courier'
  | 'jetbrains-mono'
  | 'caveat'
  | 'dancing-script';

export type TextAlign = 'left' | 'center' | 'right';

export interface PagePreset {
  id: string;
  label: string;
  widthPt: number;
  heightPt: number;
  description: string;
}

export const PAGE_PRESETS: PagePreset[] = [
  { id: 'a4', label: 'A4', widthPt: 595.28, heightPt: 841.89, description: '210 × 297 mm' },
  { id: 'letter', label: 'US Letter', widthPt: 612, heightPt: 792, description: '8.5 × 11 in' },
  { id: 'legal', label: 'US Legal', widthPt: 612, heightPt: 1008, description: '8.5 × 14 in' },
  { id: 'tabloid', label: 'Tabloid', widthPt: 792, heightPt: 1224, description: '11 × 17 in' },
  { id: 'a5', label: 'A5', widthPt: 419.53, heightPt: 595.28, description: '148 × 210 mm' },
  { id: 'long', label: 'Long Page', widthPt: 595.28, heightPt: 1400, description: '210 × 494 mm' },
  { id: 'slides', label: 'Widescreen 16:9', widthPt: 960, heightPt: 540, description: '13.3 × 7.5 in' },
];

export interface PageMargins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface ImportedPageSource {
  sourcePdfId: string;
  pageIndex: number;
  originalWidthPt: number;
  originalHeightPt: number;
}

export interface BaseElement {
  id: string;
  x: number; // pt from left
  y: number; // pt from top
  width: number; // pt
  height: number; // pt
  opacity: number; // 0..1
  rotation?: number; // degrees
}

export interface TextElement extends BaseElement {
  type: 'text';
  text: string;
  /** Sanitized inline rich HTML (<b>, <i>, <u>, styled <span>, <br>) for per-selection formatting */
  richHtml?: string;
  fontFamily: FontFamilyKey;
  /** Original font name detected from an imported PDF (preserved until user explicitly changes font) */
  originalFontName?: string;
  /** Exact CSS font stack reported by pdf.js systemFontInfo (when available) */
  originalCssFont?: string;
  fontSize: number; // pt
  bold: boolean;
  /** Optional fine-grained CSS weight (400..900) preserved from original PDF font */
  fontWeight?: number;
  italic: boolean;
  underline: boolean;
  color: string; // hex e.g. #111827
  backgroundColor: string; // hex or 'transparent'
  align: TextAlign;
  /** Text direction for proper Hebrew/Arabic RTL & LTR punctuation/list ordering */
  direction?: 'ltr' | 'rtl';
  lineHeight: number; // multiplier e.g. 1.35
  /** True when masking original PDF text underneath in Acrobat-style editing */
  isPdfReplacement?: boolean;
  /** Exact original PDF text bounds (in page pt) so whiteout never erases adjacent bullets/numbers */
  originalMask?: { x: number; y: number; width: number; height: number };
  /** Original extracted text before editing (used to auto-revert if user clicks away without changes) */
  originalText?: string;
  /** True once user explicitly changed style (font, size, bold, color, etc.) on a PDF replacement */
  styleModified?: boolean;
  /** ID of the DetectedTextBlock replaced by this element */
  replacedBlockId?: string;
}

export interface ImageElement extends BaseElement {
  type: 'image';
  dataUrl: string;
  mimeType: 'image/png' | 'image/jpeg';
  aspectRatio: number;
}

export type ShapeKind = 'rect' | 'ellipse' | 'line' | 'highlight' | 'whiteout' | 'redact';

export interface ShapeElement extends BaseElement {
  type: 'shape';
  shapeKind: ShapeKind;
  fillColor: string; // hex or 'transparent'
  strokeColor: string; // hex or 'transparent'
  strokeWidth: number; // pt
}

export interface DrawingElement extends BaseElement {
  type: 'drawing';
  /** Normalized points relative to element (x, y) in pt */
  points: Array<{ x: number; y: number }>;
  strokeColor: string;
  strokeWidth: number; // pt
}

export interface TableElement extends BaseElement {
  type: 'table';
  rows: number;
  cols: number;
  cells: string[][]; // [row][col]
  headerRow: boolean;
  headerBgColor: string;
  borderColor: string;
  fontSize: number;
  fontFamily: FontFamilyKey;
  textColor: string;
}

export type PageElement =
  | TextElement
  | ImageElement
  | ShapeElement
  | DrawingElement
  | TableElement;

export interface WatermarkSettings {
  enabled: boolean;
  text: string;
  color: string;
  opacity: number; // 0.05..0.6
  fontSize: number; // pt
}

export interface PageNumberSettings {
  enabled: boolean;
  format: 'page-of-total' | 'number-only' | 'hebrew';
  position: 'bottom-center' | 'bottom-right' | 'bottom-left';
  fontSize: number;
  color: string;
}

export interface PageModel {
  id: string;
  source?: ImportedPageSource;
  widthPt: number;
  heightPt: number;
  /** Original page width in pt (imported PDF size or initial blank preset size) */
  originalWidthPt: number;
  /** Original page height in pt (imported PDF size or initial blank preset size) */
  originalHeightPt: number;
  rotation: 0 | 90 | 180 | 270;
  backgroundColor: string;
  margins: PageMargins;
  elements: PageElement[];
  /** Detected PDF text block IDs currently masked/edited */
  replacedBlockIds: string[];
}

export interface DetectedTextBlock {
  id: string;
  text: string;
  x: number; // pt from top-left
  y: number; // pt from top-left
  width: number; // pt
  height: number; // pt
  fontSize: number; // pt
  fontFamily: FontFamilyKey;
  /** Clean real font family extracted from PDF font descriptor (e.g. "Calibri", "Georgia") */
  originalFontName?: string;
  /** Exact CSS font stack reported by pdf.js systemFontInfo (when available) */
  originalCssFont?: string;
  bold: boolean;
  /** Fine-grained weight detected from PDF font (400..900) */
  fontWeight?: number;
  italic: boolean;
  direction: 'ltr' | 'rtl';
}

export interface DocumentSnapshot {
  title: string;
  pages: PageModel[];
  watermark?: WatermarkSettings;
  pageNumbers?: PageNumberSettings;
}

export interface ToastMessage {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'error';
}

export type ThemeMode = 'light' | 'dark';

export interface UiPreferences {
  /** UI language ('en' or 'he') */
  language: Language;
  /** UI color theme ('light' or 'dark'); PDF pages always preserve true paper/PDF colors */
  theme: ThemeMode;
  /** Root UI scale percentage (80..160, default 100) */
  uiScale: number;
  /** Stronger borders, darker text, and high-visibility focus rings */
  highContrast: boolean;
  /** Slightly heavier font weight across UI controls for easier reading */
  boldUiText: boolean;
  /** Always show text labels next to toolbar icons */
  alwaysShowLabels: boolean;
}

