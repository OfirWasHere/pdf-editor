import React, { useCallback, useRef } from 'react';
import { TopBar } from './components/TopBar';
import { Ribbon } from './components/Ribbon';
import { PageThumbnails } from './components/PageThumbnails';
import { CanvasWorkspace } from './components/CanvasWorkspace';
import { InspectorPanel } from './components/InspectorPanel';
import { StatusBar } from './components/StatusBar';
import { ToastContainer } from './components/ToastContainer';
import { useEditorStore } from './store/useEditorStore';

export const App: React.FC = () => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const pageNodesRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const setActivePageId = useEditorStore((s) => s.setActivePageId);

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

  return (
    <div className="h-full w-full flex flex-col bg-slate-100 overflow-hidden">
      <TopBar />
      <Ribbon />

      <div className="flex-1 flex min-h-0 overflow-hidden">
        <PageThumbnails onJumpToPage={handleJumpToPage} />
        <CanvasWorkspace
          scrollContainerRef={scrollContainerRef}
          registerPageNode={registerPageNode}
        />
        <InspectorPanel />
      </div>

      <StatusBar scrollContainerRef={scrollContainerRef} />
      <ToastContainer />
    </div>
  );
};

export default App;
