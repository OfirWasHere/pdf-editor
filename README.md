# PDF Studio

A fast, browser-based **PDF Editor & Document Maker** inspired by **Microsoft Word** and **Adobe Acrobat**. Everything runs locally in your browser with zero server uploads.

## Features (Stage 1)

- **Word-Style Instant Text Editing:** Start from a blank document or open an existing PDF — click directly on any text (including existing PDF text!) to edit it immediately like Microsoft Word, and customize fonts, sizes, bold/italic/underline, colors, alignment, margins, and page backgrounds.
- **Flexible Page Width & Length Controls:** Resize any page's **width** and **length** using the **Page Size & Dimensions** menu (with a target page selector for Current Page, specific pages, or All Pages), exact `px`/`mm`/`in`/`pt` numeric inputs, presets, **Fit Page Length to Content**, **Return to Original Size**, or by **dragging the right edge (width) or bottom edge (length) of any page directly on the canvas**. Works on both blank documents and imported PDFs.
- **Adobe Acrobat-Style PDF Editing:**
  - Drag and drop any `.pdf` anywhere onto the window to open and edit it (hold `Shift` while dropping to merge/append pages).
  - **Edit Existing PDF Text:** Click directly on existing text lines in an imported PDF to edit them in place while preserving the original font family, boldness/weight, size, and colors (or use **Edit PDF → Edit Existing Text** to show outlines over all editable text blocks at once).
  - Whiteout/Cover, Highlight marker, Shapes (rectangle, ellipse, line), Images (drag & drop or Insert), and Freehand Draw / Signature.
- **Page Organizer:** Left thumbnail panel with drag-to-reorder pages, rotate 90°, duplicate, delete, and insert blank pages.
- **Display & Accessibility Options (Big & Small Screens + Senior Mode):** Click **Options** in the top bar (or **UI 100%** in the bottom bar) to scale the interface from `80%` (Compact for small laptops) up to `160%` (Extra Large for big screens or older users), turn on one-click **Easy Reading (Senior Mode)** for big letters, high contrast, bold menus, always-visible button text labels, and larger default document text. Settings are saved automatically.
- **Fast Performance:** Dedicated Web Worker rendering (`pdfjs-dist`), lazy viewport canvas rendering (`IntersectionObserver`), and lossless vector `.pdf` export (`pdf-lib`).

## Getting Started

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (usually `http://localhost:5173`).

## Scripts

- `npm run dev` — Start development server
- `npm run build` — Typecheck and build for production
- `npm run test` — Run unit tests
- `npm run typecheck` — Run TypeScript compiler check

## AI / Multi-Stage Development

See [AI_README.md](./AI_README.md) for full architecture details, coordinate invariants, and the multi-stage roadmap for upcoming stages.
