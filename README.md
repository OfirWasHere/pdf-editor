# PDF Studio

A fast, browser-based **PDF Editor & Document Maker** inspired by **Microsoft Word** and **Adobe Acrobat**. Everything runs locally in your browser with zero server uploads.

## Features (Stage 1)

- **Word-Style Document Creation:** Start from a blank document, type directly on the page, customize fonts, sizes, bold/italic/underline, colors, alignment, margins, and page backgrounds.
- **Flexible Page Length & Layout:** Resize any page's width and **length** using presets (A4, US Letter, Legal, Tabloid, A5, Long Page, Widescreen), exact `mm`/`in`/`pt` controls, `+50mm`/`-50mm` quick buttons, **Fit Page Length to Content**, or by **dragging the bottom edge of any page directly on the canvas**. Works on both blank documents and imported PDFs.
- **Adobe Acrobat-Style PDF Editing:**
  - Drag and drop any `.pdf` anywhere onto the window to open and edit it (hold `Shift` while dropping to merge/append pages).
  - **Edit Existing PDF Text:** Switch to **Edit PDF → Edit Existing Text** to detect and click existing text lines in an imported PDF to edit them in place.
  - Whiteout/Cover, Highlight marker, Shapes (rectangle, ellipse, line), Images (drag & drop or Insert), and Freehand Draw / Signature.
- **Page Organizer:** Left thumbnail panel with drag-to-reorder pages, rotate 90°, duplicate, delete, and insert blank pages.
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
