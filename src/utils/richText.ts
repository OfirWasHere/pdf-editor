import type { FontFamilyKey, TextElement } from '../types/editor';
import { cssFontFamily } from './units';

export type InlineCommand =
  | { kind: 'bold' }
  | { kind: 'italic' }
  | { kind: 'underline' }
  | { kind: 'color'; value: string }
  | { kind: 'fontSize'; pt: number }
  | { kind: 'fontFamily'; family: FontFamilyKey };

/** Live reference to the currently focused contentEditable text editor & its last saved selection Range */
let activeEditableEl: HTMLElement | null = null;
let activeEditableMeta: { pageId: string; elementId: string } | null = null;
let savedRange: Range | null = null;

export function registerActiveEditable(
  el: HTMLElement | null,
  meta: { pageId: string; elementId: string } | null
): void {
  activeEditableEl = el;
  activeEditableMeta = meta;
  if (!el) {
    savedRange = null;
  }
}

export function captureActiveSelection(): void {
  if (!activeEditableEl || typeof window === 'undefined') return;
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return;
  const range = sel.getRangeAt(0);
  if (activeEditableEl.contains(range.commonAncestorContainer)) {
    savedRange = range.cloneRange();
  }
}

export function isEditingElement(elementId: string | null): boolean {
  return Boolean(activeEditableEl && activeEditableMeta && activeEditableMeta.elementId === elementId);
}

/**
 * Returns true if there is an active editable text box (either focused or with a saved selection)
 * for the given elementId so inline selection formatting should be used instead of styling the whole box.
 */
export function hasInlineEditorTarget(elementId: string | null): boolean {
  if (!activeEditableEl || !activeEditableMeta || !elementId) return false;
  return activeEditableMeta.elementId === elementId;
}

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function plainTextToRichHtml(text: string): string {
  return escapeHtml(text).replace(/\r\n/g, '\n').replace(/\n/g, '<br>');
}

/**
 * Sanitize inline rich HTML to allow ONLY safe text formatting tags & inline styles.
 */
export function sanitizeRichHtml(html: string): string {
  if (typeof document === 'undefined') return html;
  const template = document.createElement('template');
  template.innerHTML = html;

  const cleanNode = (node: Node): Node | null => {
    if (node.nodeType === Node.TEXT_NODE) {
      return document.createTextNode(node.textContent ?? '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return null;

    const el = node as HTMLElement;
    const tag = el.tagName.toLowerCase();

    if (tag === 'br') {
      return document.createElement('br');
    }

    const allowedTags = new Set(['b', 'strong', 'i', 'em', 'u', 'span', 'font', 'div', 'p']);
    if (!allowedTags.has(tag)) {
      const frag = document.createDocumentFragment();
      el.childNodes.forEach((child) => {
        const c = cleanNode(child);
        if (c) frag.appendChild(c);
      });
      return frag;
    }

    const outTag = tag === 'font' ? 'span' : tag;
    const out = document.createElement(outTag);

    // Preserve safe formatting attributes
    if (tag === 'font') {
      const colorAttr = el.getAttribute('color');
      if (colorAttr) out.style.color = colorAttr;
      const faceAttr = el.getAttribute('face');
      if (faceAttr) out.style.fontFamily = faceAttr;
    }

    if (el.dataset.pt) {
      const ptVal = Number(el.dataset.pt);
      if (Number.isFinite(ptVal) && ptVal >= 6 && ptVal <= 144) {
        out.dataset.pt = String(ptVal);
        out.style.fontSize = `calc(var(--pt-px) * ${ptVal})`;
      }
    }

    if (el.dataset.font) {
      out.dataset.font = el.dataset.font;
    }

    if (el.style.color) out.style.color = el.style.color;
    if (el.style.fontWeight) out.style.fontWeight = el.style.fontWeight;
    if (el.style.fontStyle) out.style.fontStyle = el.style.fontStyle;
    if (el.style.textDecoration) out.style.textDecoration = el.style.textDecoration;
    if (el.style.fontFamily) out.style.fontFamily = el.style.fontFamily;
    if (!el.dataset.pt && el.style.fontSize && el.style.fontSize.includes('--pt-px')) {
      out.style.fontSize = el.style.fontSize;
    }

    el.childNodes.forEach((child) => {
      const c = cleanNode(child);
      if (c) out.appendChild(c);
    });
    return out;
  };

  const container = document.createElement('div');
  template.content.childNodes.forEach((child) => {
    const c = cleanNode(child);
    if (c) container.appendChild(c);
  });
  return container.innerHTML;
}

export function extractPlainTextFromEditable(el: HTMLElement): string {
  // innerText preserves line breaks from <div> and <br> accurately
  return (el.innerText ?? el.textContent ?? '').replace(/\r\n/g, '\n').replace(/\n$/, '');
}

function restoreSelectionIfNeeded(): Selection | null {
  if (!activeEditableEl || typeof window === 'undefined') return null;
  const sel = window.getSelection();
  if (!sel) return null;

  const hasLiveSelectionInEditor =
    sel.rangeCount > 0 && activeEditableEl.contains(sel.getRangeAt(0).commonAncestorContainer);

  if (!hasLiveSelectionInEditor) {
    activeEditableEl.focus();
    if (savedRange && activeEditableEl.contains(savedRange.commonAncestorContainer)) {
      sel.removeAllRanges();
      sel.addRange(savedRange.cloneRange());
    }
  }
  return sel;
}

function wrapCurrentSelectionWithSpan(configure: (span: HTMLSpanElement) => void): boolean {
  const sel = restoreSelectionIfNeeded();
  if (!sel || sel.rangeCount === 0 || !activeEditableEl) return false;
  const range = sel.getRangeAt(0);
  if (!activeEditableEl.contains(range.commonAncestorContainer)) return false;
  if (range.collapsed) return false;

  const span = document.createElement('span');
  configure(span);

  try {
    const contents = range.extractContents();
    span.appendChild(contents);
    range.insertNode(span);
    // Keep the newly formatted span selected so repeated clicks (e.g. +2pt, +2pt) keep working smoothly!
    const nextRange = document.createRange();
    nextRange.selectNodeContents(span);
    sel.removeAllRanges();
    sel.addRange(nextRange);
    savedRange = nextRange.cloneRange();
    return true;
  } catch {
    return false;
  }
}

/**
 * Apply Word-style inline formatting ONLY to the selected text inside the active editable box
 * (or toggle at the caret for upcoming typing).
 * Returns the updated { richHtml, text } if applied inline, or null if caller should fall back to whole-box styling.
 */
export function applyInlineCommandToActiveSelection(
  cmd: InlineCommand
): {
  pageId: string;
  elementId: string;
  richHtml: string;
  text: string;
  changed: boolean;
} | null {
  if (!activeEditableEl || !activeEditableMeta || typeof document === 'undefined') {
    return null;
  }

  const sel = restoreSelectionIfNeeded();
  if (!sel || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  if (!activeEditableEl.contains(range.commonAncestorContainer)) return null;

  const prevHtml = activeEditableEl.innerHTML;

  // For fontSize / fontFamily / color when text is selected, wrap strictly that selection!
  if (cmd.kind === 'bold' || cmd.kind === 'italic' || cmd.kind === 'underline') {
    document.execCommand(cmd.kind, false);
    captureActiveSelection();
  } else if (cmd.kind === 'color') {
    if (range.collapsed) {
      document.execCommand('foreColor', false, cmd.value);
    } else {
      wrapCurrentSelectionWithSpan((span) => {
        span.style.color = cmd.value;
      });
    }
  } else if (cmd.kind === 'fontSize') {
    if (range.collapsed) {
      // No text highlighted while editing: let caller update whole box fontSize
      return null;
    }
    wrapCurrentSelectionWithSpan((span) => {
      span.dataset.pt = String(cmd.pt);
      span.style.fontSize = `calc(var(--pt-px) * ${cmd.pt})`;
    });
  } else if (cmd.kind === 'fontFamily') {
    if (range.collapsed) {
      return null;
    }
    wrapCurrentSelectionWithSpan((span) => {
      span.dataset.font = cmd.family;
      span.style.fontFamily = cssFontFamily(cmd.family);
    });
  }

  const changed = activeEditableEl.innerHTML !== prevHtml;
  const richHtml = sanitizeRichHtml(activeEditableEl.innerHTML);
  const text = extractPlainTextFromEditable(activeEditableEl);
  return {
    pageId: activeEditableMeta.pageId,
    elementId: activeEditableMeta.elementId,
    richHtml,
    text,
    changed,
  };
}

export interface StyledRun {
  text: string;
  bold: boolean;
  fontWeight: number;
  italic: boolean;
  underline: boolean;
  color: string;
  fontSizePt: number;
  fontFamilyCss: string;
  isNewline?: boolean;
}

/**
 * Parse a TextElement's `richHtml` into flat styled runs for accurate HiDPI PDF export.
 */
export function parseRichHtmlToRuns(el: TextElement): StyledRun[] {
  const baseStyle: Omit<StyledRun, 'text'> = {
    bold: el.bold,
    fontWeight: el.fontWeight ?? (el.bold ? 700 : 400),
    italic: el.italic,
    underline: el.underline,
    color: el.color,
    fontSizePt: el.fontSize,
    fontFamilyCss: cssFontFamily(el.fontFamily, el.originalFontName, el.originalCssFont),
  };

  if (!el.richHtml || typeof document === 'undefined') {
    return [{ ...baseStyle, text: el.text }];
  }

  const root = document.createElement('div');
  root.innerHTML = el.richHtml;

  const runs: StyledRun[] = [];

  const walk = (node: Node, style: Omit<StyledRun, 'text'>) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const txt = node.textContent ?? '';
      if (txt) {
        runs.push({ ...style, text: txt });
      }
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const elem = node as HTMLElement;
    const tag = elem.tagName.toLowerCase();

    if (tag === 'br') {
      runs.push({ ...style, text: '\n', isNewline: true });
      return;
    }

    const isBlock = tag === 'div' || tag === 'p';
    if (isBlock && runs.length > 0 && !runs[runs.length - 1].isNewline) {
      runs.push({ ...style, text: '\n', isNewline: true });
    }

    const nextStyle = { ...style };
    if (tag === 'b' || tag === 'strong') {
      nextStyle.bold = true;
      nextStyle.fontWeight = Math.max(nextStyle.fontWeight, 700);
    } else if (tag === 'i' || tag === 'em') {
      nextStyle.italic = true;
    } else if (tag === 'u') {
      nextStyle.underline = true;
    }

    if (elem.style.fontWeight) {
      const fw = elem.style.fontWeight;
      if (fw === 'normal' || fw === '400') {
        nextStyle.bold = false;
        nextStyle.fontWeight = 400;
      } else if (fw === 'bold' || Number(fw) >= 600) {
        nextStyle.bold = true;
        nextStyle.fontWeight = fw === 'bold' ? 700 : Number(fw);
      }
    }
    if (elem.style.fontStyle === 'italic') nextStyle.italic = true;
    if (elem.style.fontStyle === 'normal') nextStyle.italic = false;
    if (elem.style.textDecoration.includes('underline')) nextStyle.underline = true;
    if (elem.style.color) nextStyle.color = elem.style.color;
    if (elem.dataset.pt) {
      const ptVal = Number(elem.dataset.pt);
      if (Number.isFinite(ptVal) && ptVal >= 6) nextStyle.fontSizePt = ptVal;
    }
    if (elem.dataset.font) {
      nextStyle.fontFamilyCss = cssFontFamily(elem.dataset.font as FontFamilyKey);
    } else if (elem.style.fontFamily) {
      nextStyle.fontFamilyCss = elem.style.fontFamily;
    }

    elem.childNodes.forEach((child) => walk(child, nextStyle));
  };

  root.childNodes.forEach((child) => walk(child, baseStyle));
  return runs.length > 0 ? runs : [{ ...baseStyle, text: el.text }];
}
