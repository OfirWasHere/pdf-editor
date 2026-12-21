import React, { useEffect, useRef, useState } from 'react';
import { Copy, Plus, RotateCw, Trash2 } from 'lucide-react';
import { useEditorStore } from '../store/useEditorStore';
import type { PageModel } from '../types/editor';
import { renderSourcePageToCanvas } from '../pdf/pdfLoader';
import { formatUnitValue } from '../utils/units';
import { t } from '../utils/i18n';

interface ThumbnailItemProps {
  page: PageModel;
  index: number;
  isActive: boolean;
  onSelect: () => void;
  onDragStart: (index: number) => void;
  onDropOn: (index: number) => void;
}

const ThumbnailItem: React.FC<ThumbnailItemProps> = ({
  page,
  index,
  isActive,
  onSelect,
  onDragStart,
  onDropOn,
}) => {
  const unit = useEditorStore((s) => s.unit);
  const lang = useEditorStore((s) => s.uiPrefs.language);
  const rotatePage = useEditorStore((s) => s.rotatePage);
  const duplicatePage = useEditorStore((s) => s.duplicatePage);
  const deletePage = useEditorStore((s) => s.deletePage);
  const totalPages = useEditorStore((s) => s.pages.length);

  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [visible, setVisible] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) setVisible(true);
      },
      { rootMargin: '200px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  useEffect(() => {
    if (!visible || !page.source || !canvasRef.current) return;
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    const thumbScale = 112 / Math.max(page.widthPt, 1);
    void (async () => {
      try {
        const task = await renderSourcePageToCanvas(
          page.source!.sourcePdfId,
          page.source!.pageIndex,
          canvasRef.current!,
          thumbScale,
          page.rotation
        );
        if (cancelled) {
          task?.cancel();
          return;
        }
        renderTask = task;
        await task?.promise;
      } catch {
        // Ignore cancellation errors
      }
    })();

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [visible, page.source, page.rotation, page.widthPt]);

  const thumbWidth = 112;
  const thumbHeight = Math.min(200, Math.max(48, (page.heightPt / page.widthPt) * thumbWidth));
  const sourceDisplayWidthPt = page.source
    ? page.rotation === 90 || page.rotation === 270
      ? page.source.originalHeightPt
      : page.source.originalWidthPt
    : 0;
  const thumbCanvasWidth = page.source
    ? Math.max(16, (sourceDisplayWidthPt / Math.max(page.widthPt, 1)) * thumbWidth)
    : thumbWidth;

  return (
    <div
      ref={containerRef}
      draggable
      onDragStart={() => onDragStart(index)}
      onDragOver={(e) => {
        e.preventDefault();
        setIsDragOver(true);
      }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setIsDragOver(false);
        onDropOn(index);
      }}
      onClick={onSelect}
      className={`group relative flex flex-col items-center p-2 rounded-lg transition-all cursor-pointer ${
        isActive
          ? 'bg-blue-50 ring-2 ring-blue-500'
          : 'hover:bg-slate-100'
      } ${isDragOver ? 'border-t-2 border-blue-600' : ''}`}
    >
      {/* Thumbnail preview surface */}
      <div
        className="relative overflow-hidden rounded border border-slate-300 shadow-xs transition-transform"
        style={{
          width: thumbWidth,
          height: thumbHeight,
          backgroundColor: page.backgroundColor,
        }}
      >
        {page.source && (
          <canvas
            ref={canvasRef}
            className="block h-auto"
            style={{
              width: thumbCanvasWidth,
            }}
          />
        )}
        {/* Lightweight vector preview of user-added elements */}
        {page.elements.length > 0 && (
          <div className="absolute inset-0 pointer-events-none">
            {page.elements.slice(0, 12).map((el) => (
              <div
                key={el.id}
                className="absolute"
                style={{
                  left: `${(el.x / page.widthPt) * 100}%`,
                  top: `${(el.y / page.heightPt) * 100}%`,
                  width: `${Math.max(4, (el.width / page.widthPt) * 100)}%`,
                  height: `${Math.max(2, (el.height / page.heightPt) * 100)}%`,
                  backgroundColor:
                    el.type === 'text'
                      ? 'rgba(37, 99, 235, 0.22)'
                      : el.type === 'image'
                      ? 'rgba(16, 185, 129, 0.35)'
                      : el.type === 'shape' && el.shapeKind === 'highlight'
                      ? 'rgba(250, 204, 21, 0.5)'
                      : 'rgba(100, 116, 139, 0.25)',
                  borderRadius: 1,
                }}
              />
            ))}
          </div>
        )}

        {/* Quick hover toolbar */}
        <div
          className="absolute top-1 right-1 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity bg-slate-900/80 rounded p-0.5"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => rotatePage(page.id, 90)}
            title={t(lang, 'rotate90Title')}
            className="p-1 text-white hover:text-blue-300 cursor-pointer"
          >
            <RotateCw className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={() => duplicatePage(page.id)}
            title={t(lang, 'duplicatePageTitle')}
            className="p-1 text-white hover:text-blue-300 cursor-pointer"
          >
            <Copy className="w-3 h-3" />
          </button>
          {totalPages > 1 && (
            <button
              type="button"
              onClick={() => deletePage(page.id)}
              title={t(lang, 'deletePageTitle')}
              className="p-1 text-white hover:text-rose-400 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Page label & dimensions */}
      <div className="mt-1.5 flex items-center justify-between w-full px-1 text-[11px]">
        <span className={`font-semibold ${isActive ? 'text-blue-700' : 'text-slate-600'}`}>
          {index + 1}
        </span>
        <span className="text-[10px] text-slate-400">
          {formatUnitValue(page.widthPt, unit).replace(/\s\w+$/, '')}×
          {formatUnitValue(page.heightPt, unit)}
        </span>
      </div>
    </div>
  );
};

interface PageThumbnailsProps {
  onJumpToPage: (pageId: string) => void;
}

export const PageThumbnails: React.FC<PageThumbnailsProps> = ({ onJumpToPage }) => {
  const pages = useEditorStore((s) => s.pages);
  const activePageId = useEditorStore((s) => s.activePageId);
  const showThumbnails = useEditorStore((s) => s.showThumbnails);
  const addBlankPage = useEditorStore((s) => s.addBlankPage);
  const reorderPages = useEditorStore((s) => s.reorderPages);
  const lang = useEditorStore((s) => s.uiPrefs.language);

  const dragIndexRef = useRef<number | null>(null);

  if (!showThumbnails) return null;

  return (
    <aside className="w-44 max-w-[22vw] bg-slate-50 border-r border-slate-200 flex flex-col shrink-0 z-10">
      <div className="px-3 py-2 border-b border-slate-200 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          {t(lang, 'pages')} ({pages.length})
        </span>
        <button
          type="button"
          onClick={() => addBlankPage(activePageId)}
          title={t(lang, 'insertBlankPageTitle')}
          className="p-1 rounded hover:bg-slate-200 text-slate-600 hover:text-slate-900 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-2">
        {pages.map((page, index) => (
          <ThumbnailItem
            key={page.id}
            page={page}
            index={index}
            isActive={page.id === activePageId}
            onSelect={() => onJumpToPage(page.id)}
            onDragStart={(i) => {
              dragIndexRef.current = i;
            }}
            onDropOn={(targetIdx) => {
              if (dragIndexRef.current !== null && dragIndexRef.current !== targetIdx) {
                reorderPages(dragIndexRef.current, targetIdx);
              }
              dragIndexRef.current = null;
            }}
          />
        ))}
      </div>

      <div className="p-2 border-t border-slate-200">
        <button
          type="button"
          onClick={() => addBlankPage()}
          className="w-full py-1.5 px-2 rounded-md border border-dashed border-slate-300 hover:border-blue-400 hover:bg-blue-50/50 text-xs font-medium text-slate-600 hover:text-blue-700 flex items-center justify-center gap-1 transition-colors cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{t(lang, 'addPage')}</span>
        </button>
      </div>
    </aside>
  );
};
