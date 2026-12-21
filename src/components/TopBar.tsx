import React, { useRef } from 'react';
import {
  Download,
  FilePlus2,
  FolderOpen,
  Layers,
  Loader2,
  Redo2,
  Undo2,
  FileText,
} from 'lucide-react';
import { useEditorStore } from '../store/useEditorStore';
import { exportCurrentDocument, openPdfFile } from '../utils/fileActions';

export const TopBar: React.FC = () => {
  const title = useEditorStore((s) => s.title);
  const setTitle = useEditorStore((s) => s.setTitle);
  const newBlankDocument = useEditorStore((s) => s.newBlankDocument);
  const undo = useEditorStore((s) => s.undo);
  const redo = useEditorStore((s) => s.redo);
  const canUndo = useEditorStore((s) => s.past.length > 0);
  const canRedo = useEditorStore((s) => s.future.length > 0);
  const isExporting = useEditorStore((s) => s.isExporting);
  const isLoadingPdf = useEditorStore((s) => s.isLoadingPdf);

  const openInputRef = useRef<HTMLInputElement>(null);
  const mergeInputRef = useRef<HTMLInputElement>(null);

  const onFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>,
    append: boolean
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    await openPdfFile(file, append);
  };

  return (
    <header className="h-12 bg-slate-900 text-white px-3 flex items-center justify-between gap-3 border-b border-slate-800 shrink-0 z-30">
      {/* Left: Brand & Editable Document Title */}
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex items-center gap-2 pr-2 border-r border-slate-700/80">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 flex items-center justify-center shadow-sm">
            <FileText className="w-4 h-4 text-white" />
          </div>
          <span className="font-semibold text-sm tracking-tight hidden sm:inline">
            PDF Studio
          </span>
        </div>

        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-label="Document title"
          className="bg-transparent hover:bg-slate-800 focus:bg-slate-800 text-sm font-medium text-slate-100 px-2 py-1 rounded-md outline-none focus:ring-1 focus:ring-blue-400 w-40 sm:w-64 truncate transition-colors"
          placeholder="Untitled Document"
        />

        {isLoadingPdf && (
          <span className="inline-flex items-center gap-1.5 text-xs text-blue-300">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Loading PDF…
          </span>
        )}
      </div>

      {/* Center: Quick File & History Actions */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => newBlankDocument('a4')}
          title="New Blank Document"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
        >
          <FilePlus2 className="w-3.5 h-3.5" />
          <span className="hidden md:inline">New</span>
        </button>

        <button
          type="button"
          onClick={() => openInputRef.current?.click()}
          title="Open PDF (or drag & drop anywhere)"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5 text-amber-400" />
          <span className="hidden sm:inline">Open PDF</span>
        </button>

        <button
          type="button"
          onClick={() => mergeInputRef.current?.click()}
          title="Append / Merge another PDF"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
        >
          <Layers className="w-3.5 h-3.5 text-sky-400" />
          <span className="hidden lg:inline">Merge PDF</span>
        </button>

        <div className="h-4 w-px bg-slate-700 mx-1" />

        <button
          type="button"
          onClick={undo}
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
          className="p-1.5 rounded-md text-slate-200 hover:bg-slate-800 disabled:opacity-35 disabled:hover:bg-transparent transition-colors cursor-pointer disabled:cursor-default"
        >
          <Undo2 className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={redo}
          disabled={!canRedo}
          title="Redo (Ctrl+Y)"
          className="p-1.5 rounded-md text-slate-200 hover:bg-slate-800 disabled:opacity-35 disabled:hover:bg-transparent transition-colors cursor-pointer disabled:cursor-default"
        >
          <Redo2 className="w-4 h-4" />
        </button>
      </div>

      {/* Right: Export PDF */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => void exportCurrentDocument()}
          disabled={isExporting}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-blue-600 hover:bg-blue-500 active:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold shadow-sm transition-colors cursor-pointer"
        >
          {isExporting ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Download className="w-3.5 h-3.5" />
          )}
          <span>{isExporting ? 'Exporting…' : 'Save PDF'}</span>
        </button>
      </div>

      <input
        ref={openInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => void onFileSelected(e, false)}
      />
      <input
        ref={mergeInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => void onFileSelected(e, true)}
      />
    </header>
  );
};
