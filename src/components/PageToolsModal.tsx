import React, { useEffect, useState } from 'react';
import { Download, Droplets, Hash, ImageDown, Scissors, X } from 'lucide-react';
import { useEditorStore } from '../store/useEditorStore';
import { exportCurrentDocument, exportPageAsPng } from '../utils/fileActions';
import { t, tf } from '../utils/i18n';

export const PageToolsModal: React.FC = () => {
  const open = useEditorStore((s) => s.pageToolsModalOpen);
  const setOpen = useEditorStore((s) => s.setPageToolsModalOpen);
  const pages = useEditorStore((s) => s.pages);
  const activePageId = useEditorStore((s) => s.activePageId);
  const watermark = useEditorStore((s) => s.watermark);
  const updateWatermark = useEditorStore((s) => s.updateWatermark);
  const pageNumbers = useEditorStore((s) => s.pageNumbers);
  const updatePageNumbers = useEditorStore((s) => s.updatePageNumbers);
  const pushToast = useEditorStore((s) => s.pushToast);
  const lang = useEditorStore((s) => s.uiPrefs.language);

  const [tab, setTab] = useState<'split' | 'watermark' | 'numbers'>('split');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setSelectedIds(pages.map((p) => p.id));
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, pages, setOpen]);

  if (!open) return null;

  const togglePage = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleExtractSelected = async () => {
    const subset = pages.filter((p) => selectedIds.includes(p.id));
    if (subset.length === 0) {
      pushToast(t(lang, 'toastSelectPageToExtract'), 'info');
      return;
    }
    await exportCurrentDocument(subset, `_extracted_${subset.length}p`);
    setOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t(lang, 'pageToolsModalTitle')}
        className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
      >
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <h2 className="text-base font-bold text-slate-900">
            {t(lang, 'pageToolsModalTitle')}
          </h2>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-lg">
            {(
              [
                ['split', t(lang, 'ptTabSplit'), Scissors],
                ['watermark', t(lang, 'ptTabWatermark'), Droplets],
                ['numbers', t(lang, 'ptTabNumbers'), Hash],
              ] as const
            ).map(([k, label, Icon]) => (
              <button
                key={k}
                type="button"
                onClick={() => setTab(k)}
                className={`py-1.5 px-2 rounded-md font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                  tab === k
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {tab === 'split' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-800">
                  {tf(lang, 'selectPagesToExtract', {
                    selected: selectedIds.length,
                    total: pages.length,
                  })}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedIds(pages.map((p) => p.id))}
                    className="text-blue-600 hover:underline cursor-pointer"
                  >
                    {t(lang, 'all')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedIds([])}
                    className="text-slate-500 hover:underline cursor-pointer"
                  >
                    {t(lang, 'none')}
                  </button>
                </div>
              </div>

              <div className="max-h-44 overflow-y-auto grid grid-cols-3 gap-1.5 p-2 rounded-lg border border-slate-200 bg-slate-50">
                {pages.map((p, idx) => {
                  const checked = selectedIds.includes(p.id);
                  return (
                    <label
                      key={p.id}
                      className={`flex items-center gap-1.5 px-2 py-1.5 rounded-md border cursor-pointer ${
                        checked
                          ? 'bg-blue-50 border-blue-400 text-blue-800 font-semibold'
                          : 'bg-white border-slate-200 text-slate-600'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => togglePage(p.id)}
                        className="accent-blue-600"
                      />
                      <span>{tf(lang, 'pageOption', { n: idx + 1 })}</span>
                    </label>
                  );
                })}
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => void handleExtractSelected()}
                  className="flex-1 py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{tf(lang, 'extractPagesBtn', { n: selectedIds.length })}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void exportPageAsPng(activePageId);
                    setOpen(false);
                  }}
                  className="py-2 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <ImageDown className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{t(lang, 'saveActivePagePngBtn')}</span>
                </button>
              </div>
            </div>
          )}

          {tab === 'watermark' && (
            <div className="space-y-3">
              <label className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 cursor-pointer">
                <span className="font-semibold text-slate-800">{t(lang, 'enableWatermark')}</span>
                <input
                  type="checkbox"
                  checked={watermark.enabled}
                  onChange={(e) => updateWatermark({ enabled: e.target.checked })}
                  className="w-4 h-4 accent-blue-600"
                />
              </label>

              <div className="space-y-1">
                <span className="text-slate-600 font-medium">{t(lang, 'watermarkText')}</span>
                <input
                  type="text"
                  dir="auto"
                  value={watermark.text}
                  onChange={(e) =>
                    updateWatermark({ text: e.target.value, enabled: true })
                  }
                  placeholder={t(lang, 'watermarkPlaceholder')}
                  className="w-full h-9 px-2.5 rounded-lg border border-slate-300 text-slate-900"
                />
                <div className="flex flex-wrap gap-1 pt-1">
                  {['DRAFT', 'CONFIDENTIAL', 'COPY', 'טיוטה', 'סודי'].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => updateWatermark({ text: preset, enabled: true })}
                      className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1">
                  <span className="text-slate-500">{t(lang, 'color')}</span>
                  <input
                    type="color"
                    value={watermark.color}
                    onChange={(e) => updateWatermark({ color: e.target.value })}
                    className="w-full h-8 rounded border border-slate-200 cursor-pointer"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">{t(lang, 'sizePt')}</span>
                  <input
                    type="number"
                    min={20}
                    max={140}
                    value={watermark.fontSize}
                    onChange={(e) =>
                      updateWatermark({ fontSize: Math.max(20, Number(e.target.value)) })
                    }
                    className="w-full h-8 px-2 rounded border border-slate-200"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">
                    {t(lang, 'opacity')} ({Math.round(watermark.opacity * 100)}%)
                  </span>
                  <input
                    type="range"
                    min={5}
                    max={55}
                    value={Math.round(watermark.opacity * 100)}
                    onChange={(e) =>
                      updateWatermark({ opacity: Number(e.target.value) / 100 })
                    }
                    className="w-full accent-blue-600 mt-1.5"
                  />
                </label>
              </div>
            </div>
          )}

          {tab === 'numbers' && (
            <div className="space-y-3">
              <label className="flex items-center justify-between p-2.5 rounded-lg border border-slate-200 cursor-pointer">
                <span className="font-semibold text-slate-800">
                  {t(lang, 'enablePageNumbers')}
                </span>
                <input
                  type="checkbox"
                  checked={pageNumbers.enabled}
                  onChange={(e) => updatePageNumbers({ enabled: e.target.checked })}
                  className="w-4 h-4 accent-blue-600"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-slate-500">{t(lang, 'formatLabel')}</span>
                  <select
                    value={pageNumbers.format}
                    onChange={(e) =>
                      updatePageNumbers({
                        format: e.target.value as typeof pageNumbers.format,
                        enabled: true,
                      })
                    }
                    className="w-full h-8 px-2 rounded border border-slate-200 bg-white"
                  >
                    <option value="page-of-total">Page 1 of {pages.length}</option>
                    <option value="number-only">1, 2, 3…</option>
                    <option value="hebrew">עמוד 1 מתוך {pages.length}</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-slate-500">{t(lang, 'positionLabel')}</span>
                  <select
                    value={pageNumbers.position}
                    onChange={(e) =>
                      updatePageNumbers({
                        position: e.target.value as typeof pageNumbers.position,
                        enabled: true,
                      })
                    }
                    className="w-full h-8 px-2 rounded border border-slate-200 bg-white"
                  >
                    <option value="bottom-center">{t(lang, 'posBottomCenter')}</option>
                    <option value="bottom-right">{t(lang, 'posBottomRight')}</option>
                    <option value="bottom-left">{t(lang, 'posBottomLeft')}</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-slate-500">{t(lang, 'fontSizePt')}</span>
                  <input
                    type="number"
                    min={8}
                    max={24}
                    value={pageNumbers.fontSize}
                    onChange={(e) =>
                      updatePageNumbers({ fontSize: Math.max(8, Number(e.target.value)) })
                    }
                    className="w-full h-8 px-2 rounded border border-slate-200"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-slate-500">{t(lang, 'color')}</span>
                  <input
                    type="color"
                    value={pageNumbers.color}
                    onChange={(e) => updatePageNumbers({ color: e.target.value })}
                    className="w-full h-8 rounded border border-slate-200 cursor-pointer"
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer"
          >
            {t(lang, 'done')}
          </button>
        </div>
      </div>
    </div>
  );
};
