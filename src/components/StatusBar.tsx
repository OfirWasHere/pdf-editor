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
import { t } from '../utils/i18n';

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
          title="Toggle Pages sidebar"
          className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-slate-100 cursor-pointer ${
            showThumbnails ? 'text-blue-600' : 'text-slate-400'
          }`}
        >
          <PanelLeft className="w-3.5 h-3.5" />
          {alwaysShowLabels && <span>{t(lang, 'pages')}</span>}
        </button>

        <span className="font-medium text-slate-700">
          Page {activeIdx + 1} of {pages.length}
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
        Drag &amp; drop any PDF or image anywhere • Ctrl+S to Save PDF • Ctrl+Wheel to Zoom
      </div>

      {/* Right: UI Scale quick trigger, Zoom Controls & Inspector Toggle */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => setOptionsOpen(true)}
          title="Open Display & Accessibility Options"
          className="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium cursor-pointer"
        >
          UI {uiScale}%
        </button>

        <button
          type="button"
          onClick={handleFitWidth}
          title="Fit page width"
          className="px-1.5 py-0.5 rounded hover:bg-slate-100 text-slate-600 inline-flex items-center gap-1 cursor-pointer"
        >
          <Maximize className="w-3 h-3" />
          <span className={alwaysShowLabels ? 'inline' : 'hidden sm:inline'}>Fit</span>
        </button>

        <button
          type="button"
          onClick={() => setZoom(zoom - 0.1)}
          title="Zoom out"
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
          title="Zoom in"
          className="p-1 rounded hover:bg-slate-100 cursor-pointer"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => setZoom(1)}
          title="Reset zoom to 100%"
          className="w-10 text-right font-medium text-slate-700 hover:text-blue-600 cursor-pointer"
        >
          {Math.round(zoom * 100)}%
        </button>

        <div className="h-3.5 w-px bg-slate-200 mx-1" />

        <button
          type="button"
          onClick={toggleInspector}
          title="Toggle Properties panel"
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
