import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FileUp, ImagePlus } from 'lucide-react';
import { useEditorStore } from '../store/useEditorStore';
import { PageView } from './PageView';
import {
  createImageElementFromFile,
  exportCurrentDocument,
  openPdfFile,
  printCurrentDocument,
} from '../utils/fileActions';
import { applyInlineCommandToActiveSelection } from '../utils/richText';
import { PT_TO_PX } from '../utils/units';
import { t, tf } from '../utils/i18n';

interface CanvasWorkspaceProps {
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
  registerPageNode: (pageId: string, node: HTMLDivElement | null) => void;
}

export const CanvasWorkspace: React.FC<CanvasWorkspaceProps> = ({
  scrollContainerRef,
  registerPageNode,
}) => {
  const pages = useEditorStore((s) => s.pages);
  const activePageId = useEditorStore((s) => s.activePageId);
  const zoom = useEditorStore((s) => s.zoom);
  const uiScale = useEditorStore((s) => s.uiPrefs.uiScale);
  const lang = useEditorStore((s) => s.uiPrefs.language);
  const setZoom = useEditorStore((s) => s.setZoom);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const deleteSelectedElement = useEditorStore((s) => s.deleteSelectedElement);
  const duplicateSelectedElement = useEditorStore((s) => s.duplicateSelectedElement);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const selectElement = useEditorStore((s) => s.selectElement);
  const setEditingElementId = useEditorStore((s) => s.setEditingElementId);
  const addElement = useEditorStore((s) => s.addElement);
  const pushToast = useEditorStore((s) => s.pushToast);

  const [dragState, setDragState] = useState<'none' | 'pdf' | 'image'>('none');
  const dragDepthRef = useRef(0);
  const stageInnerRef = useRef<HTMLDivElement>(null);

  // Global keyboard shortcuts (Microsoft Word & Adobe Acrobat conventions)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditorTextArea = Boolean(target?.closest?.('[data-editor-text="true"]'));
      const isOtherInputFocused =
        !isEditorTextArea &&
        Boolean(
          target &&
            (target.tagName === 'INPUT' ||
              target.tagName === 'TEXTAREA' ||
              target.tagName === 'SELECT' ||
              target.isContentEditable)
        );

      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      const state = useEditorStore.getState();

      // Always-available shortcuts (even when typing inside a document text box)
      if (mod && key === 's') {
        e.preventDefault();
        void exportCurrentDocument();
        return;
      }

      if (mod && key === 'p') {
        e.preventDefault();
        void printCurrentDocument();
        return;
      }

      if (mod && key === 'f') {
        e.preventDefault();
        state.setFindBarOpen(true);
        return;
      }

      if (mod && e.key === '/') {
        e.preventDefault();
        state.setShortcutsOpen(!state.shortcutsOpen);
        return;
      }

      if (e.key === 'Escape') {
        if (state.findBarOpen) {
          state.setFindBarOpen(false);
          return;
        }
        if (state.signatureModalOpen) {
          state.setSignatureModalOpen(false);
          return;
        }
        if (state.pageToolsModalOpen) {
          state.setPageToolsModalOpen(false);
          return;
        }
        if (state.shortcutsOpen) {
          state.setShortcutsOpen(false);
          return;
        }
        if (state.optionsOpen) {
          state.setOptionsOpen(false);
          return;
        }
        setEditingElementId(null);
        setActiveTool('select');
        selectElement(state.activePageId, null);
        return;
      }

      // Skip shortcuts when typing inside sidebar/toolbar inputs (like page width, title, etc.)
      if (isOtherInputFocused) return;

      // Word-style text formatting shortcuts — work BOTH while typing in a text box AND when one is selected!
      const activePage = state.pages.find((p) => p.id === state.activePageId);
      const selectedEl = activePage?.elements.find(
        (item) => item.id === state.selectedElementId
      );
      const selectedText = selectedEl?.type === 'text' ? selectedEl : null;

      if (mod && (selectedText || isEditorTextArea)) {
        const currentStyle = selectedText ?? state.textDefaults;
        const commitInline = (
          res: {
            pageId: string;
            elementId: string;
            richHtml: string;
            text: string;
            changed: boolean;
          } | null
        ): boolean => {
          if (!res) return false;
          if (res.changed) {
            state.updateElement(
              res.pageId,
              res.elementId,
              { richHtml: res.richHtml, text: res.text, styleModified: true },
              true
            );
          }
          return true;
        };

        if (key === 'b' && !e.shiftKey) {
          e.preventDefault();
          if (isEditorTextArea && commitInline(applyInlineCommandToActiveSelection({ kind: 'bold' }))) {
            return;
          }
          state.updateTextDefaults({ bold: !currentStyle.bold });
          return;
        }
        if (key === 'i' && !e.shiftKey) {
          e.preventDefault();
          if (isEditorTextArea && commitInline(applyInlineCommandToActiveSelection({ kind: 'italic' }))) {
            return;
          }
          state.updateTextDefaults({ italic: !currentStyle.italic });
          return;
        }
        if (key === 'u' && !e.shiftKey) {
          e.preventDefault();
          if (isEditorTextArea && commitInline(applyInlineCommandToActiveSelection({ kind: 'underline' }))) {
            return;
          }
          state.updateTextDefaults({ underline: !currentStyle.underline });
          return;
        }
        if (e.key === ']' || (e.shiftKey && (e.key === '>' || e.key === '.'))) {
          e.preventDefault();
          const nextPt = Math.min(144, Math.round(currentStyle.fontSize) + 2);
          if (
            isEditorTextArea &&
            commitInline(applyInlineCommandToActiveSelection({ kind: 'fontSize', pt: nextPt }))
          ) {
            return;
          }
          state.updateTextDefaults({ fontSize: nextPt });
          return;
        }
        if (e.key === '[' || (e.shiftKey && (e.key === '<' || e.key === ','))) {
          e.preventDefault();
          const nextPt = Math.max(6, Math.round(currentStyle.fontSize) - 2);
          if (
            isEditorTextArea &&
            commitInline(applyInlineCommandToActiveSelection({ kind: 'fontSize', pt: nextPt }))
          ) {
            return;
          }
          state.updateTextDefaults({ fontSize: nextPt });
          return;
        }
        if (e.shiftKey && key === 'l') {
          e.preventDefault();
          state.updateTextDefaults({ align: 'left' });
          return;
        }
        if (e.shiftKey && key === 'e') {
          e.preventDefault();
          state.updateTextDefaults({ align: 'center' });
          return;
        }
        if (e.shiftKey && key === 'r') {
          e.preventDefault();
          state.updateTextDefaults({ align: 'right' });
          return;
        }
      }

      // Zoom & Page shortcuts (work when not typing in other form inputs)
      if (mod && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        setZoom(state.zoom + 0.1);
        return;
      }
      if (mod && e.key === '-') {
        e.preventDefault();
        setZoom(state.zoom - 0.1);
        return;
      }
      if (mod && e.key === '0') {
        e.preventDefault();
        setZoom(1);
        return;
      }
      if (mod && e.key === 'Enter') {
        e.preventDefault();
        state.addBlankPage(state.activePageId);
        state.pushToast(t(state.uiPrefs.language, 'toastAddedBlankPage'), 'info');
        return;
      }

      // Let native typing/selection/undo work inside active document textarea
      if (isEditorTextArea) return;

      // Shortcuts Cheat Sheet with '?'
      if (e.key === '?' && !mod) {
        e.preventDefault();
        state.setShortcutsOpen(!state.shortcutsOpen);
        return;
      }

      // History & element actions
      if (mod && key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (
        (mod && key === 'y') ||
        (mod && e.shiftKey && key === 'z')
      ) {
        e.preventDefault();
        redo();
      } else if (mod && key === 'd') {
        e.preventDefault();
        duplicateSelectedElement();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (state.selectedElementId) {
          e.preventDefault();
          deleteSelectedElement();
        }
      } else if (
        e.key === 'ArrowUp' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowLeft' ||
        e.key === 'ArrowRight'
      ) {
        if (!state.selectedElementId || state.editingElementId || !activePage || !selectedEl) {
          return;
        }
        e.preventDefault();
        const step = e.shiftKey ? 10 : 2;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        state.updateElement(
          activePage.id,
          selectedEl.id,
          {
            x: selectedEl.x + dx,
            y: selectedEl.y + dy,
            ...(selectedEl.type === 'text' ? { styleModified: true } : {}),
          },
          true
        );
      } else if (!mod && !e.altKey) {
        // Single-key quick tool switches (when not typing)
        if (key === 'v') {
          setActiveTool('select');
        } else if (key === 't') {
          setActiveTool('text');
        } else if (key === 'h') {
          setActiveTool('highlight');
        } else if (key === 'w') {
          setActiveTool('whiteout');
        } else if (key === 'd') {
          setActiveTool('draw');
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    undo,
    redo,
    deleteSelectedElement,
    duplicateSelectedElement,
    setActiveTool,
    selectElement,
    setEditingElementId,
    setZoom,
  ]);

  // Ctrl + Wheel smooth zooming
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const delta = e.deltaY > 0 ? -0.1 : 0.1;
      setZoom(useEditorStore.getState().zoom + delta);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [scrollContainerRef, setZoom]);

  // Fit-width helper on initial mount and whenever UI scale changes so large Senior Mode sidebars never clip the page
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const el = scrollContainerRef.current;
      const state = useEditorStore.getState();
      const targetPage =
        state.pages.find((p) => p.id === state.activePageId) ?? state.pages[0];
      if (!el || !targetPage) return;
      const available = el.clientWidth - 96;
      if (available > 260) {
        const fitZoom = available / (targetPage.widthPt * PT_TO_PX);
        if (state.zoom > fitZoom || uiScale === 100) {
          setZoom(Math.min(1.05, Math.max(0.5, fitZoom)));
        }
      }
    }, 60);
    return () => window.clearTimeout(timer);
  }, [uiScale, scrollContainerRef, setZoom]);

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current += 1;
    const item = e.dataTransfer.items?.[0];
    if (item && item.type.startsWith('image/')) {
      setDragState('image');
    } else {
      setDragState('pdf');
    }
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    if (!e.dataTransfer.types.includes('Files')) return;
    e.preventDefault();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      setDragState('none');
    }
  }, []);

  const handleDrop = useCallback(
    async (e: React.DragEvent) => {
      e.preventDefault();
      dragDepthRef.current = 0;
      setDragState('none');

      const files = Array.from(e.dataTransfer.files);
      if (files.length === 0) return;

      const pdfFile = files.find(
        (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
      );
      if (pdfFile) {
        await openPdfFile(pdfFile, e.shiftKey);
        return;
      }

      const imageFile = files.find((f) => f.type.startsWith('image/'));
      if (imageFile) {
        const state = useEditorStore.getState();
        const targetPage =
          state.pages.find((p) => p.id === activePageId) ?? state.pages[0];
        if (!targetPage) return;
        try {
          const el = await createImageElementFromFile(
            imageFile,
            targetPage.widthPt,
            targetPage.heightPt
          );
          addElement(targetPage.id, el);
          pushToast(
            tf(state.uiPrefs.language, 'toastAddedImage', { name: imageFile.name }),
            'success'
          );
        } catch {
          pushToast(t(state.uiPrefs.language, 'toastDropImageError'), 'error');
        }
        return;
      }

      pushToast(t(useEditorStore.getState().uiPrefs.language, 'toastDropHint'), 'info');
    },
    [activePageId, addElement, pushToast]
  );

  return (
    <main
      ref={scrollContainerRef}
      dir="ltr"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={(e) => void handleDrop(e)}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget || e.target === stageInnerRef.current) {
          selectElement(activePageId, null);
        }
      }}
      className="relative flex-1 overflow-auto bg-slate-200/80 px-6 py-8"
      data-zoom={zoom}
    >
      <div
        ref={stageInnerRef}
        className="flex flex-col items-center gap-8 min-w-max pb-16"
      >
        {pages.map((page, idx) => (
          <PageView
            key={page.id}
            page={page}
            pageNumber={idx + 1}
            registerNode={registerPageNode}
          />
        ))}
      </div>

      {/* Full-stage Drag & Drop Overlay */}
      {dragState !== 'none' && (
        <div className="fixed inset-0 z-50 bg-blue-900/40 backdrop-blur-[2px] flex items-center justify-center pointer-events-none">
          <div className="bg-white rounded-2xl shadow-2xl border-2 border-dashed border-blue-500 px-10 py-8 flex flex-col items-center gap-3 text-center max-w-md">
            {dragState === 'image' ? (
              <>
                <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center">
                  <ImagePlus className="w-7 h-7" />
                </div>
                <h2 className="text-lg font-bold text-slate-900">
                  {t(lang, 'dropImageTitle')}
                </h2>
                <p className="text-xs text-slate-500">
                  {t(lang, 'dropImageDesc')}
                </p>
              </>
            ) : (
              <>
                <div className="w-14 h-14 rounded-2xl bg-blue-100 text-blue-600 flex items-center justify-center">
                  <FileUp className="w-7 h-7" />
                </div>
                <h2 className="text-lg font-bold text-slate-900">
                  {t(lang, 'dropPdfTitle')}
                </h2>
                <p className="text-xs text-slate-500">
                  {t(lang, 'dropPdfDescPrefix')}{' '}
                  <kbd className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-300 font-mono text-[10px]">
                    Shift
                  </kbd>{' '}
                  {t(lang, 'dropPdfDescSuffix')}
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </main>
  );
};
