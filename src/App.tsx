import React, { useCallback, useEffect, useRef, useState } from 'react';
import { History } from 'lucide-react';
import { TopBar } from './components/TopBar';
import { Ribbon } from './components/Ribbon';
import { PageThumbnails } from './components/PageThumbnails';
import { CanvasWorkspace } from './components/CanvasWorkspace';
import { InspectorPanel } from './components/InspectorPanel';
import { StatusBar } from './components/StatusBar';
import { ToastContainer } from './components/ToastContainer';
import { OptionsModal } from './components/OptionsModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import { SignatureModal } from './components/SignatureModal';
import { PageToolsModal } from './components/PageToolsModal';
import { FindReplaceBar } from './components/FindReplaceBar';
import { useEditorStore } from './store/useEditorStore';
import {
  clearAutoSaveSession,
  hydrateSessionSources,
  loadAutoSaveSession,
  saveAutoSaveSession,
  type SavedSessionPayload,
} from './utils/autoSave';
import { t, tf } from './utils/i18n';

export const App: React.FC = () => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const pageNodesRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const setActivePageId = useEditorStore((s) => s.setActivePageId);
  const uiPrefs = useEditorStore((s) => s.uiPrefs);
  const title = useEditorStore((s) => s.title);
  const pages = useEditorStore((s) => s.pages);
  const watermark = useEditorStore((s) => s.watermark);
  const pageNumbers = useEditorStore((s) => s.pageNumbers);
  const pastLen = useEditorStore((s) => s.past.length);
  const setLastSavedAt = useEditorStore((s) => s.setLastSavedAt);
  const applyRestoredSession = useEditorStore((s) => s.applyRestoredSession);
  const pushToast = useEditorStore((s) => s.pushToast);

  const [pendingSession, setPendingSession] = useState<SavedSessionPayload | null>(null);

  // Sync UI language direction, theme, scale & accessibility flags to <html>
  useEffect(() => {
    const root = document.documentElement;
    root.style.fontSize = `${(16 * uiPrefs.uiScale) / 100}px`;
    root.dataset.theme = uiPrefs.theme;
    root.dataset.highContrast = String(uiPrefs.highContrast);
    root.dataset.boldUi = String(uiPrefs.boldUiText);
    root.dir = uiPrefs.language === 'he' ? 'rtl' : 'ltr';
    root.lang = uiPrefs.language;
  }, [
    uiPrefs.language,
    uiPrefs.theme,
    uiPrefs.uiScale,
    uiPrefs.highContrast,
    uiPrefs.boldUiText,
  ]);

  // Check IndexedDB on startup for a previously auto-saved session
  useEffect(() => {
    void loadAutoSaveSession().then((saved) => {
      if (saved && saved.pages.length > 0) {
        setPendingSession(saved);
      }
    });
  }, []);

  // Debounced auto-save to IndexedDB whenever the user edits the document
  useEffect(() => {
    if (pastLen === 0 && !watermark.enabled && !pageNumbers.enabled) return;
    const timer = window.setTimeout(() => {
      void saveAutoSaveSession(title, pages, watermark, pageNumbers).then((ts) => {
        if (ts) setLastSavedAt(ts);
      });
    }, 1400);
    return () => window.clearTimeout(timer);
  }, [title, pages, watermark, pageNumbers, pastLen, setLastSavedAt]);

  const handleRestoreSession = async () => {
    if (!pendingSession) return;
    try {
      await hydrateSessionSources(pendingSession);
      applyRestoredSession(
        pendingSession.title,
        pendingSession.pages,
        pendingSession.watermark,
        pendingSession.pageNumbers
      );
      setPendingSession(null);
      pushToast(tf(uiPrefs.language, 'toastRestoredSession', { title: pendingSession.title }), 'success');
    } catch {
      pushToast(t(uiPrefs.language, 'toastRestoreFailed'), 'error');
      setPendingSession(null);
    }
  };

  const registerPageNode = useCallback((pageId: string, node: HTMLDivElement | null) => {
    if (node) {
      pageNodesRef.current.set(pageId, node);
    } else {
      pageNodesRef.current.delete(pageId);
    }
  }, []);

  const handleJumpToPage = useCallback(
    (pageId: string) => {
      setActivePageId(pageId);
      const node = pageNodesRef.current.get(pageId);
      node?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    },
    [setActivePageId]
  );

  const lang = uiPrefs.language;

  return (
    <div className="h-full w-full flex flex-col bg-slate-100 overflow-hidden">
      <TopBar />
      <Ribbon />

      {pendingSession && (
        <div className="bg-blue-50 border-b border-blue-200 px-4 py-1.5 flex items-center justify-between gap-2 text-xs text-blue-900 shrink-0 z-20">
          <span className="inline-flex items-center gap-2 font-medium">
            <History className="w-3.5 h-3.5 text-blue-600 shrink-0" />
            <span>
              {t(lang, 'restoreSession')}: <strong>{pendingSession.title}</strong> (
              {tf(lang, 'pagesShort', { n: pendingSession.pages.length })})
            </span>
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleRestoreSession()}
              className="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white font-semibold cursor-pointer"
            >
              {t(lang, 'restore')}
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingSession(null);
                void clearAutoSaveSession();
              }}
              className="px-2 py-1 rounded border border-blue-300 hover:bg-blue-100 text-blue-800 cursor-pointer"
            >
              {t(lang, 'dismiss')}
            </button>
          </div>
        </div>
      )}

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <PageThumbnails onJumpToPage={handleJumpToPage} />
        <CanvasWorkspace
          scrollContainerRef={scrollContainerRef}
          registerPageNode={registerPageNode}
        />
        <InspectorPanel />
      </div>

      <StatusBar scrollContainerRef={scrollContainerRef} />
      <FindReplaceBar onJumpToPage={handleJumpToPage} />
      <ToastContainer />
      <OptionsModal />
      <ShortcutsModal />
      <SignatureModal />
      <PageToolsModal />
    </div>
  );
};

export default App;
