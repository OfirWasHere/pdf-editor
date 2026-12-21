import React, { useEffect, useRef } from 'react';
import type { TextElement } from '../types/editor';
import { PT_TO_PX, cssFontFamily, ptToPx, pxToPt } from '../utils/units';
import {
  captureActiveSelection,
  extractPlainTextFromEditable,
  plainTextToRichHtml,
  registerActiveEditable,
  sanitizeRichHtml,
} from '../utils/richText';

interface RichTextBoxProps {
  pageId: string;
  el: TextElement;
  zoom: number;
  isEditing: boolean;
  onChange: (patch: Partial<TextElement>) => void;
  onEndEditing: () => void;
}

export const RichTextBox: React.FC<RichTextBoxProps> = ({
  pageId,
  el,
  zoom,
  isEditing,
  onChange,
  onEndEditing,
}) => {
  const editRef = useRef<HTMLDivElement>(null);

  // Initialize innerHTML ONCE when entering edit mode so typing never resets caret position
  useEffect(() => {
    const node = editRef.current;
    if (!isEditing || !node) return;

    node.innerHTML = el.richHtml ?? plainTextToRichHtml(el.text);
    registerActiveEditable(node, { pageId, elementId: el.id });
    node.focus();

    // Place caret at the end of existing text if no selection exists yet
    try {
      const sel = window.getSelection();
      if (sel && sel.rangeCount === 0) {
        const range = document.createRange();
        range.selectNodeContents(node);
        range.collapse(false);
        sel.addRange(range);
      }
      captureActiveSelection();
    } catch {
      // Ignore selection errors
    }

    return () => {
      registerActiveEditable(null, null);
    };
    // Only re-initialize when entering/leaving edit mode for this element
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEditing, el.id, pageId]);

  const sharedStyle: React.CSSProperties & { '--pt-px': string } = {
    '--pt-px': `${PT_TO_PX * zoom}px`,
    backgroundColor:
      el.isPdfReplacement && el.originalMask ? 'transparent' : el.backgroundColor,
    padding: el.isPdfReplacement ? '0px' : `${ptToPx(4, zoom)}px`,
    fontFamily: cssFontFamily(el.fontFamily, el.originalFontName, el.originalCssFont),
    fontSize: ptToPx(el.fontSize, zoom),
    fontWeight: el.fontWeight ?? (el.bold ? 700 : 400),
    fontStyle: el.italic ? 'italic' : 'normal',
    textDecoration: el.underline ? 'underline' : 'none',
    color: el.color,
    textAlign: el.align,
    lineHeight: el.lineHeight,
  };

  if (isEditing) {
    return (
      <div
        ref={editRef}
        contentEditable
        suppressContentEditableWarning
        data-editor-text="true"
        dir={el.direction ?? 'auto'}
        onPointerDown={(e) => e.stopPropagation()}
        onMouseUp={captureActiveSelection}
        onKeyUp={captureActiveSelection}
        onPaste={(e) => {
          e.preventDefault();
          const plain = e.clipboardData.getData('text/plain');
          document.execCommand('insertText', false, plain);
        }}
        onInput={(e) => {
          const node = e.currentTarget;
          const plain = extractPlainTextFromEditable(node);
          const richHtml = sanitizeRichHtml(node.innerHTML);
          const scrollH = pxToPt(node.scrollHeight, zoom) + 4;
          onChange({
            text: plain,
            richHtml,
            height: Math.max(el.height, scrollH),
          });
          captureActiveSelection();
        }}
        onBlur={(e) => {
          // Keep editing active when clicking Ribbon/Inspector formatting controls (e.g. font/color dropdowns)
          const related = e.relatedTarget as HTMLElement | null;
          if (related?.closest('[data-format-control="true"]')) {
            captureActiveSelection();
            return;
          }
          const node = e.currentTarget;
          const plain = extractPlainTextFromEditable(node);
          const richHtml = sanitizeRichHtml(node.innerHTML);
          onChange({ text: plain, richHtml });
          onEndEditing();
        }}
        className="w-full h-full overflow-hidden outline-none select-text whitespace-pre-wrap break-words"
        style={sharedStyle}
      />
    );
  }

  return (
    <div
      dir={el.direction ?? 'auto'}
      className="w-full h-full overflow-hidden whitespace-pre-wrap break-words select-none"
      style={sharedStyle}
    >
      {el.text ? (
        <div
          className="w-full h-full"
          dangerouslySetInnerHTML={{
            __html: el.richHtml ?? plainTextToRichHtml(el.text),
          }}
        />
      ) : (
        <span className="text-slate-400 italic">Click to type</span>
      )}
    </div>
  );
};
