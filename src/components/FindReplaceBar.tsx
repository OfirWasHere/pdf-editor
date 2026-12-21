import React, { useEffect, useState } from 'react';
import { ChevronDown, ChevronUp, Replace, Search, X } from 'lucide-react';
import { useEditorStore } from '../store/useEditorStore';
import { extractPageTextBlocks } from '../pdf/pdfLoader';
import type { DetectedTextBlock } from '../types/editor';
import { t, tf } from '../utils/i18n';

interface SearchMatch {
  pageId: string;
  pageNumber: number;
  x: number;
  y: number;
  width: number;
  height: number;
  elementId?: string;
  block?: DetectedTextBlock;
}

interface FindReplaceBarProps {
  onJumpToPage: (pageId: string) => void;
}

export const FindReplaceBar: React.FC<FindReplaceBarProps> = ({ onJumpToPage }) => {
  const open = useEditorStore((s) => s.findBarOpen);
  const setOpen = useEditorStore((s) => s.setFindBarOpen);
  const query = useEditorStore((s) => s.searchQuery);
  const setQuery = useEditorStore((s) => s.setSearchQuery);
  const pages = useEditorStore((s) => s.pages);
  const setActiveSearchHighlight = useEditorStore((s) => s.setActiveSearchHighlight);
  const updateElement = useEditorStore((s) => s.updateElement);
  const replacePdfTextBlock = useEditorStore((s) => s.replacePdfTextBlock);
  const pushToast = useEditorStore((s) => s.pushToast);
  const lang = useEditorStore((s) => s.uiPrefs.language);

  const [replaceText, setReplaceText] = useState('');
  const [matches, setMatches] = useState<SearchMatch[]>([]);
  const [activeIdx, setActiveIdx] = useState(0);

  // Search across all pages (both user text elements AND imported PDF text blocks)
  useEffect(() => {
    if (!open || !query.trim()) {
      setMatches([]);
      setActiveIdx(0);
      setActiveSearchHighlight(null);
      return;
    }

    let cancelled = false;
    const q = query.toLowerCase();

    void (async () => {
      const found: SearchMatch[] = [];
      for (let i = 0; i < pages.length; i += 1) {
        const p = pages[i];
        // 1. User text elements
        for (const el of p.elements) {
          if (el.type === 'text' && el.text.toLowerCase().includes(q)) {
            found.push({
              pageId: p.id,
              pageNumber: i + 1,
              x: el.x,
              y: el.y,
              width: el.width,
              height: el.height,
              elementId: el.id,
            });
          }
        }
        // 2. Imported PDF unreplaced blocks
        if (p.source) {
          const blocks = await extractPageTextBlocks(
            p.source.sourcePdfId,
            p.source.pageIndex,
            p.rotation
          );
          for (const b of blocks) {
            if (p.replacedBlockIds.includes(b.id)) continue;
            if (b.text.toLowerCase().includes(q)) {
              found.push({
                pageId: p.id,
                pageNumber: i + 1,
                x: b.x,
                y: b.y,
                width: b.width,
                height: b.height,
                block: b,
              });
            }
          }
        }
      }

      if (cancelled) return;
      setMatches(found);
      setActiveIdx(0);
      if (found[0]) {
        const m = found[0];
        setActiveSearchHighlight({
          pageId: m.pageId,
          x: m.x,
          y: m.y,
          width: m.width,
          height: m.height,
        });
        onJumpToPage(m.pageId);
      } else {
        setActiveSearchHighlight(null);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, query, pages, setActiveSearchHighlight, onJumpToPage]);

  if (!open) return null;

  const focusMatch = (nextIdx: number) => {
    if (matches.length === 0) return;
    const safeIdx = ((nextIdx % matches.length) + matches.length) % matches.length;
    setActiveIdx(safeIdx);
    const m = matches[safeIdx];
    setActiveSearchHighlight({
      pageId: m.pageId,
      x: m.x,
      y: m.y,
      width: m.width,
      height: m.height,
    });
    onJumpToPage(m.pageId);
  };

  const replaceSingle = (m: SearchMatch) => {
    if (!query.trim()) return;
    const re = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');

    if (m.elementId) {
      const page = useEditorStore.getState().pages.find((p) => p.id === m.pageId);
      const el = page?.elements.find((e) => e.id === m.elementId);
      if (el?.type === 'text') {
        updateElement(
          m.pageId,
          m.elementId,
          { text: el.text.replace(re, replaceText), richHtml: undefined, styleModified: true },
          true
        );
      }
    } else if (m.block) {
      replacePdfTextBlock(m.pageId, {
        ...m.block,
        text: m.block.text.replace(re, replaceText),
      });
    }
  };

  const handleReplaceCurrent = () => {
    const m = matches[activeIdx];
    if (!m) return;
    replaceSingle(m);
    pushToast(t(lang, 'toastReplacedMatch'), 'success');
  };

  const handleReplaceAll = () => {
    if (matches.length === 0 || !query.trim()) return;
    const count = matches.length;
    for (const m of matches) {
      replaceSingle(m);
    }
    pushToast(tf(lang, 'toastReplacedCount', { n: count }), 'success');
  };

  return (
    <div className="fixed top-28 right-6 z-40 w-80 max-w-[calc(100vw-2rem)] bg-white rounded-xl shadow-xl border border-slate-200 p-3 space-y-2 text-xs">
      <div className="flex items-center gap-1.5">
        <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <input
          autoFocus
          type="text"
          dir="auto"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') focusMatch(e.shiftKey ? activeIdx - 1 : activeIdx + 1);
            if (e.key === 'Escape') setOpen(false);
          }}
          placeholder={t(lang, 'findPlaceholder')}
          className="flex-1 h-7 px-2 border border-slate-200 rounded-md text-slate-900 outline-none focus:border-blue-500"
        />
        <span className="text-[11px] text-slate-500 w-12 text-center shrink-0">
          {matches.length > 0 ? `${activeIdx + 1}/${matches.length}` : '0/0'}
        </span>
        <button
          type="button"
          onClick={() => focusMatch(activeIdx - 1)}
          disabled={matches.length === 0}
          className="p-1 rounded hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
          title={t(lang, 'previousMatchTitle')}
        >
          <ChevronUp className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => focusMatch(activeIdx + 1)}
          disabled={matches.length === 0}
          className="p-1 rounded hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
          title={t(lang, 'nextMatchTitle')}
        >
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="p-1 rounded hover:bg-slate-100 text-slate-500 cursor-pointer"
          title={t(lang, 'closeFindTitle')}
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex items-center gap-1.5">
        <Replace className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <input
          type="text"
          dir="auto"
          value={replaceText}
          onChange={(e) => setReplaceText(e.target.value)}
          placeholder={t(lang, 'replacePlaceholder')}
          className="flex-1 h-7 px-2 border border-slate-200 rounded-md text-slate-900 outline-none focus:border-blue-500"
        />
        <button
          type="button"
          onClick={handleReplaceCurrent}
          disabled={matches.length === 0}
          className="px-2 py-1 rounded bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white font-medium cursor-pointer"
        >
          {t(lang, 'replaceBtn')}
        </button>
        <button
          type="button"
          onClick={handleReplaceAll}
          disabled={matches.length === 0}
          className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-slate-700 font-medium cursor-pointer"
        >
          {t(lang, 'all')}
        </button>
      </div>
    </div>
  );
};
