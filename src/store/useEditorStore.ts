import { create } from 'zustand';
import {
  PAGE_PRESETS,
  type DetectedTextBlock,
  type DocumentSnapshot,
  type FontFamilyKey,
  type Language,
  type PageElement,
  type PageMargins,
  type PageModel,
  type PageNumberSettings,
  type RibbonTab,
  type TableElement,
  type TextAlign,
  type TextElement,
  type ToastMessage,
  type ToolMode,
  type UiPreferences,
  type Unit,
  type WatermarkSettings,
} from '../types/editor';
import { clamp, createId } from '../utils/units';
import { ensureFontKeyLoaded } from '../utils/fonts';
import { ensureWebFontLoaded } from '../utils/webFonts';
import { clearUnusedSources } from '../pdf/pdfLoader';

const MAX_HISTORY = 60;
const UI_PREFS_STORAGE_KEY = 'pdf-studio-ui-prefs-v1';

export const DEFAULT_UI_PREFS: UiPreferences = {
  language: 'en',
  theme: 'light',
  uiScale: 100,
  highContrast: false,
  boldUiText: false,
  alwaysShowLabels: false,
};

export const DEFAULT_WATERMARK: WatermarkSettings = {
  enabled: false,
  text: 'DRAFT',
  color: '#64748b',
  opacity: 0.16,
  fontSize: 64,
};

export const DEFAULT_PAGE_NUMBERS: PageNumberSettings = {
  enabled: false,
  format: 'page-of-total',
  position: 'bottom-center',
  fontSize: 10,
  color: '#475569',
};

const DEFAULT_TEXT_DEFAULTS: TextDefaults = {
  fontFamily: 'helvetica',
  fontSize: 12,
  bold: false,
  italic: false,
  underline: false,
  color: '#0f172a',
  backgroundColor: 'transparent',
  align: 'left',
};

function loadUiPrefs(): UiPreferences {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { ...DEFAULT_UI_PREFS };
  }
  try {
    const raw = window.localStorage.getItem(UI_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_UI_PREFS };
    const parsed = JSON.parse(raw) as Partial<UiPreferences>;
    return {
      language: (parsed.language === 'he' ? 'he' : 'en') as Language,
      theme: parsed.theme === 'dark' ? 'dark' : 'light',
      uiScale: clamp(Number(parsed.uiScale) || 100, 80, 160),
      highContrast: Boolean(parsed.highContrast),
      boldUiText: Boolean(parsed.boldUiText),
      alwaysShowLabels: Boolean(parsed.alwaysShowLabels),
    };
  } catch {
    return { ...DEFAULT_UI_PREFS };
  }
}

function saveUiPrefs(prefs: UiPreferences): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(UI_PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

export function createBlankPage(
  widthPt = PAGE_PRESETS[0].widthPt,
  heightPt = PAGE_PRESETS[0].heightPt,
  withWelcomeBody = false
): PageModel {
  const margins: PageMargins = { top: 54, right: 54, bottom: 54, left: 54 };
  const elements: PageElement[] = withWelcomeBody
    ? [
        {
          id: createId('el'),
          type: 'text',
          x: margins.left,
          y: margins.top,
          width: widthPt - margins.left - margins.right,
          height: 44,
          opacity: 1,
          text: 'Untitled Document',
          fontFamily: 'helvetica',
          fontSize: 24,
          bold: true,
          italic: false,
          underline: false,
          color: '#0f172a',
          backgroundColor: 'transparent',
          align: 'left',
          lineHeight: 1.25,
        },
        {
          id: createId('el'),
          type: 'text',
          x: margins.left,
          y: margins.top + 52,
          width: widthPt - margins.left - margins.right,
          height: 120,
          opacity: 1,
          text: 'Click anywhere on this text to start typing right away like Microsoft Word, or drag and drop any PDF anywhere on this window to edit it.\n\nTip: Drag the right or bottom edge of any page to change its width or length, or open the Page Size menu for exact pixel/mm/in dimensions.',
          fontFamily: 'helvetica',
          fontSize: 12,
          bold: false,
          italic: false,
          underline: false,
          color: '#334155',
          backgroundColor: 'transparent',
          align: 'left',
          lineHeight: 1.5,
        },
      ]
    : [];

  return {
    id: createId('page'),
    widthPt,
    heightPt,
    originalWidthPt: widthPt,
    originalHeightPt: heightPt,
    rotation: 0,
    backgroundColor: '#ffffff',
    margins,
    elements,
    replacedBlockIds: [],
  };
}

function cloneSnapshot(title: string, pages: PageModel[]): DocumentSnapshot {
  return {
    title,
    pages: structuredClone(pages),
  };
}

export interface TextDefaults {
  fontFamily: FontFamilyKey;
  fontSize: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  color: string;
  backgroundColor: string;
  align: TextAlign;
}

interface EditorState {
  title: string;
  pages: PageModel[];
  activePageId: string;
  selectedElementId: string | null;
  editingElementId: string | null;

  activeTab: RibbonTab;
  activeTool: ToolMode;
  zoom: number;
  unit: Unit;
  showMargins: boolean;
  showThumbnails: boolean;
  showInspector: boolean;
  uiPrefs: UiPreferences;
  optionsOpen: boolean;
  shortcutsOpen: boolean;
  signatureModalOpen: boolean;
  pageToolsModalOpen: boolean;
  findBarOpen: boolean;
  searchQuery: string;
  activeSearchHighlight: { pageId: string; x: number; y: number; width: number; height: number } | null;

  watermark: WatermarkSettings;
  pageNumbers: PageNumberSettings;
  lastSavedAt: number | null;
  hasRestorableSession: boolean;

  textDefaults: TextDefaults;
  drawColor: string;
  drawWidth: number;
  highlightColor: string;

  past: DocumentSnapshot[];
  future: DocumentSnapshot[];
  toasts: ToastMessage[];
  isExporting: boolean;
  isLoadingPdf: boolean;

  // Document actions
  setTitle: (title: string) => void;
  newBlankDocument: (presetId?: string) => void;
  loadImportedDocument: (title: string, pages: PageModel[], append?: boolean) => void;
  setIsExporting: (v: boolean) => void;
  setIsLoadingPdf: (v: boolean) => void;

  // Navigation & UI
  setActivePageId: (pageId: string) => void;
  selectElement: (pageId: string, elementId: string | null) => void;
  setEditingElementId: (elementId: string | null) => void;
  setActiveTab: (tab: RibbonTab) => void;
  setActiveTool: (tool: ToolMode) => void;
  setZoom: (zoom: number) => void;
  setUnit: (unit: Unit) => void;
  toggleMargins: () => void;
  toggleThumbnails: () => void;
  toggleInspector: () => void;
  setOptionsOpen: (open: boolean) => void;
  setShortcutsOpen: (open: boolean) => void;
  setSignatureModalOpen: (open: boolean) => void;
  setPageToolsModalOpen: (open: boolean) => void;
  setFindBarOpen: (open: boolean) => void;
  setSearchQuery: (q: string) => void;
  setActiveSearchHighlight: (
    h: { pageId: string; x: number; y: number; width: number; height: number } | null
  ) => void;
  updateWatermark: (patch: Partial<WatermarkSettings>) => void;
  updatePageNumbers: (patch: Partial<PageNumberSettings>) => void;
  setLastSavedAt: (ts: number | null) => void;
  setHasRestorableSession: (v: boolean) => void;
  applyRestoredSession: (
    title: string,
    pages: PageModel[],
    watermark?: WatermarkSettings,
    pageNumbers?: PageNumberSettings
  ) => void;
  insertQuickStamp: (kind: 'check' | 'cross' | 'date' | 'checkbox') => void;
  insertTable: (rows?: number, cols?: number) => void;
  updateTableCell: (pageId: string, elementId: string, row: number, col: number, value: string) => void;
  resizeTableGrid: (pageId: string, elementId: string, rows: number, cols: number) => void;
  updateUiPrefs: (patch: Partial<UiPreferences>) => void;
  applySeniorMode: () => void;
  resetUiPrefs: () => void;
  resetAllSettings: () => void;
  updateTextDefaults: (patch: Partial<TextDefaults>) => void;
  setDrawColor: (color: string) => void;
  setDrawWidth: (width: number) => void;
  setHighlightColor: (color: string) => void;

  // Page operations
  addBlankPage: (afterPageId?: string) => void;
  duplicatePage: (pageId: string) => void;
  deletePage: (pageId: string) => void;
  reorderPages: (fromIndex: number, toIndex: number) => void;
  rotatePage: (pageId: string, delta?: 90 | -90) => void;
  resizePage: (
    pageId: string,
    widthPt: number,
    heightPt: number,
    applyToAll?: boolean,
    recordHistory?: boolean
  ) => void;
  resetPageSize: (pageId: string, applyToAll?: boolean) => void;
  commitHistorySnapshot: (snapshot: DocumentSnapshot) => void;
  fitPageLengthToContent: (pageId: string) => void;
  setPageBackground: (pageId: string, color: string, applyToAll?: boolean) => void;
  setPageMargins: (pageId: string, margins: PageMargins, applyToAll?: boolean) => void;

  // Element operations
  addElement: (pageId: string, element: PageElement, startEditing?: boolean) => void;
  updateElement: (
    pageId: string,
    elementId: string,
    patch: Partial<PageElement>,
    recordHistory?: boolean
  ) => void;
  deleteSelectedElement: () => void;
  duplicateSelectedElement: () => void;
  reorderElementZ: (pageId: string, elementId: string, direction: 'up' | 'down') => void;
  replacePdfTextBlock: (
    pageId: string,
    block: DetectedTextBlock,
    sampledStyle?: {
      textColor?: string;
      backgroundColor?: string;
      visualBold?: boolean;
      visualWeight?: number;
    }
  ) => void;

  // History
  undo: () => void;
  redo: () => void;

  // Toasts
  pushToast: (message: string, tone?: ToastMessage['tone']) => void;
  dismissToast: (id: string) => void;
}

const initialPage = createBlankPage(
  PAGE_PRESETS[0].widthPt,
  PAGE_PRESETS[0].heightPt,
  true
);

export const useEditorStore = create<EditorState>((set, get) => {
  const pushHistory = (state: EditorState) => ({
    past: [...state.past.slice(-(MAX_HISTORY - 1)), cloneSnapshot(state.title, state.pages)],
    future: [],
  });

  const gcSources = (pages: PageModel[], past: DocumentSnapshot[], future: DocumentSnapshot[]) => {
    const activeIds = new Set<string>();
    const collect = (list: PageModel[]) => {
      for (const p of list) {
        if (p.source?.sourcePdfId) activeIds.add(p.source.sourcePdfId);
      }
    };
    collect(pages);
    past.forEach((s) => collect(s.pages));
    future.forEach((s) => collect(s.pages));
    clearUnusedSources(activeIds);
  };

  return {
    title: 'Untitled Document',
    pages: [initialPage],
    activePageId: initialPage.id,
    selectedElementId: null,
    editingElementId: null,

    activeTab: 'home',
    activeTool: 'select',
    zoom: 0.9,
    unit: 'px',
    showMargins: true,
    showThumbnails: true,
    showInspector: true,
    uiPrefs: loadUiPrefs(),
    optionsOpen: false,
    shortcutsOpen: false,
    signatureModalOpen: false,
    pageToolsModalOpen: false,
    findBarOpen: false,
    searchQuery: '',
    activeSearchHighlight: null,

    watermark: { ...DEFAULT_WATERMARK },
    pageNumbers: { ...DEFAULT_PAGE_NUMBERS },
    lastSavedAt: null,
    hasRestorableSession: false,

    textDefaults: {
      fontFamily: 'helvetica',
      fontSize: 12,
      bold: false,
      italic: false,
      underline: false,
      color: '#0f172a',
      backgroundColor: 'transparent',
      align: 'left',
    },
    drawColor: '#1d4ed8',
    drawWidth: 2,
    highlightColor: '#fde047',

    past: [],
    future: [],
    toasts: [],
    isExporting: false,
    isLoadingPdf: false,

    setTitle: (title) => set({ title }),

    newBlankDocument: (presetId = 'a4') => {
      const preset = PAGE_PRESETS.find((p) => p.id === presetId) ?? PAGE_PRESETS[0];
      const page = createBlankPage(preset.widthPt, preset.heightPt, true);
      set((state) => {
        const next = {
          ...pushHistory(state),
          title: 'Untitled Document',
          pages: [page],
          activePageId: page.id,
          selectedElementId: null,
          editingElementId: null,
          activeTool: 'select' as ToolMode,
        };
        gcSources(next.pages, next.past, next.future);
        return next;
      });
    },

    loadImportedDocument: (title, importedPages, append = false) => {
      if (importedPages.length === 0) return;
      set((state) => {
        const pages = append ? [...state.pages, ...importedPages] : importedPages;
        const nextTitle = append ? state.title : title;
        const next = {
          ...pushHistory(state),
          title: nextTitle,
          pages,
          activePageId: importedPages[0].id,
          selectedElementId: null,
          editingElementId: null,
          activeTab: append ? state.activeTab : ('edit-pdf' as RibbonTab),
          activeTool: 'select' as ToolMode,
        };
        gcSources(next.pages, next.past, next.future);
        return next;
      });
    },

    setIsExporting: (isExporting) => set({ isExporting }),
    setIsLoadingPdf: (isLoadingPdf) => set({ isLoadingPdf }),

    setActivePageId: (activePageId) => set({ activePageId }),

    selectElement: (pageId, elementId) =>
      set((state) => {
        // If deselecting an untouched PDF text replacement, discard it cleanly so original PDF vectors stay pristine!
        const prevSelectedId = state.selectedElementId;
        let nextPages = state.pages;
        if (prevSelectedId && prevSelectedId !== elementId) {
          let changed = false;
          const cleaned = state.pages.map((p) => {
            const target = p.elements.find((e) => e.id === prevSelectedId);
            if (
              target &&
              target.type === 'text' &&
              target.isPdfReplacement &&
              !target.styleModified &&
              target.originalText !== undefined &&
              target.text === target.originalText
            ) {
              changed = true;
              return {
                ...p,
                elements: p.elements.filter((e) => e.id !== prevSelectedId),
                replacedBlockIds: target.replacedBlockId
                  ? p.replacedBlockIds.filter((id) => id !== target.replacedBlockId)
                  : p.replacedBlockIds,
              };
            }
            return p;
          });
          if (changed) nextPages = cleaned;
        }

        return {
          pages: nextPages,
          activePageId: pageId,
          selectedElementId: elementId,
          editingElementId: elementId === state.editingElementId ? state.editingElementId : null,
        };
      }),

    setEditingElementId: (editingElementId) => set({ editingElementId }),

    setActiveTab: (activeTab) => set({ activeTab }),

    setActiveTool: (activeTool) =>
      set({
        activeTool,
        editingElementId: null,
        selectedElementId: activeTool === 'select' ? get().selectedElementId : null,
      }),

    setZoom: (zoom) => set({ zoom: clamp(Math.round(zoom * 100) / 100, 0.25, 3) }),
    setUnit: (unit) => set({ unit }),
    toggleMargins: () => set((s) => ({ showMargins: !s.showMargins })),
    toggleThumbnails: () => set((s) => ({ showThumbnails: !s.showThumbnails })),
    toggleInspector: () => set((s) => ({ showInspector: !s.showInspector })),

    setOptionsOpen: (optionsOpen) => set({ optionsOpen }),
    setShortcutsOpen: (shortcutsOpen) => set({ shortcutsOpen }),
    setSignatureModalOpen: (signatureModalOpen) => set({ signatureModalOpen }),
    setPageToolsModalOpen: (pageToolsModalOpen) => set({ pageToolsModalOpen }),
    setFindBarOpen: (findBarOpen) =>
      set((s) => ({
        findBarOpen,
        activeSearchHighlight: findBarOpen ? s.activeSearchHighlight : null,
      })),
    setSearchQuery: (searchQuery) => set({ searchQuery }),
    setActiveSearchHighlight: (activeSearchHighlight) => set({ activeSearchHighlight }),
    updateWatermark: (patch) =>
      set((s) => ({ watermark: { ...s.watermark, ...patch } })),
    updatePageNumbers: (patch) =>
      set((s) => ({ pageNumbers: { ...s.pageNumbers, ...patch } })),
    setLastSavedAt: (lastSavedAt) => set({ lastSavedAt }),
    setHasRestorableSession: (hasRestorableSession) => set({ hasRestorableSession }),
    applyRestoredSession: (title, pages, watermark, pageNumbers) =>
      set((state) => {
        if (pages.length === 0) return state;
        return {
          ...pushHistory(state),
          title,
          pages,
          activePageId: pages[0].id,
          selectedElementId: null,
          editingElementId: null,
          watermark: watermark ? { ...DEFAULT_WATERMARK, ...watermark } : state.watermark,
          pageNumbers: pageNumbers ? { ...DEFAULT_PAGE_NUMBERS, ...pageNumbers } : state.pageNumbers,
          hasRestorableSession: false,
        };
      }),

    insertQuickStamp: (kind) =>
      set((state) => {
        const page = state.pages.find((p) => p.id === state.activePageId) ?? state.pages[0];
        if (!page) return state;
        const today = new Date().toLocaleDateString(
          state.uiPrefs.language === 'he' ? 'he-IL' : 'en-GB'
        );
        const cfg =
          kind === 'check'
            ? { text: '✓', color: '#15803d', fontSize: 22, width: 32, height: 32 }
            : kind === 'cross'
            ? { text: '✗', color: '#dc2626', fontSize: 22, width: 32, height: 32 }
            : kind === 'checkbox'
            ? { text: '☐ ', color: '#0f172a', fontSize: 16, width: 120, height: 28 }
            : { text: today, color: '#1e3a8a', fontSize: 13, width: 110, height: 26 };

        const el: TextElement = {
          id: createId('el'),
          type: 'text',
          x: Math.max(24, (page.widthPt - cfg.width) / 2),
          y: Math.min(page.heightPt - cfg.height - 24, 140),
          width: cfg.width,
          height: cfg.height,
          opacity: 1,
          text: cfg.text,
          fontFamily: 'helvetica',
          fontSize: cfg.fontSize,
          bold: kind !== 'checkbox',
          italic: false,
          underline: false,
          color: cfg.color,
          backgroundColor: 'transparent',
          align: kind === 'check' || kind === 'cross' ? 'center' : 'left',
          lineHeight: 1.2,
        };
        return {
          ...pushHistory(state),
          activePageId: page.id,
          selectedElementId: el.id,
          editingElementId: kind === 'checkbox' ? el.id : null,
          activeTool: 'select' as ToolMode,
          pages: state.pages.map((p) =>
            p.id === page.id ? { ...p, elements: [...p.elements, el] } : p
          ),
        };
      }),

    insertTable: (rows = 3, cols = 3) =>
      set((state) => {
        const page = state.pages.find((p) => p.id === state.activePageId) ?? state.pages[0];
        if (!page) return state;
        const rCount = clamp(rows, 1, 20);
        const cCount = clamp(cols, 1, 10);
        const cells = Array.from({ length: rCount }, (_, r) =>
          Array.from({ length: cCount }, (_, c) =>
            r === 0 ? `Header ${c + 1}` : ''
          )
        );
        const width = Math.min(page.widthPt - page.margins.left - page.margins.right, 440);
        const height = Math.max(72, rCount * 28);
        const el: TableElement = {
          id: createId('tbl'),
          type: 'table',
          x: page.margins.left,
          y: Math.min(page.heightPt - height - 24, 160),
          width,
          height,
          opacity: 1,
          rows: rCount,
          cols: cCount,
          cells,
          headerRow: true,
          headerBgColor: '#eff6ff',
          borderColor: '#cbd5e1',
          fontSize: 11,
          fontFamily: state.textDefaults.fontFamily,
          textColor: '#0f172a',
        };
        return {
          ...pushHistory(state),
          activePageId: page.id,
          selectedElementId: el.id,
          editingElementId: null,
          activeTool: 'select' as ToolMode,
          pages: state.pages.map((p) =>
            p.id === page.id ? { ...p, elements: [...p.elements, el] } : p
          ),
        };
      }),

    updateTableCell: (pageId, elementId, row, col, value) =>
      set((state) => ({
        pages: state.pages.map((p) =>
          p.id !== pageId
            ? p
            : {
                ...p,
                elements: p.elements.map((e) => {
                  if (e.id !== elementId || e.type !== 'table') return e;
                  const nextCells = e.cells.map((r, ri) =>
                    ri === row ? r.map((cell, ci) => (ci === col ? value : cell)) : r
                  );
                  return { ...e, cells: nextCells };
                }),
              }
        ),
      })),

    resizeTableGrid: (pageId, elementId, nextRows, nextCols) =>
      set((state) => {
        const rCount = clamp(nextRows, 1, 20);
        const cCount = clamp(nextCols, 1, 10);
        return {
          ...pushHistory(state),
          pages: state.pages.map((p) =>
            p.id !== pageId
              ? p
              : {
                  ...p,
                  elements: p.elements.map((e) => {
                    if (e.id !== elementId || e.type !== 'table') return e;
                    const cells = Array.from({ length: rCount }, (_, r) =>
                      Array.from({ length: cCount }, (_, c) => e.cells[r]?.[c] ?? '')
                    );
                    return {
                      ...e,
                      rows: rCount,
                      cols: cCount,
                      cells,
                      height: Math.max(e.height, rCount * 26),
                    };
                  }),
                }
          ),
        };
      }),

    updateUiPrefs: (patch) =>
      set((state) => {
        const next: UiPreferences = {
          ...state.uiPrefs,
          ...patch,
          uiScale: clamp(
            Math.round((patch.uiScale ?? state.uiPrefs.uiScale) / 5) * 5,
            80,
            160
          ),
        };
        saveUiPrefs(next);
        return { uiPrefs: next };
      }),

    applySeniorMode: () =>
      set((state) => {
        const next: UiPreferences = {
          language: state.uiPrefs.language,
          theme: state.uiPrefs.theme,
          uiScale: 135,
          highContrast: true,
          boldUiText: true,
          alwaysShowLabels: true,
        };
        saveUiPrefs(next);
        return {
          uiPrefs: next,
          textDefaults: {
            ...state.textDefaults,
            fontSize: Math.max(state.textDefaults.fontSize, 16),
          },
        };
      }),

    resetUiPrefs: () => {
      const next = { ...DEFAULT_UI_PREFS };
      saveUiPrefs(next);
      set({ uiPrefs: next });
    },

    resetAllSettings: () => {
      const next = { ...DEFAULT_UI_PREFS };
      saveUiPrefs(next);
      set({
        uiPrefs: next,
        textDefaults: { ...DEFAULT_TEXT_DEFAULTS },
        unit: 'px',
        showThumbnails: true,
        showInspector: true,
        showMargins: true,
        drawColor: '#1d4ed8',
        drawWidth: 2,
        highlightColor: '#fde047',
      });
    },

    updateTextDefaults: (patch) =>
      set((state) => {
        if (patch.fontFamily) {
          ensureFontKeyLoaded(patch.fontFamily);
        }
        const nextDefaults = { ...state.textDefaults, ...patch };
        // Also apply to currently selected text element if one is selected!
        if (!state.selectedElementId) {
          return { textDefaults: nextDefaults };
        }
        const page = state.pages.find((p) => p.id === state.activePageId);
        const target = page?.elements.find((e) => e.id === state.selectedElementId);
        if (!target || target.type !== 'text') {
          return { textDefaults: nextDefaults };
        }
        const elementPatch: Partial<TextElement> = { ...patch, styleModified: true };
        // Only clear an element's preserved original PDF font when the user explicitly selects a new font family!
        if ('fontFamily' in patch) {
          elementPatch.originalFontName = undefined;
          elementPatch.originalCssFont = undefined;
        }
        // Keep numeric fontWeight synced when user explicitly toggles Bold
        if ('bold' in patch) {
          elementPatch.fontWeight = patch.bold ? 700 : 400;
        }
        return {
          ...pushHistory(state),
          textDefaults: nextDefaults,
          pages: state.pages.map((p) =>
            p.id !== state.activePageId
              ? p
              : {
                  ...p,
                  elements: p.elements.map((e) =>
                    e.id === state.selectedElementId && e.type === 'text'
                      ? ({ ...e, ...elementPatch } as TextElement)
                      : e
                  ),
                }
          ),
        };
      }),

    setDrawColor: (drawColor) => set({ drawColor }),
    setDrawWidth: (drawWidth) => set({ drawWidth: clamp(drawWidth, 1, 24) }),
    setHighlightColor: (highlightColor) => set({ highlightColor }),

    addBlankPage: (afterPageId) =>
      set((state) => {
        const refPage =
          state.pages.find((p) => p.id === (afterPageId ?? state.activePageId)) ??
          state.pages[state.pages.length - 1];
        const newPage = createBlankPage(
          refPage?.widthPt ?? PAGE_PRESETS[0].widthPt,
          refPage?.heightPt ?? PAGE_PRESETS[0].heightPt,
          false
        );
        const idx = refPage ? state.pages.findIndex((p) => p.id === refPage.id) : state.pages.length - 1;
        const pages = [...state.pages];
        pages.splice(idx + 1, 0, newPage);
        return {
          ...pushHistory(state),
          pages,
          activePageId: newPage.id,
          selectedElementId: null,
          editingElementId: null,
        };
      }),

    duplicatePage: (pageId) =>
      set((state) => {
        const idx = state.pages.findIndex((p) => p.id === pageId);
        if (idx === -1) return state;
        const orig = state.pages[idx];
        const copy: PageModel = {
          ...structuredClone(orig),
          id: createId('page'),
          elements: orig.elements.map((e) => ({ ...structuredClone(e), id: createId('el') })),
        };
        const pages = [...state.pages];
        pages.splice(idx + 1, 0, copy);
        return {
          ...pushHistory(state),
          pages,
          activePageId: copy.id,
          selectedElementId: null,
        };
      }),

    deletePage: (pageId) =>
      set((state) => {
        if (state.pages.length <= 1) return state;
        const idx = state.pages.findIndex((p) => p.id === pageId);
        if (idx === -1) return state;
        const pages = state.pages.filter((p) => p.id !== pageId);
        const nextActive = pages[Math.min(idx, pages.length - 1)].id;
        return {
          ...pushHistory(state),
          pages,
          activePageId: nextActive,
          selectedElementId: null,
          editingElementId: null,
        };
      }),

    reorderPages: (fromIndex, toIndex) =>
      set((state) => {
        if (
          fromIndex === toIndex ||
          fromIndex < 0 ||
          toIndex < 0 ||
          fromIndex >= state.pages.length ||
          toIndex >= state.pages.length
        ) {
          return state;
        }
        const pages = [...state.pages];
        const [moved] = pages.splice(fromIndex, 1);
        pages.splice(toIndex, 0, moved);
        return {
          ...pushHistory(state),
          pages,
        };
      }),

    rotatePage: (pageId, delta = 90) =>
      set((state) => ({
        ...pushHistory(state),
        pages: state.pages.map((p) => {
          if (p.id !== pageId) return p;
          const nextRot = (((p.rotation + delta) % 360) + 360) % 360 as 0 | 90 | 180 | 270;
          // Swap width & height when rotating 90 degrees
          return {
            ...p,
            rotation: nextRot,
            widthPt: p.heightPt,
            heightPt: p.widthPt,
          };
        }),
      })),

    resizePage: (pageId, widthPt, heightPt, applyToAll = false, recordHistory = true) =>
      set((state) => {
        const w = clamp(Math.round(widthPt * 100) / 100, 144, 4000);
        const h = clamp(Math.round(heightPt * 100) / 100, 144, 6000);
        return {
          ...(recordHistory ? pushHistory(state) : {}),
          pages: state.pages.map((p) =>
            applyToAll || p.id === pageId ? { ...p, widthPt: w, heightPt: h } : p
          ),
        };
      }),

    resetPageSize: (pageId, applyToAll = false) =>
      set((state) => ({
        ...pushHistory(state),
        pages: state.pages.map((p) => {
          if (!applyToAll && p.id !== pageId) return p;
          const origW = p.source?.originalWidthPt ?? p.originalWidthPt ?? PAGE_PRESETS[0].widthPt;
          const origH = p.source?.originalHeightPt ?? p.originalHeightPt ?? PAGE_PRESETS[0].heightPt;
          return {
            ...p,
            widthPt: origW,
            heightPt: origH,
            rotation: 0,
          };
        }),
      })),

    commitHistorySnapshot: (snapshot) =>
      set((state) => ({
        past: [...state.past.slice(-(MAX_HISTORY - 1)), snapshot],
        future: [],
      })),

    fitPageLengthToContent: (pageId) =>
      set((state) => {
        const page = state.pages.find((p) => p.id === pageId);
        if (!page) return state;
        const sourceHeight = page.source
          ? page.rotation === 90 || page.rotation === 270
            ? page.source.originalWidthPt
            : page.source.originalHeightPt
          : 260;
        let maxBottom = sourceHeight;
        for (const el of page.elements) {
          maxBottom = Math.max(maxBottom, el.y + el.height + page.margins.bottom);
        }
        const nextHeight = clamp(Math.ceil(maxBottom), 200, 6000);
        return {
          ...pushHistory(state),
          pages: state.pages.map((p) =>
            p.id === pageId ? { ...p, heightPt: nextHeight } : p
          ),
        };
      }),

    setPageBackground: (pageId, backgroundColor, applyToAll = false) =>
      set((state) => ({
        ...pushHistory(state),
        pages: state.pages.map((p) =>
          applyToAll || p.id === pageId ? { ...p, backgroundColor } : p
        ),
      })),

    setPageMargins: (pageId, margins, applyToAll = false) =>
      set((state) => ({
        ...pushHistory(state),
        pages: state.pages.map((p) =>
          applyToAll || p.id === pageId ? { ...p, margins } : p
        ),
      })),

    addElement: (pageId, element, startEditing = false) =>
      set((state) => ({
        ...pushHistory(state),
        activePageId: pageId,
        selectedElementId: element.id,
        editingElementId: startEditing ? element.id : null,
        pages: state.pages.map((p) =>
          p.id === pageId ? { ...p, elements: [...p.elements, element] } : p
        ),
      })),

    updateElement: (pageId, elementId, patch, recordHistory = false) =>
      set((state) => ({
        ...(recordHistory ? pushHistory(state) : {}),
        pages: state.pages.map((p) =>
          p.id !== pageId
            ? p
            : {
                ...p,
                elements: p.elements.map((e) => {
                  if (e.id !== elementId) return e;
                  if (e.type === 'text' && e.isPdfReplacement) {
                    const pKeys = Object.keys(patch);
                    const touchesStyleOrPos = pKeys.some((k) =>
                      [
                        'x',
                        'y',
                        'width',
                        'fontSize',
                        'fontFamily',
                        'bold',
                        'italic',
                        'underline',
                        'color',
                        'backgroundColor',
                        'lineHeight',
                        'align',
                        'opacity',
                      ].includes(k)
                    );
                    if (touchesStyleOrPos) {
                      return { ...e, ...patch, styleModified: true } as PageElement;
                    }
                  }
                  return { ...e, ...patch } as PageElement;
                }),
              }
        ),
      })),

    deleteSelectedElement: () =>
      set((state) => {
        if (!state.selectedElementId) return state;
        const targetId = state.selectedElementId;
        return {
          ...pushHistory(state),
          selectedElementId: null,
          editingElementId: null,
          pages: state.pages.map((p) => {
            const removed = p.elements.find((e) => e.id === targetId);
            if (!removed) return p;
            const replacedId =
              removed.type === 'text' ? removed.replacedBlockId : undefined;
            return {
              ...p,
              elements: p.elements.filter((e) => e.id !== targetId),
              replacedBlockIds: replacedId
                ? p.replacedBlockIds.filter((id) => id !== replacedId)
                : p.replacedBlockIds,
            };
          }),
        };
      }),

    duplicateSelectedElement: () =>
      set((state) => {
        if (!state.selectedElementId) return state;
        const page = state.pages.find((p) => p.id === state.activePageId);
        const orig = page?.elements.find((e) => e.id === state.selectedElementId);
        if (!page || !orig) return state;
        const copy: PageElement = {
          ...structuredClone(orig),
          id: createId('el'),
          x: orig.x + 14,
          y: orig.y + 14,
        };
        if (copy.type === 'text') {
          if (copy.isPdfReplacement) {
            copy.backgroundColor = 'transparent';
          }
          delete copy.isPdfReplacement;
          delete copy.originalMask;
          delete copy.originalText;
          delete copy.replacedBlockId;
          delete copy.styleModified;
        }
        return {
          ...pushHistory(state),
          selectedElementId: copy.id,
          pages: state.pages.map((p) =>
            p.id === page.id ? { ...p, elements: [...p.elements, copy] } : p
          ),
        };
      }),

    reorderElementZ: (pageId, elementId, direction) =>
      set((state) => ({
        ...pushHistory(state),
        pages: state.pages.map((p) => {
          if (p.id !== pageId) return p;
          const idx = p.elements.findIndex((e) => e.id === elementId);
          if (idx === -1) return p;
          const nextIdx = direction === 'up' ? idx + 1 : idx - 1;
          if (nextIdx < 0 || nextIdx >= p.elements.length) return p;
          const elements = [...p.elements];
          const [item] = elements.splice(idx, 1);
          elements.splice(nextIdx, 0, item);
          return { ...p, elements };
        }),
      })),

    replacePdfTextBlock: (pageId, block, sampledStyle) =>
      set((state) => {
        ensureWebFontLoaded(block.originalFontName);
        const targetPage = state.pages.find((p) => p.id === pageId);
        const pageW = targetPage?.widthPt ?? 600;
        const isRtl = block.direction === 'rtl';

        // Give modest width room without pushing across adjacent list bullets/numbers!
        // For RTL, keep the RIGHT edge anchored and expand leftward; for LTR, keep LEFT edge anchored.
        const extraW = Math.min(28, Math.max(10, block.width * 0.08));
        const desiredWidth = Math.max(block.width + extraW, 24);
        let boxX = block.x;
        let boxWidth = desiredWidth;
        if (isRtl) {
          const rightEdge = block.x + block.width;
          boxX = Math.max(8, rightEdge - desiredWidth);
          boxWidth = Math.max(block.width, rightEdge - boxX);
        } else {
          boxWidth = Math.min(Math.max(block.width, pageW - block.x - 8), desiredWidth);
        }

        const metaWeight = block.fontWeight ?? (block.bold ? 700 : 400);
        const finalWeight = Math.max(metaWeight, sampledStyle?.visualWeight ?? 400);
        const finalBold = block.bold || Boolean(sampledStyle?.visualBold) || finalWeight >= 600;

        const el: TextElement = {
          id: createId('el'),
          type: 'text',
          x: boxX,
          y: block.y,
          width: boxWidth,
          height: Math.max(block.height + 2, block.fontSize * 1.3),
          opacity: 1,
          text: block.text,
          originalText: block.text,
          fontFamily: block.fontFamily,
          originalFontName: block.originalFontName,
          originalCssFont: block.originalCssFont,
          fontSize: clamp(Math.round(block.fontSize * 10) / 10, 6, 144),
          bold: finalBold,
          fontWeight: finalWeight,
          italic: block.italic,
          underline: false,
          color: sampledStyle?.textColor ?? '#0f172a',
          backgroundColor: sampledStyle?.backgroundColor ?? '#ffffff',
          align: isRtl ? 'right' : 'left',
          direction: block.direction,
          lineHeight: 1.15,
          isPdfReplacement: true,
          originalMask: {
            x: block.x,
            y: block.y,
            width: block.width,
            height: block.height,
          },
          replacedBlockId: block.id,
        };
        return {
          ...pushHistory(state),
          activePageId: pageId,
          selectedElementId: el.id,
          editingElementId: el.id,
          activeTool: 'select',
          pages: state.pages.map((p) =>
            p.id === pageId
              ? {
                  ...p,
                  elements: [...p.elements, el],
                  replacedBlockIds: [...p.replacedBlockIds, block.id],
                }
              : p
          ),
        };
      }),

    undo: () =>
      set((state) => {
        if (state.past.length === 0) return state;
        const previous = state.past[state.past.length - 1];
        const nextPast = state.past.slice(0, -1);
        const currentSnap = cloneSnapshot(state.title, state.pages);
        const activeStillExists = previous.pages.some((p) => p.id === state.activePageId);
        return {
          title: previous.title,
          pages: previous.pages,
          activePageId: activeStillExists ? state.activePageId : previous.pages[0]?.id ?? '',
          selectedElementId: null,
          editingElementId: null,
          past: nextPast,
          future: [currentSnap, ...state.future.slice(0, MAX_HISTORY - 1)],
        };
      }),

    redo: () =>
      set((state) => {
        if (state.future.length === 0) return state;
        const nextSnap = state.future[0];
        const nextFuture = state.future.slice(1);
        const currentSnap = cloneSnapshot(state.title, state.pages);
        const activeStillExists = nextSnap.pages.some((p) => p.id === state.activePageId);
        return {
          title: nextSnap.title,
          pages: nextSnap.pages,
          activePageId: activeStillExists ? state.activePageId : nextSnap.pages[0]?.id ?? '',
          selectedElementId: null,
          editingElementId: null,
          past: [...state.past, currentSnap],
          future: nextFuture,
        };
      }),

    pushToast: (message, tone = 'info') => {
      const id = createId('toast');
      set((s) => ({ toasts: [...s.toasts.slice(-2), { id, message, tone }] }));
      setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      }, 3600);
    },

    dismissToast: (id) =>
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
  };
});
