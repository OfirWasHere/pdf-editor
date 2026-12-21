# AI_README — PDF Studio Handoff & Architecture Guide

> **Purpose:** This file is the living handoff document for AI agents continuing development of **PDF Studio** across stages. Read this file first before modifying code, and **always update the Stage Status, Architecture Notes, and Known Gotchas** at the end of each stage.

---

## 1. Project Vision & User Requirements

- **Product:** A fast, client-side web app combining **Microsoft Word** (document creation, ribbon formatting, page layout, custom page lengths/margins) and **Adobe Acrobat** (drag-and-drop existing PDFs, edit existing PDF text in-place, whiteout, highlight, draw/sign, merge, reorder/rotate/resize pages, save back to `.pdf`).
- **Key User Priorities:**
  1. **Custom page dimensions / length:** Users must be able to freely make any page longer or shorter (both blank pages AND imported PDF pages), via ribbon inputs, inspector quick buttons, "Fit Length to Content", or dragging the bottom edge handle on the canvas.
  2. **Drag & drop + Save:** Drag any `.pdf` (or image) anywhere onto the window to open/edit (hold `Shift` while dropping to merge/append pages) and export/save as a real `.pdf`.
  3. **Must NOT be slow:** Zero server roundtrips, Web Worker PDF rendering (`pdfjs-dist`), lazy viewport rendering (`IntersectionObserver`), cancelable render tasks on zoom, and raw PDF binary storage kept outside React/Zustand state.
  4. **Staged Delivery:** Work proceeds in clear stages. **Do NOT `git commit` or `git push`** — the user commits and pushes after reviewing each stage.

---

## 2. Tech Stack & Commands

- **Framework:** React 19 + TypeScript 5.7 + Vite 6
- **Styling:** Tailwind CSS v4 (`@tailwindcss/vite`) + `lucide-react` icons
- **State Management:** Zustand v5 (`src/store/useEditorStore.ts`) with snapshot-based Undo/Redo
- **PDF Viewing & Text Extraction:** `pdfjs-dist` v4 (dedicated ES Web Worker via `pdf.worker.min.mjs?url`)
- **PDF Creation & Lossless Export:** `pdf-lib` v1.17
- **Testing:** Vitest v3

### Commands
```bash
npm install        # Install dependencies
npm run dev        # Start Vite dev server (default http://localhost:5173)
npm run typecheck  # TypeScript strict check (tsc --noEmit)
npm run test       # Run Vitest unit tests
npm run build      # Typecheck + production bundle into dist/
```

---

## 3. Directory Map

```text
src/
├── main.tsx                    # React entry point
├── vite-env.d.ts               # Vite client types (enables ?url worker imports)
├── App.tsx                     # Top-level studio layout (TopBar, Ribbon, 3-pane workspace, StatusBar)
├── index.css                   # Tailwind v4 import + studio scrollbar & page shadow styles
├── types/
│   └── editor.ts               # Core types: PageModel, PageElement union, DetectedTextBlock, PAGE_PRESETS
├── utils/
│   ├── units.ts                # pt/mm/in/px math, PT_TO_PX (96/72), editorRectToPdfRect, hexToRgbNormalized, cssFontFamily
│   ├── fonts.ts                # 23-font catalog (Sans, Hebrew/Bilingual, Serif, Mono, Handwriting) + lazy Google Fonts loader
│   ├── i18n.ts                 # English & Hebrew (עברית) UI translations
│   ├── autoSave.ts             # IndexedDB session auto-save (pages + raw source PDF blobs) & restore
│   ├── richText.ts             # Selection-only inline rich formatting (bold/italic/underline/color/size/font), HTML sanitizer, styled-run parser for PDF export
│   ├── webFonts.ts             # Lazy Google Fonts loader when imported PDFs use web fonts (Heebo, Assistant, Rubik, Open Sans, etc.)
│   └── fileActions.ts          # Browser file open/merge/image-insert/Images-to-PDF/Print/Export-PNG/Extract-PDF/download orchestration
├── pdf/
│   ├── pdfLoader.ts            # pdfjs-dist worker setup, out-of-store binary cache, lazy canvas renderer, text block extractor
│   └── pdfExporter.ts          # pdf-lib lossless exporter (blank + imported + resized/rotated pages + elements)
├── store/
│   └── useEditorStore.ts       # Zustand store: pages, selection, tools, ribbon tab, zoom, undo/redo, toasts
├── components/
│   ├── TopBar.tsx              # Editable title, New/Open/Merge, Undo/Redo, Find, Print, Shortcuts, Options, Save PDF
│   ├── OptionsModal.tsx        # Display & Accessibility options: Language (EN/HE), Light/Dark theme, UI scale (80-160%), Senior Mode, High Contrast, Bold UI, button labels, Reset All Settings
│   ├── ShortcutsModal.tsx      # Keyboard Shortcuts Cheat Sheet modal (Word formatting, tools, editing, zoom/file/print/find)
│   ├── SignatureModal.tsx      # Draw, Type (handwriting fonts), or Upload signatures + saved signature library in localStorage
│   ├── PageToolsModal.tsx      # Split/Extract selected pages, Save Page as PNG, Diagonal Watermarks, and Automatic Page Numbers
│   ├── FindReplaceBar.tsx      # Floating Ctrl+F Find & Replace across all pages (user text + imported PDF blocks)
│   ├── Ribbon.tsx              # Tabbed Word/Acrobat ribbon (Home with 23 fonts, Insert with Tables/Stamps/Signatures/Images->PDF, Page Layout, Edit PDF with Redact)
│   ├── PageSizeMenu.tsx        # Popover menu with target page selector, px/mm/in/pt width & height inputs, presets, and Return to Original Size
│   ├── PageThumbnails.tsx      # Left sidebar: lazy thumbnail canvases, drag-to-reorder, rotate/dup/delete
│   ├── CanvasWorkspace.tsx     # Scroll stage, full-window drag & drop overlay, Ctrl+Wheel zoom, keyboard shortcuts
│   ├── RichTextBox.tsx         # ContentEditable inline rich text box with per-selection formatting & dynamic zoom --pt-px scaling
│   ├── PageView.tsx            # Single page: lazy pdf.js canvas, margin guides, instant click-to-edit text (user + PDF), bottom length & right width handles
│   ├── InspectorPanel.tsx      # Right panel: element properties OR page selector + width/length/reset-to-original/margins/background
│   ├── StatusBar.tsx           # Bottom bar: page X of Y, dimensions, panel toggles, Fit Width, zoom slider
│   └── ToastContainer.tsx      # Transient toast notifications
└── __tests__/
    ├── pdfEngine.test.ts       # Unit tests for unit math + end-to-end pdf-lib export & imported page length extension
    └── editorStore.test.ts     # Unit tests for Zustand store (resize, undo/redo, pages, PDF text block replacement)
```

---

## 4. Critical Architecture Invariants (Read Before Editing!)

### A. Coordinate System & Units
- **Single source of truth:** All page dimensions (`widthPt`, `heightPt`), margins, and element bounds (`x`, `y`, `width`, `height`) are stored in **PDF points (`pt`)** where `1 in = 72 pt` and `1 mm = 2.83464567 pt`.
- **Origin:** The editor state uses **top-left `(0, 0)`** (Y increases downward). `pdf-lib` uses **bottom-left `(0, 0)`** (Y increases upward). Always use `editorRectToPdfRect()` in `src/utils/units.ts` when exporting rectangles/images/text.
- **Screen scale:** `PT_TO_PX = 96 / 72` (`1.3333...`), so `zoom = 1.0` matches Word/Acrobat true physical scale (`12pt` text = `16px`).

### B. Raw PDF Binary Storage (`src/pdf/pdfLoader.ts`)
- Raw imported `.pdf` bytes (`Uint8Array`) are stored in a module-level `Map<string, LoadedSourcePdf>` (`sourceStore`), **NEVER inside Zustand state**.
- **Why:** Putting megabytes of `Uint8Array` into Zustand breaks `structuredClone` undo snapshots and slows down React devtools/state updates.
- **Buffer Detachment Gotcha:** `pdfjsLib.getDocument({ data })` transfers/detaches the `ArrayBuffer` passed to the Web Worker! `loadPdfFile()` therefore ALWAYS passes `originalBytes.slice()` to `pdf.js` and keeps `originalBytes` untouched for `pdf-lib` export. Never break this invariant.
- Memory cleanup: `clearUnusedSources()` garbage-collects source PDFs no longer referenced by `pages`, `past`, or `future`.

### C. Lossless Custom Page Resizing on Imported PDFs (`src/pdf/pdfExporter.ts`)
- When an imported PDF page keeps its original size, rotation `0`, and `#ffffff` background, export uses `outDoc.copyPages()` (fast & 100% lossless).
- When the user changes `widthPt` or `heightPt` (e.g. extending page length from 297mm to 450mm) or rotates/recolors the page, export creates a new page of `[widthPt, heightPt]`, fills background if needed, embeds the original page with `outDoc.embedPage(srcPage)`, and draws it **top-left anchored** (`y: pageModel.heightPt - embedded.height`).
- Visually in `PageView.tsx`, the `pdf.js` `<canvas>` is likewise positioned `top: 0; left: 0` at `sourceDisplayWidthPt × sourceDisplayHeightPt`, guaranteeing WYSIWYG parity when stretching or cropping a page.

### D. Acrobat-Style & Word-Style Instant Text Editing (With Original Font & Color Preservation)
- **User text boxes:** Single-clicking a `TextElement` (pointer release with `< 3px` drag distance) immediately enters inline `<textarea>` editing (`setEditingElementId`), just like Microsoft Word. Both the static preview and `<textarea>` explicitly apply `cssFontFamily(el.fontFamily, el.originalFontName, el.originalCssFont)`, `fontSize`, `fontWeight`, `fontStyle`, `lineHeight`, and `color` so editing never shifts the font. All resize handles (wide full-height left/right side resize strips + corner/top/bottom handles) and the floating `Move` + `Wider` bar stay visible even while editing, and arrow keys nudge selected elements (`2pt` / `10pt` with `Shift`). Dragging or resizing a PDF replacement sets `styleModified: true` so it persists cleanly on deselect.
- **Imported PDF text (PDF-Editor-First Fidelity):** `extractPageTextBlocks()` awaits `page.getOperatorList()` (scanning for `OPS.setTextRenderingMode === 2` faux-bold), awaits every unique font via `resolveCommonFontObj()`, parses real descriptors (`originalFontName`, `originalCssFont`, `fontWeight`, `bold`, `italic`), normalizes Word/Symbol PUA bullets (`\uF0B7` → `•`), detects RTL (Hebrew/Arabic) lines and sorts RTL spans right-to-left, and keeps standalone list markers (`•`, `1.`, `2.`, `א.`) separated across tab gaps so editing list items never erases or corrupts list markers.
- **Tight Whiteout Mask (`originalMask`) & Auto-Revert:** `replacePdfTextBlock()` stores `originalMask` equal to the exact original PDF block bounds; both `PageView.tsx` and `pdfExporter.ts` paint the whiteout mask strictly inside `originalMask` so adjacent bullets, numbers, and borders stay untouched. For RTL text, the editable box anchors its right edge and expands leftward. Clicking away without editing text or style automatically reverts the block to the original untouched PDF vectors.
- **Unicode / Hebrew / Bullet Export:** `pdfExporter.ts` renders non-WinAnsi text (Hebrew, Arabic, bullets `•`, or preserved custom PDF fonts) via a 3x HiDPI offscreen canvas PNG fallback in browser exports so exported `.pdf` files preserve RTL, bullets, and font style instead of `?` fallbacks.
- `originalFontName` is displayed in the Ribbon/Inspector font selector as `Original (<FontName>)` and is preserved across all text, size, bold, italic, and color edits — it is ONLY cleared when the user explicitly selects a different font family.
- Deleting a replacement element (or undoing) removes its `replacedBlockId` so the original PDF text becomes visible/clickable again.

### E. Performance Rules (Keep It Fast!)
- **Lazy rendering:** Both `PageView.tsx` and `PageThumbnails.tsx` use `IntersectionObserver` (`rootMargin: '700px'` / `'200px'`) so large PDFs only allocate canvases near the viewport.
- **Cancelable debounced renders:** `PageView` debounces `renderSourcePageToCanvas` by `45ms` and cancels any in-flight `RenderTask` on zoom/rotation change or unmount.
- **DPR cap:** Canvas pixel ratio is capped at `Math.min(window.devicePixelRatio || 1, 2)` to prevent 4x memory spikes on high-DPI displays.
- **History snapshots:** Dragging, resizing elements, and dragging the page-length handle update state with `recordHistory = false` during `pointermove` and call `commitHistorySnapshot(snapshotBefore)` once on `pointerup`.

---

## 5. Multi-Stage Roadmap & Current Status

### ✅ Stage 1 — Foundation MVP (COMPLETE)
- [x] Vite + React 19 + TypeScript + Tailwind v4 + Zustand + `pdfjs-dist` (Web Worker) + `pdf-lib`
- [x] Word + Acrobat studio UI: TopBar, tabbed Ribbon (`Home`, `Insert`, `Page Layout`, `Edit PDF`), lazy Page Thumbnails sidebar, right Inspector Panel, StatusBar
- [x] Drag & drop `.pdf` to open (or `Shift` + drop to merge/append), drag & drop PNG/JPG/WebP images onto active page
- [x] Custom page **width** & **length** controls: `PageSizeMenu` popover (with Target Page selector for single page / specific page / all pages, `px`/`mm`/`in`/`pt` numeric inputs, +/- nudge buttons, presets, **Return to Original Size**, and **Fit Length to Content**), right Inspector Panel controls, AND direct right-edge (width) & bottom-edge (length) drag handles on every page on the canvas
- [x] Instant single-click Word-style text editing (both user text boxes and existing text inside imported PDFs), plus Acrobat visual outline mode (`Edit Existing Text`)
- [x] Page organizer: add blank page, duplicate, delete, rotate 90°, drag-and-drop reorder in thumbnails sidebar
- [x] Editing tools: Select/Move/8-handle Resize, Add Text Box with inline editing & typography controls, Acrobat-style "Edit Existing PDF Text", Whiteout/Cover, Highlight (4 colors), Shapes (Rect, Ellipse, Line), Freehand Draw/Signature, Insert Image
- [x] Lossless `.pdf` export preserving imported vectors + custom page dimensions + all overlays
- [x] Undo/Redo (60-step stack) + full Word & Acrobat keyboard shortcuts (`Ctrl+B/I/U`, `Ctrl+[/]`, `Ctrl+Shift+L/E/R`, `V/T/H/W/D`, `Ctrl+Enter`, `Ctrl+S/Z/Y/D`, `Ctrl++/-/0`, Arrow nudge, `Esc`, `Ctrl+/` or `?`) + **Shortcuts Cheat Sheet Modal** (`ShortcutsModal.tsx`)
- [x] **Inline Selection-Only Rich Formatting (`RichTextBox.tsx`, `richText.ts`)**: Highlighting text inside any box and pressing `Ctrl+B/I/U`, `Ctrl+[/]`, or using Ribbon Bold/Italic/Underline/Color/Font/Size formats **only the selected substring** (not the whole box!), with full mixed-run HiDPI export in `pdfExporter.ts`
- [x] **Display & Accessibility Options (`OptionsModal.tsx`)**: **Light Mode / Dark Mode** (`data-theme` on `<html>`, keeping `[data-pdf-page="true"]` paper colors untouched), root `rem`-based UI scaling (`80%–160%`), one-click **Easy Reading (Senior Mode)**, High Contrast, Bold UI text, Always Show Button Labels, Default Document Font Size, panel toggles, persisted in `localStorage` (`pdf-studio-ui-prefs-v1`), plus full **Reset All Settings** (`resetAllSettings`)
- [x] Unit tests (`vitest`) for unit math, Zustand store (resize/reset/UI prefs/undo-redo), & end-to-end PDF export + extended imported page resizing
- [x] `AI_README.md` & `README.md`

### ✅ Stage 2 — Rich Fonts, Hebrew UI, Power PDF & Word Tools (COMPLETE)
- [x] **23-Font Library (`src/utils/fonts.ts`)**: Sans-Serif (*Helvetica/Arial*, *Calibri*, *Inter*, *Roboto*, *Open Sans*, *Lato*, *Montserrat*, *Poppins*, *Verdana*), Hebrew/Bilingual (*Heebo*, *Assistant*, *Rubik*, *Alef*, *David*, *Frank Ruhl*, *Noto Sans Hebrew*), Serif (*Times New Roman*, *Georgia*, *Merriweather*), Monospace (*Courier New*, *JetBrains Mono*), Handwriting (*Caveat*, *Dancing Script*) — auto-loaded via Google Fonts + crisp export!
- [x] **Hebrew / English UI Switcher (`src/utils/i18n.ts`)**: Switch UI chrome between English and `עברית` (RTL chrome while preserving `dir="ltr"` PDF canvas layout).
- [x] **IndexedDB Auto-Save (`src/utils/autoSave.ts`)**: Debounced automatic local persistence of document state + raw source PDF binaries, with startup **Restore previous session** banner.
- [x] **Direct Print (`Ctrl+P` / TopBar Print button)** via hidden PDF iframe.
- [x] **Saved Signatures (`SignatureModal.tsx`) & Quick Stamps**: Draw, type in handwriting fonts, or upload signature + save locally; 1-click `✓`, `✗`, Today's Date, and `☐` Checkbox stamps.
- [x] **Find & Replace (`Ctrl+F` — `FindReplaceBar.tsx`)**: Search & replace across all pages (both user text and imported PDF blocks).
- [x] **Split / Extract Pages, Export Page as PNG, Images → PDF, Watermarks & Automatic Page Numbers (`PageToolsModal.tsx`, `fileActions.ts`)**.
- [x] **Tables (`TableElement`)**, **Permanent Black Redaction (`redact` tool)**, **Element Rotation Handle**, and **Smart Magnetic Snap Guides**.

### 🔜 Stage 3 — Searchable Vector Unicode Fonts, Fillable Forms & Compression (NEXT)
Priority tasks for the next agent:
1. **Vector Unicode Font Embedding (`@pdf-lib/fontkit`):** Bundle/lazy-load TTF fonts so exported Hebrew/Unicode text is searchable/selectable vector text in Adobe Reader (replacing HiDPI raster fallback where desired).
2. **Interactive PDF Form Fields (`PDFForm` via `pdf-lib`):** Detect and fill existing PDF form inputs/checkboxes/dropdowns and create new fillable form fields.
3. **Multi-Select & Group/Align Tools + Optional OCR (`tesseract.js`)** for scanned image PDFs and PDF file size compression.

---

## 6. Known Limitations & Gotchas (End of Stage 1)

1. **WinAnsi Standard Fonts for Pure Vector Export:** `pdf-lib` built-in StandardFonts (`Helvetica`, `TimesRoman`, `Courier`) only support WinAnsi characters. For Hebrew, Arabic, bullets (`•`), inline rich HTML formatting, and preserved custom PDF fonts, `pdfExporter.ts` embeds crisp 3x HiDPI rasterized text in browser exports (and falls back safely via `sanitizeForFont()` in headless Node tests). **Stage 2** will add `@pdf-lib/fontkit` + bundled TTF fonts for searchable vector Unicode export too.
2. **Non-System Embedded PDF Fonts on Export:** In the browser editor, `originalFontName` + `ensureWebFontLoaded()` keeps the real PDF font family (plus sampled text/bg color, bold, italic, size) intact until changed; Stage 2 (`@pdf-lib/fontkit`) will embed matching vector TTF/OTF fonts directly into exported PDFs.
3. **Element Rotation UI:** `BaseElement.rotation` exists in types, but rotation handles on individual elements and rotated element rendering in `pdfExporter.ts` are deferred to Stage 4.
4. **Very Large PDFs (200+ pages):** Lazy rendering keeps canvas memory low, though all page wrappers exist in the DOM. If targeting 500+ page books, consider virtualizing the page list in `CanvasWorkspace.tsx` and `PageThumbnails.tsx`.
