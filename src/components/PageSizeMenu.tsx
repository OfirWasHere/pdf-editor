import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowUpDown,
  ChevronDown,
  Maximize2,
  RotateCcw,
} from 'lucide-react';
import { useEditorStore } from '../store/useEditorStore';
import { PAGE_PRESETS, type Unit } from '../types/editor';
import { formatUnitValue, ptToUnit, unitToPt } from '../utils/units';
import { t, tf } from '../utils/i18n';

interface PageSizeMenuProps {
  buttonLabel?: string;
  align?: 'left' | 'right';
}

const UNITS: Unit[] = ['px', 'mm', 'in', 'pt'];

function roundForUnit(val: number, unit: Unit): number {
  if (unit === 'px' || unit === 'pt') return Math.round(val);
  if (unit === 'mm') return Math.round(val * 10) / 10;
  return Math.round(val * 100) / 100;
}

function nudgeDelta(unit: Unit): number {
  switch (unit) {
    case 'px':
      return 100;
    case 'mm':
      return 25;
    case 'in':
      return 1;
    case 'pt':
      return 72;
  }
}

export const PageSizeMenu: React.FC<PageSizeMenuProps> = ({
  buttonLabel,
  align = 'left',
}) => {
  const pages = useEditorStore((s) => s.pages);
  const activePageId = useEditorStore((s) => s.activePageId);
  const unit = useEditorStore((s) => s.unit);
  const setUnit = useEditorStore((s) => s.setUnit);
  const lang = useEditorStore((s) => s.uiPrefs.language);
  const resizePage = useEditorStore((s) => s.resizePage);
  const resetPageSize = useEditorStore((s) => s.resetPageSize);
  const fitPageLengthToContent = useEditorStore((s) => s.fitPageLengthToContent);
  const pushToast = useEditorStore((s) => s.pushToast);

  const [open, setOpen] = useState(false);
  /** 'current' | 'all' | specific pageId */
  const [targetScope, setTargetScope] = useState<string>('current');
  const [widthInput, setWidthInput] = useState('');
  const [heightInput, setHeightInput] = useState('');

  const containerRef = useRef<HTMLDivElement>(null);

  const activePage = pages.find((p) => p.id === activePageId) ?? pages[0];
  const inspectedPage =
    targetScope === 'current' || targetScope === 'all'
      ? activePage
      : pages.find((p) => p.id === targetScope) ?? activePage;

  // Reset stale targetScope if a targeted page was deleted
  useEffect(() => {
    if (
      targetScope !== 'current' &&
      targetScope !== 'all' &&
      !pages.some((p) => p.id === targetScope)
    ) {
      setTargetScope('current');
    }
  }, [pages, targetScope]);

  // Sync numeric input text whenever popover opens, target changes, unit changes, or page resizes
  useEffect(() => {
    if (!inspectedPage) return;
    setWidthInput(String(roundForUnit(ptToUnit(inspectedPage.widthPt, unit), unit)));
    setHeightInput(String(roundForUnit(ptToUnit(inspectedPage.heightPt, unit), unit)));
  }, [open, inspectedPage?.id, inspectedPage?.widthPt, inspectedPage?.heightPt, unit]);

  // Close when clicking outside or pressing Escape
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  if (!inspectedPage) return null;

  const isAll = targetScope === 'all';
  const targetPageId = inspectedPage.id;
  const origW = inspectedPage.source?.originalWidthPt ?? inspectedPage.originalWidthPt;
  const origH = inspectedPage.source?.originalHeightPt ?? inspectedPage.originalHeightPt;
  const step = nudgeDelta(unit);

  const applyInputs = () => {
    const wVal = Number(widthInput);
    const hVal = Number(heightInput);
    if (!Number.isFinite(wVal) || !Number.isFinite(hVal) || wVal <= 0 || hVal <= 0) {
      pushToast(t(lang, 'toastInvalidDimensions'), 'error');
      return;
    }
    resizePage(targetPageId, unitToPt(wVal, unit), unitToPt(hVal, unit), isAll);
  };

  const nudge = (axis: 'width' | 'height', dir: 1 | -1) => {
    const deltaPt = unitToPt(step * dir, unit);
    const nextW = axis === 'width' ? inspectedPage.widthPt + deltaPt : inspectedPage.widthPt;
    const nextH = axis === 'height' ? inspectedPage.heightPt + deltaPt : inspectedPage.heightPt;
    resizePage(targetPageId, nextW, nextH, isAll);
  };

  const activeIdx = pages.findIndex((p) => p.id === activePage?.id);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
          open
            ? 'bg-blue-600 text-white shadow-sm'
            : 'text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200'
        }`}
        title={t(lang, 'pageSizeBtnTitle')}
      >
        <Maximize2 className="w-3.5 h-3.5" />
        <span>{buttonLabel ?? t(lang, 'pageSize')}</span>
        <span className="text-[10px] opacity-75 hidden xl:inline">
          ({roundForUnit(ptToUnit(inspectedPage.widthPt, unit), unit)}×
          {roundForUnit(ptToUnit(inspectedPage.heightPt, unit), unit)} {unit})
        </span>
        <ChevronDown className="w-3 h-3 opacity-80" />
      </button>

      {open && (
        <div
          className={`absolute ${
            align === 'right' ? 'right-0' : 'left-0'
          } top-full mt-1.5 w-80 max-w-[calc(100vw-2rem)] bg-white rounded-xl shadow-xl border border-slate-200 p-3.5 z-50 space-y-3 text-xs`}
        >
          {/* Header & Unit Toggle */}
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-900">{t(lang, 'pageSizeMenuTitle')}</span>
            <div className="inline-flex rounded-md bg-slate-100 p-0.5 border border-slate-200">
              {UNITS.map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setUnit(u)}
                  className={`px-1.5 py-0.5 rounded text-[11px] font-medium cursor-pointer transition-colors ${
                    unit === u
                      ? 'bg-white text-blue-700 shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>
          </div>

          {/* Page Selector */}
          <label className="block space-y-1">
            <span className="text-[11px] font-medium text-slate-500">{t(lang, 'targetPage')}</span>
            <select
              value={targetScope}
              onChange={(e) => setTargetScope(e.target.value)}
              aria-label={t(lang, 'targetPage')}
              className="w-full h-8 px-2 text-xs border border-slate-200 rounded-md bg-white text-slate-800 focus:outline-none focus:border-blue-500"
            >
              <option value="current">
                {tf(lang, 'currentPageOption', { n: Math.max(1, activeIdx + 1) })}
              </option>
              {pages.length > 1 && (
                <option value="all">{tf(lang, 'allPagesOption', { n: pages.length })}</option>
              )}
              {pages.map((p, i) => (
                <option key={p.id} value={p.id}>
                  {tf(lang, 'pageOption', { n: i + 1 })} — {formatUnitValue(p.widthPt, unit)} ×{' '}
                  {formatUnitValue(p.heightPt, unit)}
                </option>
              ))}
            </select>
          </label>

          {/* Width & Height Inputs */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              applyInputs();
            }}
            className="space-y-2"
          >
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="flex items-center justify-between text-[11px] text-slate-600">
                  <span className="font-medium">
                    {t(lang, 'width')} ({unit})
                  </span>
                </label>
                <input
                  type="number"
                  step={unit === 'in' ? 0.1 : unit === 'mm' ? 1 : 10}
                  min={1}
                  value={widthInput}
                  onChange={(e) => setWidthInput(e.target.value)}
                  onBlur={applyInputs}
                  aria-label={`Page width in ${unit}`}
                  className="w-full h-8 px-2 border border-slate-300 rounded-md text-slate-900 font-medium focus:outline-none focus:border-blue-500"
                />
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => nudge('width', -1)}
                    className="py-1 rounded bg-slate-100 hover:bg-slate-200 text-[10px] font-medium text-slate-700 cursor-pointer"
                  >
                    −{step} {unit}
                  </button>
                  <button
                    type="button"
                    onClick={() => nudge('width', 1)}
                    className="py-1 rounded bg-slate-100 hover:bg-slate-200 text-[10px] font-medium text-slate-700 cursor-pointer"
                  >
                    +{step} {unit}
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="flex items-center justify-between text-[11px] text-blue-700">
                  <span className="font-semibold">
                    {t(lang, 'heightLength')} ({unit})
                  </span>
                </label>
                <input
                  type="number"
                  step={unit === 'in' ? 0.1 : unit === 'mm' ? 1 : 10}
                  min={1}
                  value={heightInput}
                  onChange={(e) => setHeightInput(e.target.value)}
                  onBlur={applyInputs}
                  aria-label={`Page height in ${unit}`}
                  className="w-full h-8 px-2 border border-blue-300 bg-blue-50/30 rounded-md text-slate-900 font-medium focus:outline-none focus:border-blue-500"
                />
                <div className="grid grid-cols-2 gap-1">
                  <button
                    type="button"
                    onClick={() => nudge('height', -1)}
                    className="py-1 rounded bg-blue-50 hover:bg-blue-100 text-[10px] font-medium text-blue-700 cursor-pointer"
                  >
                    −{step} {unit}
                  </button>
                  <button
                    type="button"
                    onClick={() => nudge('height', 1)}
                    className="py-1 rounded bg-blue-50 hover:bg-blue-100 text-[10px] font-medium text-blue-700 cursor-pointer"
                  >
                    +{step} {unit}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 pt-0.5">
              <button
                type="submit"
                className="flex-1 py-1.5 px-2.5 rounded-md bg-blue-600 hover:bg-blue-500 text-white font-semibold cursor-pointer"
              >
                {t(lang, 'applyDimensions')}
              </button>
              <button
                type="button"
                onClick={() =>
                  resizePage(
                    targetPageId,
                    inspectedPage.heightPt,
                    inspectedPage.widthPt,
                    isAll
                  )
                }
                title={t(lang, 'swapTitle')}
                className="py-1.5 px-2 rounded-md border border-slate-200 hover:bg-slate-100 text-slate-700 inline-flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                <span>{t(lang, 'swap')}</span>
              </button>
            </div>
          </form>

          {/* Presets */}
          <div className="space-y-1 pt-2 border-t border-slate-100">
            <span className="text-[11px] font-medium text-slate-500">{t(lang, 'quickPresets')}</span>
            <div className="grid grid-cols-2 gap-1">
              {PAGE_PRESETS.slice(0, 6).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() =>
                    resizePage(targetPageId, preset.widthPt, preset.heightPt, isAll)
                  }
                  className="text-left px-2 py-1 rounded border border-slate-200 hover:border-blue-300 hover:bg-blue-50/60 transition-colors cursor-pointer"
                >
                  <div className="font-medium text-slate-800">{preset.label}</div>
                  <div className="text-[10px] text-slate-400">
                    {roundForUnit(ptToUnit(preset.widthPt, unit), unit)} ×{' '}
                    {roundForUnit(ptToUnit(preset.heightPt, unit), unit)} {unit}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Fit & Return to Original Size */}
          <div className="space-y-1.5 pt-2 border-t border-slate-100">
            {!isAll && (
              <button
                type="button"
                onClick={() => fitPageLengthToContent(targetPageId)}
                className="w-full py-1.5 px-2.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <ArrowUpDown className="w-3.5 h-3.5 text-blue-600" />
                <span>{t(lang, 'fitLengthToContent')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                resetPageSize(targetPageId, isAll);
                pushToast(
                  isAll
                    ? tf(lang, 'toastReturnedAllOriginal', { n: pages.length })
                    : tf(lang, 'toastReturnedOneOriginal', {
                        w: formatUnitValue(origW, unit),
                        h: formatUnitValue(origH, unit),
                      }),
                  'success'
                );
              }}
              className="w-full py-1.5 px-2.5 rounded-md border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-medium flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>
                {isAll
                  ? t(lang, 'returnAllPagesToOriginal')
                  : tf(lang, 'returnToOriginalWithDims', {
                      w: formatUnitValue(origW, unit),
                      h: formatUnitValue(origH, unit),
                    })}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
