import React from 'react';
import {
  CheckCircle2,
  Maximize,
  PanelLeft,
  PanelRight,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEditorStore } from '../store/useEditorStore';
import { formatUnitValue, PT_TO_PX } from '../utils/units';
import { t, tf } from '../utils/i18n';

interface StatusBarProps {
  scrollContainerRef: React.RefObject<HTMLDivElement | null>;
}

export const StatusBar: React.FC<StatusBarProps> = ({ scrollContainerRef }) => {
  const pages = useEditorStore((s) => s.pages);
  const activePageId = useEditorStore((s) => s.activePageId);
  const zoom = useEditorStore((s) => s.zoom);
  const setZoom = useEditorStore((s) => s.setZoom);
  const unit = useEditorStore((s) => s.unit);
  const showThumbnails = useEditorStore((s) => s.showThumbnails);
  const showInspector = useEditorStore((s) => s.showInspector);
  const toggleThumbnails = useEditorStore((s) => s.toggleThumbnails);
  const toggleInspector = useEditorStore((s) => s.toggleInspector);
  const setOptionsOpen = useEditorStore((s) => s.setOptionsOpen);
  const uiScale = useEditorStore((s) => s.uiPrefs.uiScale);
  const lang = useEditorStore((s) => s.uiPrefs.language);
  const alwaysShowLabels = useEditorStore((s) => s.uiPrefs.alwaysShowLabels);
  const lastSavedAt = useEditorStore((s) => s.lastSavedAt);

  const activeIdx = Math.max(
    0,
    pages.findIndex((p) => p.id === activePageId)
  );
  const activePage = pages[activeIdx] ?? pages[0];

  const handleFitWidth = () => {
    const el = scrollContainerRef.current;
    if (!el || !activePage) return;
    const available = el.clientWidth - 96;
    if (available > 200) {
      setZoom(available / (activePage.widthPt * PT_TO_PX));
    }
  };

  return (
    <footer className="min-h-8 py-1 bg-white border-t border-slate-200 px-3 flex items-center justify-between gap-2 flex-wrap text-[11px] text-slate-600 shrink-0 z-20">
      {/* Left: Panels & Page Info */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggleThumbnails}
          title={t(lang, 'togglePagesSidebar')}
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-slate-100 cursor-pointer ${
            showThumbnails ? 'text-blue-600' : 'text-slate-400'
          }`}
        >
          <PanelLeft className="w-3.5 h-3.5" />
          {alwaysShowLabels && <span>{t(lang, 'pages')}</span>}
        </button>

        <span className="font-medium text-slate-700">
          {tf(lang, 'pageOfTotal', { current: activeIdx + 1, total: pages.length })}
        </span>

        {activePage && (
          <span className="hidden sm:inline text-slate-400">
            • {formatUnitValue(activePage.widthPt, unit)} ×{' '}
            {formatUnitValue(activePage.heightPt, unit)}
          </span>
        )}

        {lastSavedAt && (
          <span className="hidden md:inline-flex items-center gap-1 text-emerald-600 font-medium ml-1">
            <CheckCircle2 className="w-3 h-3" />
            <span>{t(lang, 'savedLocally')}</span>
          </span>
        )}
      </div>

      {/* Center hint */}
      <div className="hidden xl:block text-slate-400">
        {t(lang, 'statusHint')}
      </div>

      {/* Right: UI Scale quick trigger, Zoom Controls & Inspector Toggle */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setOptionsOpen(true)}
          title={t(lang, 'optionsBtnTitle')}
          className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium cursor-pointer"
        >
          {tf(lang, 'uiScaleBadge', { n: uiScale })}
        </button>

        <button
          type="button"
          onClick={handleFitWidth}
          title={t(lang, 'fitWidthTitle')}
          className="px-1.5 py-0.5 rounded hover:bg-slate-100 text-slate-600 inline-flex items-center gap-1 cursor-pointer"
        >
          <Maximize className="w-3 h-3" />
          <span className={alwaysShowLabels ? 'inline' : 'hidden sm:inline'}>
            {t(lang, 'fit')}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setZoom(zoom - 0.1)}
          title={t(lang, 'zoomOutTitle')}
          className="p-1 rounded hover:bg-slate-100 cursor-pointer"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>

        <input
          type="range"
          min={25}
          max={250}
          step={5}
          value={Math.round(zoom * 100)}
          onChange={(e) => setZoom(Number(e.target.value) / 100)}
          aria-label="Zoom level"
          className="w-20 accent-blue-600"
        />

        <button
          type="button"
          onClick={() => setZoom(zoom + 0.1)}
          title={t(lang, 'zoomInTitle')}
          className="p-1 rounded hover:bg-slate-100 cursor-pointer"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => setZoom(1)}
          title={t(lang, 'resetZoomTitle')}
          className="w-10 text-right font-medium text-slate-700 hover:text-blue-600 cursor-pointer"
        >
          {Math.round(zoom * 100)}%
        </button>

        <div className="h-3.5 w-px bg-slate-200 mx-1" />

        <button
          type="button"
          onClick={toggleInspector}
          title={t(lang, 'togglePropertiesPanel')}
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-slate-100 cursor-pointer ${
            showInspector ? 'text-blue-600' : 'text-slate-400'
          }`}
        >
          <PanelRight className="w-3.5 h-3.5" />
          {alwaysShowLabels && <span>{t(lang, 'properties')}</span>}
        </button>
      </div>
    </footer>
  );
};
