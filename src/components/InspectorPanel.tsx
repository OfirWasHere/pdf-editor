import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Copy,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useEditorStore } from '../store/useEditorStore';
import { formatUnitValue, ptToUnit, unitToPt } from '../utils/units';
import { FONT_OPTIONS, ensureFontKeyLoaded } from '../utils/fonts';
import { elementTypeLabel, t, tf } from '../utils/i18n';
import type { FontFamilyKey, Unit } from '../types/editor';

export const InspectorPanel: React.FC = () => {
  const showInspector = useEditorStore((s) => s.showInspector);
  const pages = useEditorStore((s) => s.pages);
  const activePageId = useEditorStore((s) => s.activePageId);
  const selectedElementId = useEditorStore((s) => s.selectedElementId);
  const unit = useEditorStore((s) => s.unit);
  const setUnit = useEditorStore((s) => s.setUnit);
  const lang = useEditorStore((s) => s.uiPrefs.language);

  const updateElement = useEditorStore((s) => s.updateElement);
  const resizeTableGrid = useEditorStore((s) => s.resizeTableGrid);
  const deleteSelectedElement = useEditorStore((s) => s.deleteSelectedElement);
  const duplicateSelectedElement = useEditorStore((s) => s.duplicateSelectedElement);
  const reorderElementZ = useEditorStore((s) => s.reorderElementZ);

  const resizePage = useEditorStore((s) => s.resizePage);
  const resetPageSize = useEditorStore((s) => s.resetPageSize);
  const fitPageLengthToContent = useEditorStore((s) => s.fitPageLengthToContent);
  const setPageBackground = useEditorStore((s) => s.setPageBackground);
  const setPageMargins = useEditorStore((s) => s.setPageMargins);
  const setActivePageId = useEditorStore((s) => s.setActivePageId);
  const pushToast = useEditorStore((s) => s.pushToast);

  const [applyScope, setApplyScope] = useState<'single' | 'all'>('single');

  if (!showInspector) return null;

  const activePage = pages.find((p) => p.id === activePageId) ?? pages[0];
  if (!activePage) return null;

  const selectedEl = activePage.elements.find((e) => e.id === selectedElementId);

  const toDisp = (pt: number) =>
    unit === 'px' || unit === 'pt'
      ? Math.round(ptToUnit(pt, unit))
      : Math.round(ptToUnit(pt, unit) * 10) / 10;

  const origW = activePage.source?.originalWidthPt ?? activePage.originalWidthPt;
  const origH = activePage.source?.originalHeightPt ?? activePage.originalHeightPt;
  const isAll = applyScope === 'all';
  const nudgeAmt = unit === 'px' ? 100 : unit === 'mm' ? 50 : unit === 'in' ? 1 : 72;

  return (
    <aside className="w-64 max-w-[26vw] bg-white border-l border-slate-200 flex flex-col shrink-0 z-10 overflow-y-auto">
      <div className="px-3.5 py-2.5 border-b border-slate-200 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          {selectedEl
            ? tf(lang, 'elementProperties', { type: elementTypeLabel(lang, selectedEl.type) })
            : t(lang, 'pageSetup')}
        </span>
        <select
          value={unit}
          onChange={(e) => setUnit(e.target.value as Unit)}
          aria-label="Measurement unit"
          className="text-[11px] font-medium text-slate-600 bg-slate-100 rounded px-1.5 py-0.5 border border-slate-200"
        >
          <option value="px">px</option>
          <option value="mm">mm</option>
          <option value="in">in</option>
          <option value="pt">pt</option>
        </select>
      </div>

      {!selectedEl ? (
        <div className="p-3.5 space-y-4 text-xs">
          {/* Page Selector */}
          <section className="space-y-1.5">
            <h3 className="font-semibold text-slate-800">{t(lang, 'selectPage')}</h3>
            <select
              value={isAll ? '__all__' : activePage.id}
              onChange={(e) => {
                if (e.target.value === '__all__') {
                  setApplyScope('all');
                } else {
                  setApplyScope('single');
                  setActivePageId(e.target.value);
                }
              }}
              aria-label={t(lang, 'selectPage')}
              className="w-full h-8 px-2 border border-slate-200 rounded-md bg-white text-slate-800"
            >
              {pages.map((p, idx) => (
                <option key={p.id} value={p.id}>
                  {tf(lang, 'pageOption', { n: idx + 1 })} ({formatUnitValue(p.widthPt, unit)} ×{' '}
                  {formatUnitValue(p.heightPt, unit)})
                </option>
              ))}
              {pages.length > 1 && (
                <option value="__all__">{tf(lang, 'allPagesOption', { n: pages.length })}</option>
              )}
            </select>
          </section>

          {/* Page Dimensions */}
          <section className="space-y-2">
            <h3 className="font-semibold text-slate-800">{t(lang, 'pageDimensions')}</h3>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] text-slate-500">
                  {t(lang, 'width')} ({unit})
                </span>
                <input
                  type="number"
                  step={unit === 'in' ? 0.25 : unit === 'px' ? 10 : 5}
                  value={toDisp(activePage.widthPt)}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (v > 0) {
                      resizePage(
                        activePage.id,
                        unitToPt(v, unit),
                        activePage.heightPt,
                        isAll
                      );
                    }
                  }}
                  className="w-full h-8 px-2 border border-slate-200 rounded-md text-slate-900"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-blue-700">
                  {t(lang, 'length')} ({unit})
                </span>
                <input
                  type="number"
                  step={unit === 'in' ? 0.5 : unit === 'px' ? 20 : 10}
                  value={toDisp(activePage.heightPt)}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (v > 0) {
                      resizePage(
                        activePage.id,
                        activePage.widthPt,
                        unitToPt(v, unit),
                        isAll
                      );
                    }
                  }}
                  className="w-full h-8 px-2 border border-blue-300 bg-blue-50/30 rounded-md text-slate-900 font-medium"
                />
              </label>
            </div>

            {/* Quick Width & Length Adjustments */}
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <button
                type="button"
                onClick={() =>
                  resizePage(
                    activePage.id,
                    activePage.widthPt + unitToPt(nudgeAmt, unit),
                    activePage.heightPt,
                    isAll
                  )
                }
                className="py-1.5 px-1.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium cursor-pointer whitespace-nowrap"
              >
                {tf(lang, 'widerBtn', { n: nudgeAmt })}
              </button>
              <button
                type="button"
                onClick={() =>
                  resizePage(
                    activePage.id,
                    activePage.widthPt - unitToPt(nudgeAmt, unit),
                    activePage.heightPt,
                    isAll
                  )
                }
                className="py-1.5 px-1.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium cursor-pointer whitespace-nowrap"
              >
                {tf(lang, 'narrowerBtn', { n: nudgeAmt })}
              </button>
              <button
                type="button"
                onClick={() =>
                  resizePage(
                    activePage.id,
                    activePage.widthPt,
                    activePage.heightPt + unitToPt(nudgeAmt, unit),
                    isAll
                  )
                }
                className="py-1.5 px-1.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium cursor-pointer whitespace-nowrap"
              >
                {tf(lang, 'longerBtn', { n: nudgeAmt })}
              </button>
              <button
                type="button"
                onClick={() =>
                  resizePage(
                    activePage.id,
                    activePage.widthPt,
                    activePage.heightPt - unitToPt(nudgeAmt, unit),
                    isAll
                  )
                }
                className="py-1.5 px-1.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium cursor-pointer whitespace-nowrap"
              >
                {tf(lang, 'shorterBtn', { n: nudgeAmt })}
              </button>
            </div>

            {!isAll && (
              <button
                type="button"
                onClick={() => fitPageLengthToContent(activePage.id)}
                className="w-full py-1.5 px-2 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 font-medium flex items-center justify-center gap-1.5 cursor-pointer leading-snug"
              >
                <ArrowUpDown className="w-3.5 h-3.5 shrink-0" />
                <span>{t(lang, 'fitLengthToContent')}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                resetPageSize(activePage.id, isAll);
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
              className="w-full py-2 px-2.5 rounded-md border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-medium flex flex-col items-center justify-center gap-0.5 cursor-pointer leading-tight text-center"
            >
              <span className="inline-flex items-center gap-1.5">
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {isAll ? t(lang, 'returnAllToOriginal') : t(lang, 'returnToOriginal')}
                </span>
              </span>
              {!isAll && (
                <span className="text-[10px] opacity-80">
                  {formatUnitValue(origW, unit)} × {formatUnitValue(origH, unit)}
                </span>
              )}
            </button>
          </section>

          <hr className="border-slate-100" />

          {/* Background */}
          <section className="space-y-2">
            <h3 className="font-semibold text-slate-800">{t(lang, 'pageBackground')}</h3>
            <div className="flex items-center gap-2">
              <input
                type="color"
                value={activePage.backgroundColor}
                onChange={(e) => setPageBackground(activePage.id, e.target.value)}
                className="w-8 h-8 rounded border border-slate-200 cursor-pointer"
              />
              <div className="flex items-center gap-1">
                {['#ffffff', '#fffbeb', '#f8fafc', '#f0fdf4'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setPageBackground(activePage.id, c)}
                    className="w-5 h-5 rounded border border-slate-300 cursor-pointer"
                    style={{ backgroundColor: c }}
                    title={c}
                  />
                ))}
              </div>
            </div>
          </section>

          <hr className="border-slate-100" />

          {/* Margins */}
          <section className="space-y-2">
            <h3 className="font-semibold text-slate-800">
              {t(lang, 'margins')} ({unit})
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {(['top', 'bottom', 'left', 'right'] as const).map((side) => (
                <label key={side} className="space-y-0.5">
                  <span className="text-[11px] text-slate-500">
                    {side === 'top'
                      ? t(lang, 'marginTop')
                      : side === 'bottom'
                      ? t(lang, 'marginBottom')
                      : side === 'left'
                      ? t(lang, 'marginLeft')
                      : t(lang, 'marginRight')}
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={unit === 'in' ? 0.1 : 2}
                    value={toDisp(activePage.margins[side])}
                    onChange={(e) => {
                      const val = Math.max(0, Number(e.target.value));
                      setPageMargins(activePage.id, {
                        ...activePage.margins,
                        [side]: unitToPt(val, unit),
                      });
                    }}
                    className="w-full h-7 px-2 border border-slate-200 rounded-md text-slate-900"
                  />
                </label>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <div className="p-3.5 space-y-4 text-xs">
          {/* Position & Size */}
          <section className="space-y-2">
            <h3 className="font-semibold text-slate-800">
              {t(lang, 'positionAndSize')} ({unit})
            </h3>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['x', 'X'],
                  ['y', 'Y'],
                  ['width', t(lang, 'width')],
                  ['height', t(lang, 'height')],
                ] as const
              ).map(([field, label]) => (
                <label key={field} className="space-y-0.5">
                  <span className="text-[11px] text-slate-500">{label}</span>
                  <input
                    type="number"
                    step={unit === 'in' ? 0.1 : 2}
                    value={toDisp(selectedEl[field])}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (!Number.isNaN(val)) {
                        updateElement(
                          activePage.id,
                          selectedEl.id,
                          { [field]: unitToPt(val, unit) },
                          true
                        );
                      }
                    }}
                    className="w-full h-7 px-2 border border-slate-200 rounded-md text-slate-900"
                  />
                </label>
              ))}
            </div>
          </section>

          {/* Opacity & Rotation */}
          <section className="space-y-2">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800">{t(lang, 'opacity')}</span>
                <span className="text-slate-500">{Math.round(selectedEl.opacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={10}
                max={100}
                value={Math.round(selectedEl.opacity * 100)}
                onChange={(e) =>
                  updateElement(
                    activePage.id,
                    selectedEl.id,
                    { opacity: Number(e.target.value) / 100 },
                    false
                  )
                }
                className="w-full accent-blue-600"
              />
            </div>

            {selectedEl.type !== 'table' && (
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-slate-800">{t(lang, 'rotationDeg')}</span>
                <input
                  type="number"
                  min={-180}
                  max={180}
                  step={5}
                  value={Math.round(selectedEl.rotation ?? 0)}
                  onChange={(e) =>
                    updateElement(
                      activePage.id,
                      selectedEl.id,
                      { rotation: Number(e.target.value) || 0 },
                      true
                    )
                  }
                  className="w-20 h-7 px-2 border border-slate-200 rounded-md text-slate-900"
                />
              </div>
            )}
          </section>

          {/* Type-specific properties */}
          {selectedEl.type === 'text' && (
            <section
              data-format-control="true"
              className="space-y-2 pt-2 border-t border-slate-100"
            >
              <h3 className="font-semibold text-slate-800">{t(lang, 'textStyle')}</h3>
              <select
                value={
                  selectedEl.originalFontName
                    ? '__original__'
                    : selectedEl.fontFamily
                }
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '__original__') return;
                  const fk = val as FontFamilyKey;
                  ensureFontKeyLoaded(fk);
                  updateElement(
                    activePage.id,
                    selectedEl.id,
                    {
                      fontFamily: fk,
                      originalFontName: undefined,
                      originalCssFont: undefined,
                      styleModified: true,
                    },
                    true
                  );
                }}
                className="w-full h-8 px-2 border border-slate-200 rounded-md bg-white"
              >
                {selectedEl.originalFontName && (
                  <option value="__original__">
                    {tf(lang, 'fontOriginal', { name: selectedEl.originalFontName })}
                  </option>
                )}
                {FONT_OPTIONS.map((f) => (
                  <option key={f.key} value={f.key}>
                    {f.label}
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-0.5">
                  <span className="text-[11px] text-slate-500">{t(lang, 'sizePt')}</span>
                  <input
                    type="number"
                    min={6}
                    max={144}
                    value={selectedEl.fontSize}
                    onChange={(e) =>
                      updateElement(
                        activePage.id,
                        selectedEl.id,
                        { fontSize: Math.max(6, Number(e.target.value)) },
                        true
                      )
                    }
                    className="w-full h-7 px-2 border border-slate-200 rounded-md"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[11px] text-slate-500">{t(lang, 'lineHeight')}</span>
                  <input
                    type="number"
                    step={0.1}
                    min={0.9}
                    max={3}
                    value={selectedEl.lineHeight}
                    onChange={(e) =>
                      updateElement(
                        activePage.id,
                        selectedEl.id,
                        { lineHeight: Math.max(0.9, Number(e.target.value)) },
                        true
                      )
                    }
                    className="w-full h-7 px-2 border border-slate-200 rounded-md"
                  />
                </label>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <span className="text-slate-600">{t(lang, 'textColorLabel')}</span>
                  <input
                    type="color"
                    value={selectedEl.color}
                    onChange={(e) =>
                      updateElement(
                        activePage.id,
                        selectedEl.id,
                        { color: e.target.value },
                        true
                      )
                    }
                    className="w-6 h-6 rounded border border-slate-200 cursor-pointer"
                  />
                </label>

                <label className="flex items-center gap-1.5 cursor-pointer">
                  <span className="text-slate-600">{t(lang, 'boxFillLabel')}</span>
                  <input
                    type="color"
                    value={
                      selectedEl.backgroundColor === 'transparent'
                        ? '#ffffff'
                        : selectedEl.backgroundColor
                    }
                    onChange={(e) =>
                      updateElement(
                        activePage.id,
                        selectedEl.id,
                        { backgroundColor: e.target.value },
                        true
                      )
                    }
                    className="w-6 h-6 rounded border border-slate-200 cursor-pointer"
                  />
                  {selectedEl.backgroundColor !== 'transparent' && (
                    <button
                      type="button"
                      onClick={() =>
                        updateElement(
                          activePage.id,
                          selectedEl.id,
                          { backgroundColor: 'transparent' },
                          true
                        )
                      }
                      className="text-[10px] text-slate-500 underline cursor-pointer"
                    >
                      {t(lang, 'clear')}
                    </button>
                  )}
                </label>
              </div>
            </section>
          )}

          {selectedEl.type === 'shape' && (
            <section className="space-y-2 pt-2 border-t border-slate-100">
              <h3 className="font-semibold text-slate-800">{t(lang, 'appearance')}</h3>
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <span className="text-slate-600">{t(lang, 'fill')}</span>
                  <input
                    type="color"
                    value={
                      selectedEl.fillColor === 'transparent'
                        ? '#ffffff'
                        : selectedEl.fillColor
                    }
                    onChange={(e) =>
                      updateElement(
                        activePage.id,
                        selectedEl.id,
                        { fillColor: e.target.value },
                        true
                      )
                    }
                    className="w-6 h-6 rounded border border-slate-200 cursor-pointer"
                  />
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <span className="text-slate-600">{t(lang, 'stroke')}</span>
                  <input
                    type="color"
                    value={
                      selectedEl.strokeColor === 'transparent'
                        ? '#2563eb'
                        : selectedEl.strokeColor
                    }
                    onChange={(e) =>
                      updateElement(
                        activePage.id,
                        selectedEl.id,
                        { strokeColor: e.target.value, strokeWidth: Math.max(1, selectedEl.strokeWidth) },
                        true
                      )
                    }
                    className="w-6 h-6 rounded border border-slate-200 cursor-pointer"
                  />
                </label>
              </div>
              <label className="block space-y-0.5">
                <span className="text-[11px] text-slate-500">{t(lang, 'strokeWidthPt')}</span>
                <input
                  type="number"
                  min={0}
                  max={24}
                  value={selectedEl.strokeWidth}
                  onChange={(e) =>
                    updateElement(
                      activePage.id,
                      selectedEl.id,
                      { strokeWidth: Math.max(0, Number(e.target.value)) },
                      true
                    )
                  }
                  className="w-full h-7 px-2 border border-slate-200 rounded-md"
                />
              </label>
            </section>
          )}

          {selectedEl.type === 'drawing' && (
            <section className="space-y-2 pt-2 border-t border-slate-100">
              <h3 className="font-semibold text-slate-800">{t(lang, 'stroke')}</h3>
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <span className="text-slate-600">{t(lang, 'color')}</span>
                  <input
                    type="color"
                    value={selectedEl.strokeColor}
                    onChange={(e) =>
                      updateElement(
                        activePage.id,
                        selectedEl.id,
                        { strokeColor: e.target.value },
                        true
                      )
                    }
                    className="w-6 h-6 rounded border border-slate-200 cursor-pointer"
                  />
                </label>
                <label className="flex items-center gap-1.5">
                  <span className="text-slate-600">{t(lang, 'width')}</span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={selectedEl.strokeWidth}
                    onChange={(e) =>
                      updateElement(
                        activePage.id,
                        selectedEl.id,
                        { strokeWidth: Math.max(1, Number(e.target.value)) },
                        true
                      )
                    }
                    className="w-14 h-7 px-2 border border-slate-200 rounded-md"
                  />
                </label>
              </div>
            </section>
          )}

          {selectedEl.type === 'table' && (
            <section className="space-y-2.5 pt-2 border-t border-slate-100">
              <h3 className="font-semibold text-slate-800">{t(lang, 'tableLayout')}</h3>
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-0.5">
                  <span className="text-[11px] text-slate-500">{t(lang, 'rows')}</span>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={selectedEl.rows}
                    onChange={(e) =>
                      resizeTableGrid(
                        activePage.id,
                        selectedEl.id,
                        Number(e.target.value) || 1,
                        selectedEl.cols
                      )
                    }
                    className="w-full h-7 px-2 border border-slate-200 rounded-md"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[11px] text-slate-500">{t(lang, 'columns')}</span>
                  <input
                    type="number"
                    min={1}
                    max={10}
                    value={selectedEl.cols}
                    onChange={(e) =>
                      resizeTableGrid(
                        activePage.id,
                        selectedEl.id,
                        selectedEl.rows,
                        Number(e.target.value) || 1
                      )
                    }
                    className="w-full h-7 px-2 border border-slate-200 rounded-md"
                  />
                </label>
              </div>
              <label className="flex items-center justify-between cursor-pointer">
                <span className="text-slate-600">{t(lang, 'headerRow')}</span>
                <input
                  type="checkbox"
                  checked={selectedEl.headerRow}
                  onChange={(e) =>
                    updateElement(
                      activePage.id,
                      selectedEl.id,
                      { headerRow: e.target.checked },
                      true
                    )
                  }
                  className="accent-blue-600"
                />
              </label>
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <span className="text-slate-600">{t(lang, 'header')}</span>
                  <input
                    type="color"
                    value={selectedEl.headerBgColor}
                    onChange={(e) =>
                      updateElement(
                        activePage.id,
                        selectedEl.id,
                        { headerBgColor: e.target.value },
                        true
                      )
                    }
                    className="w-6 h-6 rounded border border-slate-200 cursor-pointer"
                  />
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <span className="text-slate-600">{t(lang, 'border')}</span>
                  <input
                    type="color"
                    value={selectedEl.borderColor}
                    onChange={(e) =>
                      updateElement(
                        activePage.id,
                        selectedEl.id,
                        { borderColor: e.target.value },
                        true
                      )
                    }
                    className="w-6 h-6 rounded border border-slate-200 cursor-pointer"
                  />
                </label>
              </div>
            </section>
          )}

          {/* Layering & Actions */}
          <section className="space-y-2 pt-2 border-t border-slate-100">
            <h3 className="font-semibold text-slate-800">{t(lang, 'layerAndActions')}</h3>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => reorderElementZ(activePage.id, selectedEl.id, 'up')}
                className="py-1.5 px-2 rounded-md border border-slate-200 hover:bg-slate-50 flex items-center justify-center gap-1 cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5" />
                <span>{t(lang, 'forward')}</span>
              </button>
              <button
                type="button"
                onClick={() => reorderElementZ(activePage.id, selectedEl.id, 'down')}
                className="py-1.5 px-2 rounded-md border border-slate-200 hover:bg-slate-50 flex items-center justify-center gap-1 cursor-pointer"
              >
                <ArrowDown className="w-3.5 h-3.5" />
                <span>{t(lang, 'backward')}</span>
              </button>
              <button
                type="button"
                onClick={duplicateSelectedElement}
                className="py-1.5 px-2 rounded-md border border-slate-200 hover:bg-slate-50 flex items-center justify-center gap-1 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{t(lang, 'duplicate')}</span>
              </button>
              <button
                type="button"
                onClick={deleteSelectedElement}
                className="py-1.5 px-2 rounded-md border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 flex items-center justify-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t(lang, 'delete')}</span>
              </button>
            </div>
          </section>
        </div>
      )}
    </aside>
  );
};
