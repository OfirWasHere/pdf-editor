import React from 'react';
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
import type { FontFamilyKey, Unit } from '../types/editor';

export const InspectorPanel: React.FC = () => {
  const showInspector = useEditorStore((s) => s.showInspector);
  const pages = useEditorStore((s) => s.pages);
  const activePageId = useEditorStore((s) => s.activePageId);
  const selectedElementId = useEditorStore((s) => s.selectedElementId);
  const unit = useEditorStore((s) => s.unit);
  const setUnit = useEditorStore((s) => s.setUnit);

  const updateElement = useEditorStore((s) => s.updateElement);
  const deleteSelectedElement = useEditorStore((s) => s.deleteSelectedElement);
  const duplicateSelectedElement = useEditorStore((s) => s.duplicateSelectedElement);
  const reorderElementZ = useEditorStore((s) => s.reorderElementZ);

  const resizePage = useEditorStore((s) => s.resizePage);
  const fitPageLengthToContent = useEditorStore((s) => s.fitPageLengthToContent);
  const setPageBackground = useEditorStore((s) => s.setPageBackground);
  const setPageMargins = useEditorStore((s) => s.setPageMargins);

  if (!showInspector) return null;

  const activePage = pages.find((p) => p.id === activePageId) ?? pages[0];
  if (!activePage) return null;

  const selectedEl = activePage.elements.find((e) => e.id === selectedElementId);

  const toDisp = (pt: number) => Math.round(ptToUnit(pt, unit) * 10) / 10;

  return (
    <aside className="w-64 bg-white border-l border-slate-200 flex flex-col shrink-0 z-10 overflow-y-auto">
      <div className="px-3.5 py-2.5 border-b border-slate-200 flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
          {selectedEl ? `${selectedEl.type} Properties` : 'Page Setup'}
        </span>
        <select
          value={unit}
          onChange={(e) => setUnit(e.target.value as Unit)}
          aria-label="Measurement unit"
          className="text-[11px] font-medium text-slate-600 bg-slate-100 rounded px-1.5 py-0.5 border border-slate-200"
        >
          <option value="mm">mm</option>
          <option value="in">in</option>
          <option value="pt">pt</option>
        </select>
      </div>

      {!selectedEl ? (
        <div className="p-3.5 space-y-4 text-xs">
          {/* Page Dimensions */}
          <section className="space-y-2">
            <h3 className="font-semibold text-slate-800">Page Dimensions</h3>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] text-slate-500">Width ({unit})</span>
                <input
                  type="number"
                  step={unit === 'in' ? 0.25 : 5}
                  value={toDisp(activePage.widthPt)}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (v > 0) {
                      resizePage(activePage.id, unitToPt(v, unit), activePage.heightPt);
                    }
                  }}
                  className="w-full h-8 px-2 border border-slate-200 rounded-md text-slate-900"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[11px] font-medium text-blue-700">
                  Length ({unit})
                </span>
                <input
                  type="number"
                  step={unit === 'in' ? 0.5 : 10}
                  value={toDisp(activePage.heightPt)}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (v > 0) {
                      resizePage(activePage.id, activePage.widthPt, unitToPt(v, unit));
                    }
                  }}
                  className="w-full h-8 px-2 border border-blue-300 bg-blue-50/30 rounded-md text-slate-900 font-medium"
                />
              </label>
            </div>

            {/* Quick Length Adjustments */}
            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <button
                type="button"
                onClick={() =>
                  resizePage(
                    activePage.id,
                    activePage.widthPt,
                    activePage.heightPt + unitToPt(50, 'mm')
                  )
                }
                className="py-1.5 px-2 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium cursor-pointer"
              >
                +50 mm Longer
              </button>
              <button
                type="button"
                onClick={() =>
                  resizePage(
                    activePage.id,
                    activePage.widthPt,
                    activePage.heightPt - unitToPt(50, 'mm')
                  )
                }
                className="py-1.5 px-2 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium cursor-pointer"
              >
                −50 mm Shorter
              </button>
            </div>

            <button
              type="button"
              onClick={() => fitPageLengthToContent(activePage.id)}
              className="w-full py-1.5 px-2 rounded-md bg-blue-50 hover:bg-blue-100 text-blue-700 font-medium flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowUpDown className="w-3.5 h-3.5" />
              <span>Fit Page Length to Content</span>
            </button>

            {pages.length > 1 && (
              <button
                type="button"
                onClick={() =>
                  resizePage(activePage.id, activePage.widthPt, activePage.heightPt, true)
                }
                className="w-full py-1.5 px-2 rounded-md border border-slate-200 hover:bg-slate-50 text-slate-700 font-medium cursor-pointer"
              >
                Apply Size to All {pages.length} Pages
              </button>
            )}

            {activePage.source && (
              <button
                type="button"
                onClick={() =>
                  resizePage(
                    activePage.id,
                    activePage.source!.originalWidthPt,
                    activePage.source!.originalHeightPt
                  )
                }
                className="w-full py-1.5 px-2 rounded-md border border-slate-200 hover:bg-slate-50 text-slate-600 flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>
                  Reset PDF Size ({formatUnitValue(activePage.source.originalWidthPt, unit)} ×{' '}
                  {formatUnitValue(activePage.source.originalHeightPt, unit)})
                </span>
              </button>
            )}
          </section>

          <hr className="border-slate-100" />

          {/* Background */}
          <section className="space-y-2">
            <h3 className="font-semibold text-slate-800">Page Background</h3>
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
            <h3 className="font-semibold text-slate-800">Margins ({unit})</h3>
            <div className="grid grid-cols-2 gap-2">
              {(['top', 'bottom', 'left', 'right'] as const).map((side) => (
                <label key={side} className="space-y-0.5">
                  <span className="text-[11px] text-slate-500 capitalize">{side}</span>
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
            <h3 className="font-semibold text-slate-800">Position &amp; Size ({unit})</h3>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['x', 'X'],
                  ['y', 'Y'],
                  ['width', 'Width'],
                  ['height', 'Height'],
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

          {/* Opacity */}
          <section className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-slate-800">Opacity</span>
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
          </section>

          {/* Type-specific properties */}
          {selectedEl.type === 'text' && (
            <section className="space-y-2 pt-2 border-t border-slate-100">
              <h3 className="font-semibold text-slate-800">Text Style</h3>
              <select
                value={selectedEl.fontFamily}
                onChange={(e) =>
                  updateElement(
                    activePage.id,
                    selectedEl.id,
                    { fontFamily: e.target.value as FontFamilyKey },
                    true
                  )
                }
                className="w-full h-8 px-2 border border-slate-200 rounded-md bg-white"
              >
                <option value="helvetica">Sans (Helvetica)</option>
                <option value="times">Serif (Times)</option>
                <option value="courier">Mono (Courier)</option>
              </select>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-0.5">
                  <span className="text-[11px] text-slate-500">Size (pt)</span>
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
                  <span className="text-[11px] text-slate-500">Line Height</span>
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
                  <span className="text-slate-600">Text</span>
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
                  <span className="text-slate-600">Box Fill</span>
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
                      Clear
                    </button>
                  )}
                </label>
              </div>
            </section>
          )}

          {selectedEl.type === 'shape' && (
            <section className="space-y-2 pt-2 border-t border-slate-100">
              <h3 className="font-semibold text-slate-800">Appearance</h3>
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <span className="text-slate-600">Fill</span>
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
                  <span className="text-slate-600">Stroke</span>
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
                <span className="text-[11px] text-slate-500">Stroke Width (pt)</span>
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
              <h3 className="font-semibold text-slate-800">Stroke</h3>
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <span className="text-slate-600">Color</span>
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
                  <span className="text-slate-600">Width</span>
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

          {/* Layering & Actions */}
          <section className="space-y-2 pt-2 border-t border-slate-100">
            <h3 className="font-semibold text-slate-800">Layer &amp; Actions</h3>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => reorderElementZ(activePage.id, selectedEl.id, 'up')}
                className="py-1.5 px-2 rounded-md border border-slate-200 hover:bg-slate-50 flex items-center justify-center gap-1 cursor-pointer"
              >
                <ArrowUp className="w-3.5 h-3.5" />
                <span>Forward</span>
              </button>
              <button
                type="button"
                onClick={() => reorderElementZ(activePage.id, selectedEl.id, 'down')}
                className="py-1.5 px-2 rounded-md border border-slate-200 hover:bg-slate-50 flex items-center justify-center gap-1 cursor-pointer"
              >
                <ArrowDown className="w-3.5 h-3.5" />
                <span>Backward</span>
              </button>
              <button
                type="button"
                onClick={duplicateSelectedElement}
                className="py-1.5 px-2 rounded-md border border-slate-200 hover:bg-slate-50 flex items-center justify-center gap-1 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Duplicate</span>
              </button>
              <button
                type="button"
                onClick={deleteSelectedElement}
                className="py-1.5 px-2 rounded-md border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 flex items-center justify-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete</span>
              </button>
            </div>
          </section>
        </div>
      )}
    </aside>
  );
};
