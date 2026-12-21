import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeftRight, GripHorizontal, GripVertical, Move, RotateCw } from 'lucide-react';
import { useEditorStore } from '../store/useEditorStore';
import type {
  DetectedTextBlock,
  DrawingElement,
  PageElement,
  PageModel,
  ShapeElement,
  TextElement,
} from '../types/editor';
import {
  extractPageTextBlocks,
  renderSourcePageToCanvas,
} from '../pdf/pdfLoader';
import {
  PT_TO_PX,
  clamp,
  createId,
  cssFontFamily,
  formatUnitValue,
  ptToPx,
  pxToPt,
} from '../utils/units';
import { t, tf } from '../utils/i18n';
import { RichTextBox } from './RichTextBox';

type ResizeHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

const CORNER_HANDLES: Array<{
  dir: ResizeHandle;
  style: React.CSSProperties;
  cursor: string;
}> = [
  { dir: 'nw', style: { top: -6, left: -6 }, cursor: 'nwse-resize' },
  { dir: 'n', style: { top: -6, left: '50%', transform: 'translateX(-50%)' }, cursor: 'ns-resize' },
  { dir: 'ne', style: { top: -6, right: -6 }, cursor: 'nesw-resize' },
  { dir: 'se', style: { bottom: -6, right: -6 }, cursor: 'nwse-resize' },
  { dir: 's', style: { bottom: -6, left: '50%', transform: 'translateX(-50%)' }, cursor: 'ns-resize' },
  { dir: 'sw', style: { bottom: -6, left: -6 }, cursor: 'nesw-resize' },
];

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => clamp(Math.round(n), 0, 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

/**
 * Sample the exact background color, text ink color, and visual glyph stem boldness
 * of a detected PDF text block directly from the rendered pdf.js canvas.
 */
function sampleBlockStyleFromCanvas(
  canvas: HTMLCanvasElement | null,
  block: DetectedTextBlock,
  sourceWidthPt: number,
  sourceHeightPt: number
): {
  textColor: string;
  backgroundColor: string;
  visualBold: boolean;
  visualWeight: number;
} {
  const fallback = {
    textColor: '#0f172a',
    backgroundColor: '#ffffff',
    visualBold: false,
    visualWeight: 400,
  };
  if (!canvas || canvas.width < 2 || canvas.height < 2 || sourceWidthPt <= 0 || sourceHeightPt <= 0) {
    return fallback;
  }

  try {
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return fallback;

    const scaleX = canvas.width / sourceWidthPt;
    const scaleY = canvas.height / sourceHeightPt;

    const x0 = clamp(Math.floor(block.x * scaleX), 0, canvas.width - 1);
    const y0 = clamp(Math.floor(block.y * scaleY), 0, canvas.height - 1);
    const w = clamp(Math.ceil(block.width * scaleX), 1, canvas.width - x0);
    const h = clamp(Math.ceil(block.height * scaleY), 1, canvas.height - y0);

    const data = ctx.getImageData(x0, y0, w, h).data;

    // 1. Estimate background color from outer perimeter pixels (quantized to 8-step buckets)
    const bgBuckets = new Map<string, { count: number; r: number; g: number; b: number }>();
    const addBgPixel = (px: number, py: number) => {
      const idx = (py * w + px) * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const key = `${r >> 3}_${g >> 3}_${b >> 3}`;
      const existing = bgBuckets.get(key);
      if (existing) {
        existing.count += 1;
        existing.r += r;
        existing.g += g;
        existing.b += b;
      } else {
        bgBuckets.set(key, { count: 1, r, g, b });
      }
    };

    for (let x = 0; x < w; x += 1) {
      addBgPixel(x, 0);
      addBgPixel(x, h - 1);
    }
    for (let y = 1; y < h - 1; y += 1) {
      addBgPixel(0, y);
      addBgPixel(w - 1, y);
    }

    let bestBg = { count: 0, r: 255, g: 255, b: 255 };
    for (const bucket of bgBuckets.values()) {
      if (bucket.count > bestBg.count) bestBg = bucket;
    }
    const bgR = bestBg.count > 0 ? bestBg.r / bestBg.count : 255;
    const bgG = bestBg.count > 0 ? bestBg.g / bestBg.count : 255;
    const bgB = bestBg.count > 0 ? bestBg.b / bestBg.count : 255;

    // 2. Find foreground ink pixels that strongly contrast with the background
    let bestInkScore = 0;
    let inkR = 15;
    let inkG = 23;
    let inkB = 42;
    let strongCount = 0;
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;

    const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 2500)));
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        const idx = (y * w + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const dist = Math.hypot(r - bgR, g - bgG, b - bgB);
        if (dist > 60 && dist > bestInkScore) {
          bestInkScore = dist;
          inkR = r;
          inkG = g;
          inkB = b;
        }
      }
    }

    if (bestInkScore > 60) {
      for (let y = 0; y < h; y += step) {
        for (let x = 0; x < w; x += step) {
          const idx = (y * w + x) * 4;
          const r = data[idx];
          const g = data[idx + 1];
          const b = data[idx + 2];
          if (Math.hypot(r - inkR, g - inkG, b - inkB) < 45) {
            sumR += r;
            sumG += g;
            sumB += b;
            strongCount += 1;
          }
        }
      }
    }

    const textColor =
      strongCount > 0
        ? rgbToHex(sumR / strongCount, sumG / strongCount, sumB / strongCount)
        : fallback.textColor;

    // 3. Measure median horizontal glyph stem thickness across middle scanlines to detect bold
    // even when PDF metadata omits bold flags or uses faux-bold!
    let visualBold = false;
    let visualWeight = 400;
    const renderedFontPx = block.fontSize * scaleY;
    if (bestInkScore > 60 && renderedFontPx >= 12 && w >= 12 && h >= 8) {
      const inkThreshold = bestInkScore * 0.45;
      const runLengths: number[] = [];
      const maxStemPx = Math.max(3, renderedFontPx * 0.35);
      const yStart = Math.floor(h * 0.25);
      const yEnd = Math.ceil(h * 0.75);
      const yStep = Math.max(1, Math.floor((yEnd - yStart) / 14));

      for (let y = yStart; y < yEnd; y += yStep) {
        let run = 0;
        for (let x = 0; x < w; x += 1) {
          const idx = (y * w + x) * 4;
          const dist = Math.hypot(data[idx] - bgR, data[idx + 1] - bgG, data[idx + 2] - bgB);
          if (dist >= inkThreshold) {
            run += 1;
          } else if (run > 0) {
            if (run <= maxStemPx) runLengths.push(run);
            run = 0;
          }
        }
        if (run > 0 && run <= maxStemPx) runLengths.push(run);
      }

      if (runLengths.length >= 12) {
        runLengths.sort((a, b) => a - b);
        const medianStemPx = runLengths[Math.floor(runLengths.length * 0.5)];
        const stemRatio = medianStemPx / renderedFontPx;
        if (stemRatio >= 0.155) {
          visualBold = true;
          visualWeight = 800;
        } else if (stemRatio >= 0.118) {
          visualBold = true;
          visualWeight = 700;
        }
      }
    }

    return {
      textColor,
      backgroundColor: rgbToHex(bgR, bgG, bgB),
      visualBold,
      visualWeight,
    };
  } catch {
    return fallback;
  }
}

interface PageViewProps {
  page: PageModel;
  pageNumber: number;
  registerNode: (pageId: string, node: HTMLDivElement | null) => void;
}

export const PageView: React.FC<PageViewProps> = ({
  page,
  pageNumber,
  registerNode,
}) => {
  const zoom = useEditorStore((s) => s.zoom);
  const unit = useEditorStore((s) => s.unit);
  const lang = useEditorStore((s) => s.uiPrefs.language);
  const totalPages = useEditorStore((s) => s.pages.length);
  const activeTool = useEditorStore((s) => s.activeTool);
  const activePageId = useEditorStore((s) => s.activePageId);
  const selectedElementId = useEditorStore((s) => s.selectedElementId);
  const editingElementId = useEditorStore((s) => s.editingElementId);
  const showMargins = useEditorStore((s) => s.showMargins);
  const watermark = useEditorStore((s) => s.watermark);
  const pageNumbers = useEditorStore((s) => s.pageNumbers);
  const activeSearchHighlight = useEditorStore((s) => s.activeSearchHighlight);

  const textDefaults = useEditorStore((s) => s.textDefaults);
  const drawColor = useEditorStore((s) => s.drawColor);
  const drawWidth = useEditorStore((s) => s.drawWidth);
  const highlightColor = useEditorStore((s) => s.highlightColor);

  const setActivePageId = useEditorStore((s) => s.setActivePageId);
  const selectElement = useEditorStore((s) => s.selectElement);
  const setEditingElementId = useEditorStore((s) => s.setEditingElementId);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);
  const addElement = useEditorStore((s) => s.addElement);
  const updateElement = useEditorStore((s) => s.updateElement);
  const updateTableCell = useEditorStore((s) => s.updateTableCell);
  const resizePage = useEditorStore((s) => s.resizePage);
  const replacePdfTextBlock = useEditorStore((s) => s.replacePdfTextBlock);
  const commitHistorySnapshot = useEditorStore((s) => s.commitHistorySnapshot);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const surfaceRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [isVisible, setIsVisible] = useState(false);
  const [detectedBlocks, setDetectedBlocks] = useState<DetectedTextBlock[]>([]);
  const [isResizingLength, setIsResizingLength] = useState(false);
  const [isResizingWidth, setIsResizingWidth] = useState(false);
  const [snapGuides, setSnapGuides] = useState<{ x?: number; y?: number }>({});

  // Draft shape or freehand stroke while dragging
  const [draftShape, setDraftShape] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const [draftStroke, setDraftStroke] = useState<Array<{ x: number; y: number }> | null>(null);

  // Lazy visibility observer so multi-page PDFs only render nearby canvases
  useEffect(() => {
    const el = wrapperRef.current;
    registerNode(page.id, el);
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]) {
          setIsVisible(entries[0].isIntersecting);
        }
      },
      { rootMargin: '700px 0px' }
    );
    obs.observe(el);
    return () => {
      obs.disconnect();
      registerNode(page.id, null);
    };
  }, [page.id, registerNode]);

  // Debounced crisp pdf.js rendering when visible or zoom/rotation changes
  useEffect(() => {
    if (!isVisible || !page.source || !canvasRef.current) return;
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    const timer = window.setTimeout(() => {
      if (cancelled || !canvasRef.current || !page.source) return;
      void (async () => {
        try {
          const task = await renderSourcePageToCanvas(
            page.source!.sourcePdfId,
            page.source!.pageIndex,
            canvasRef.current!,
            PT_TO_PX * zoom,
            page.rotation
          );
          if (cancelled) {
            task?.cancel();
            return;
          }
          renderTask = task;
          await task?.promise;
        } catch {
          // Ignore normal cancellation when zooming quickly
        }
      })();
    }, 45);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      renderTask?.cancel();
    };
  }, [isVisible, page.source, page.rotation, zoom]);

  // Lazily extract editable PDF text blocks when visible in Select or Edit PDF Text mode
  // so clicking directly on PDF text immediately lets you edit it like Word
  useEffect(() => {
    if (
      !isVisible ||
      !page.source ||
      (activeTool !== 'select' && activeTool !== 'edit-pdf-text')
    ) {
      return;
    }
    let cancelled = false;
    void extractPageTextBlocks(
      page.source.sourcePdfId,
      page.source.pageIndex,
      page.rotation
    ).then((blocks) => {
      if (!cancelled) setDetectedBlocks(blocks);
    });
    return () => {
      cancelled = true;
    };
  }, [isVisible, activeTool, page.source, page.rotation]);

  const widthPx = ptToPx(page.widthPt, zoom);
  const heightPx = ptToPx(page.heightPt, zoom);

  // Original PDF canvas dimensions in px (respecting rotation)
  const sourceDisplayWidthPt = page.source
    ? page.rotation === 90 || page.rotation === 270
      ? page.source.originalHeightPt
      : page.source.originalWidthPt
    : 0;
  const sourceDisplayHeightPt = page.source
    ? page.rotation === 90 || page.rotation === 270
      ? page.source.originalWidthPt
      : page.source.originalHeightPt
    : 0;

  const getLocalPt = (clientX: number, clientY: number) => {
    const rect = surfaceRef.current!.getBoundingClientRect();
    return {
      x: pxToPt(clientX - rect.left, zoom),
      y: pxToPt(clientY - rect.top, zoom),
    };
  };

  // Click or drag on the blank page surface
  const handleSurfacePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    setActivePageId(page.id);

    if (activeTool === 'select') {
      selectElement(page.id, null);
      return;
    }

    if (activeTool === 'edit-pdf-text') {
      return;
    }

    const start = getLocalPt(e.clientX, e.clientY);

    if (activeTool === 'text') {
      const boxWidth = Math.min(260, Math.max(120, page.widthPt - start.x - 24));
      const el: TextElement = {
        id: createId('el'),
        type: 'text',
        x: clamp(start.x, 8, page.widthPt - 60),
        y: clamp(start.y - textDefaults.fontSize * 0.5, 8, page.heightPt - 28),
        width: boxWidth,
        height: Math.max(28, textDefaults.fontSize * 1.8),
        opacity: 1,
        text: '',
        fontFamily: textDefaults.fontFamily,
        fontSize: textDefaults.fontSize,
        bold: textDefaults.bold,
        italic: textDefaults.italic,
        underline: textDefaults.underline,
        color: textDefaults.color,
        backgroundColor: textDefaults.backgroundColor,
        align: textDefaults.align,
        lineHeight: 1.35,
      };
      addElement(page.id, el, true);
      setActiveTool('select');
      return;
    }

    if (activeTool === 'draw') {
      e.currentTarget.setPointerCapture(e.pointerId);
      const pts = [start];
      setDraftStroke(pts);

      const onMove = (ev: PointerEvent) => {
        const p = getLocalPt(ev.clientX, ev.clientY);
        pts.push(p);
        setDraftStroke([...pts]);
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        setDraftStroke(null);
        if (pts.length < 2) return;
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const p of pts) {
          minX = Math.min(minX, p.x);
          minY = Math.min(minY, p.y);
          maxX = Math.max(maxX, p.x);
          maxY = Math.max(maxY, p.y);
        }
        const el: DrawingElement = {
          id: createId('el'),
          type: 'drawing',
          x: minX,
          y: minY,
          width: Math.max(8, maxX - minX),
          height: Math.max(8, maxY - minY),
          opacity: 1,
          points: pts.map((p) => ({ x: p.x - minX, y: p.y - minY })),
          strokeColor: drawColor,
          strokeWidth: drawWidth,
        };
        addElement(page.id, el);
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      return;
    }

    // Drag-to-draw shapes: rect, ellipse, line, highlight, whiteout, redact
    if (
      activeTool === 'rect' ||
      activeTool === 'ellipse' ||
      activeTool === 'line' ||
      activeTool === 'highlight' ||
      activeTool === 'whiteout' ||
      activeTool === 'redact'
    ) {
      e.currentTarget.setPointerCapture(e.pointerId);
      let currentRect = { x: start.x, y: start.y, width: 1, height: 1 };
      setDraftShape(currentRect);

      const onMove = (ev: PointerEvent) => {
        const cur = getLocalPt(ev.clientX, ev.clientY);
        currentRect = {
          x: Math.min(start.x, cur.x),
          y: Math.min(start.y, cur.y),
          width: Math.max(4, Math.abs(cur.x - start.x)),
          height: Math.max(4, Math.abs(cur.y - start.y)),
        };
        setDraftShape(currentRect);
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        setDraftShape(null);

        if (currentRect.width < 6 && currentRect.height < 6) {
          currentRect = {
            x: start.x,
            y: start.y,
            width: activeTool === 'line' ? 140 : 120,
            height: activeTool === 'highlight' || activeTool === 'redact' ? 18 : activeTool === 'line' ? 10 : 60,
          };
        }

        const shapeEl: ShapeElement =
          activeTool === 'whiteout'
            ? {
                id: createId('el'),
                type: 'shape',
                shapeKind: 'whiteout',
                ...currentRect,
                opacity: 1,
                fillColor: '#ffffff',
                strokeColor: 'transparent',
                strokeWidth: 0,
              }
            : activeTool === 'redact'
            ? {
                id: createId('el'),
                type: 'shape',
                shapeKind: 'redact',
                ...currentRect,
                opacity: 1,
                fillColor: '#000000',
                strokeColor: 'transparent',
                strokeWidth: 0,
              }
            : activeTool === 'highlight'
            ? {
                id: createId('el'),
                type: 'shape',
                shapeKind: 'highlight',
                ...currentRect,
                opacity: 0.4,
                fillColor: highlightColor,
                strokeColor: 'transparent',
                strokeWidth: 0,
              }
            : activeTool === 'line'
            ? {
                id: createId('el'),
                type: 'shape',
                shapeKind: 'line',
                ...currentRect,
                height: Math.max(8, currentRect.height),
                opacity: 1,
                fillColor: 'transparent',
                strokeColor: '#1e293b',
                strokeWidth: 2,
              }
            : {
                id: createId('el'),
                type: 'shape',
                shapeKind: activeTool,
                ...currentRect,
                opacity: 1,
                fillColor: 'transparent',
                strokeColor: '#2563eb',
                strokeWidth: 2,
              };

        addElement(page.id, shapeEl);
        if (activeTool !== 'highlight' && activeTool !== 'whiteout' && activeTool !== 'redact') {
          setActiveTool('select');
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    }
  };

  // Drag an existing element — for text elements, a simple click (without dragging) immediately starts editing like Word!
  const startElementDrag = (
    e: React.PointerEvent,
    el: PageElement,
    forceDrag = false
  ) => {
    if (e.button !== 0 || (!forceDrag && editingElementId === el.id)) return;
    if (forceDrag) {
      e.preventDefault();
    }
    e.stopPropagation();
    selectElement(page.id, el.id);

    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const origX = el.x;
    const origY = el.y;
    const stateBefore = useEditorStore.getState();
    const snapshot = {
      title: stateBefore.title,
      pages: structuredClone(stateBefore.pages),
    };
    let moved = false;

    const onMove = (ev: PointerEvent) => {
      const dxPx = ev.clientX - startClientX;
      const dyPx = ev.clientY - startClientY;
      if (!moved && Math.hypot(dxPx, dyPx) > 3) {
        moved = true;
      }
      if (moved) {
        const dxPt = pxToPt(dxPx, zoom);
        const dyPt = pxToPt(dyPx, zoom);
        let nextX = clamp(origX + dxPt, -el.width + 16, page.widthPt - 16);
        let nextY = clamp(origY + dyPt, -el.height + 16, page.heightPt - 16);

        // Smart magnetic alignment snap guides (hold Alt to disable temporarily)
        const guides: { x?: number; y?: number } = {};
        if (!ev.altKey) {
          const SNAP = 4;
          const xTargets = [
            page.margins.left,
            page.widthPt / 2,
            page.widthPt - page.margins.right,
          ];
          const yTargets = [
            page.margins.top,
            page.heightPt / 2,
            page.heightPt - page.margins.bottom,
          ];
          for (const sib of page.elements) {
            if (sib.id === el.id) continue;
            xTargets.push(sib.x, sib.x + sib.width / 2, sib.x + sib.width);
            yTargets.push(sib.y, sib.y + sib.height / 2, sib.y + sib.height);
          }

          for (const tx of xTargets) {
            if (Math.abs(nextX - tx) < SNAP) {
              nextX = tx;
              guides.x = tx;
              break;
            }
            if (Math.abs(nextX + el.width / 2 - tx) < SNAP) {
              nextX = tx - el.width / 2;
              guides.x = tx;
              break;
            }
            if (Math.abs(nextX + el.width - tx) < SNAP) {
              nextX = tx - el.width;
              guides.x = tx;
              break;
            }
          }

          for (const ty of yTargets) {
            if (Math.abs(nextY - ty) < SNAP) {
              nextY = ty;
              guides.y = ty;
              break;
            }
            if (Math.abs(nextY + el.height / 2 - ty) < SNAP) {
              nextY = ty - el.height / 2;
              guides.y = ty;
              break;
            }
            if (Math.abs(nextY + el.height - ty) < SNAP) {
              nextY = ty - el.height;
              guides.y = ty;
              break;
            }
          }
        }
        setSnapGuides(guides);

        updateElement(
          page.id,
          el.id,
          {
            x: nextX,
            y: nextY,
            ...(el.type === 'text' ? { styleModified: true } : {}),
          },
          false
        );
      }
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setSnapGuides({});
      if (moved) {
        commitHistorySnapshot(snapshot);
      } else if (!forceDrag && el.type === 'text') {
        // Instant single-click Word-style editing!
        setEditingElementId(el.id);
      }
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Rotate an existing element via its circular rotation handle
  const startElementRotate = (e: React.PointerEvent, el: PageElement) => {
    e.preventDefault();
    e.stopPropagation();
    const rect = surfaceRef.current!.getBoundingClientRect();
    const centerClientX = rect.left + ptToPx(el.x + el.width / 2, zoom);
    const centerClientY = rect.top + ptToPx(el.y + el.height / 2, zoom);
    const stateBefore = useEditorStore.getState();
    const snapshot = {
      title: stateBefore.title,
      pages: structuredClone(stateBefore.pages),
    };

    const onMove = (ev: PointerEvent) => {
      const angleRad = Math.atan2(ev.clientY - centerClientY, ev.clientX - centerClientX);
      let deg = Math.round((angleRad * 180) / Math.PI - 90);
      if (deg < -180) deg += 360;
      if (deg > 180) deg -= 360;
      // Gentle snap to 0, ±90, ±180 within 5 degrees
      for (const cardinal of [-180, -90, 0, 90, 180]) {
        if (Math.abs(deg - cardinal) <= 5) {
          deg = cardinal === -180 ? 180 : cardinal;
          break;
        }
      }
      updateElement(
        page.id,
        el.id,
        { rotation: deg, ...(el.type === 'text' ? { styleModified: true } : {}) },
        false
      );
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      commitHistorySnapshot(snapshot);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Resize an existing element via its corner handles or full-edge side bars
  const startElementResize = (
    e: React.PointerEvent,
    el: PageElement,
    dir: ResizeHandle
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const startClientX = e.clientX;
    const startClientY = e.clientY;
    const orig = { x: el.x, y: el.y, width: el.width, height: el.height };
    const stateBefore = useEditorStore.getState();
    const snapshot = {
      title: stateBefore.title,
      pages: structuredClone(stateBefore.pages),
    };

    const onMove = (ev: PointerEvent) => {
      const dx = pxToPt(ev.clientX - startClientX, zoom);
      const dy = pxToPt(ev.clientY - startClientY, zoom);
      let { x, y, width, height } = orig;

      if (dir.includes('e')) width = Math.max(24, orig.width + dx);
      if (dir.includes('s')) height = Math.max(16, orig.height + dy);
      if (dir.includes('w')) {
        const nextW = Math.max(24, orig.width - dx);
        x = orig.x + (orig.width - nextW);
        width = nextW;
      }
      if (dir.includes('n')) {
        const nextH = Math.max(16, orig.height - dy);
        y = orig.y + (orig.height - nextH);
        height = nextH;
      }

      if (el.type === 'image' && ev.shiftKey) {
        height = width / el.aspectRatio;
      }

      updateElement(
        page.id,
        el.id,
        {
          x,
          y,
          width,
          height,
          ...(el.type === 'text' ? { styleModified: true } : {}),
        },
        false
      );
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      commitHistorySnapshot(snapshot);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Drag the bottom grip handle to change page length directly!
  const startPageLengthResize = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setActivePageId(page.id);
    setIsResizingLength(true);

    const startClientY = e.clientY;
    const origHeight = page.heightPt;
    const stateBefore = useEditorStore.getState();
    const snapshot = {
      title: stateBefore.title,
      pages: structuredClone(stateBefore.pages),
    };

    const onMove = (ev: PointerEvent) => {
      const dyPt = pxToPt(ev.clientY - startClientY, zoom);
      resizePage(page.id, page.widthPt, origHeight + dyPt, false, false);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setIsResizingLength(false);
      commitHistorySnapshot(snapshot);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  // Drag the right grip handle to change page width directly!
  const startPageWidthResize = (e: React.PointerEvent) => {
    e.stopPropagation();
    e.preventDefault();
    setActivePageId(page.id);
    setIsResizingWidth(true);

    const startClientX = e.clientX;
    const origWidth = page.widthPt;
    const stateBefore = useEditorStore.getState();
    const snapshot = {
      title: stateBefore.title,
      pages: structuredClone(stateBefore.pages),
    };

    const onMove = (ev: PointerEvent) => {
      const dxPt = pxToPt(ev.clientX - startClientX, zoom);
      resizePage(page.id, origWidth + dxPt, page.heightPt, false, false);
    };

    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      setIsResizingWidth(false);
      commitHistorySnapshot(snapshot);
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const isActivePage = activePageId === page.id;

  const surfaceCursor =
    activeTool === 'text'
      ? 'cursor-text'
      : activeTool === 'draw' ||
        activeTool === 'rect' ||
        activeTool === 'ellipse' ||
        activeTool === 'line' ||
        activeTool === 'highlight' ||
        activeTool === 'whiteout' ||
        activeTool === 'redact'
      ? 'cursor-crosshair'
      : 'cursor-default';

  return (
    <div ref={wrapperRef} className="flex flex-col items-center">
      {/* Page header strip */}
      <div
        className="flex items-center justify-between text-[11px] text-slate-500 mb-1.5 px-1"
        style={{ width: widthPx }}
      >
        <span className={isActivePage ? 'font-semibold text-blue-700' : ''}>
          {page.source
            ? tf(lang, 'pageHeaderPdf', { n: pageNumber })
            : tf(lang, 'pageHeaderDoc', { n: pageNumber })}
        </span>
        <span>
          {formatUnitValue(page.widthPt, unit)} × {formatUnitValue(page.heightPt, unit)}
        </span>
      </div>

      {/* Main Page Surface + Right Width Handle */}
      <div className="relative flex items-center">
        <div
          ref={surfaceRef}
          data-pdf-page="true"
          onPointerDown={handleSurfacePointerDown}
          className={`relative page-shadow transition-shadow ${surfaceCursor} ${
            isActivePage ? 'ring-2 ring-blue-500/70' : 'ring-1 ring-slate-300/80'
          }`}
          style={{
            width: widthPx,
            height: heightPx,
            backgroundColor: page.backgroundColor,
          }}
        >
          {/* Clipped Base Layer: PDF Canvas + Margin Guides + Whiteout Masks (keeps floating Move/Resize controls unclipped!) */}
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            {page.source && isVisible && (
              <canvas
                ref={canvasRef}
                className="absolute top-0 left-0 pointer-events-none"
                style={{
                  width: ptToPx(sourceDisplayWidthPt, zoom),
                  height: ptToPx(sourceDisplayHeightPt, zoom),
                }}
              />
            )}

            {showMargins && (
              <div
                className="absolute pointer-events-none border border-dashed border-sky-400/40"
                style={{
                  top: ptToPx(page.margins.top, zoom),
                  right: ptToPx(page.margins.right, zoom),
                  bottom: ptToPx(page.margins.bottom, zoom),
                  left: ptToPx(page.margins.left, zoom),
                }}
              />
            )}

            {page.elements.map((el) =>
              el.type === 'text' &&
              el.isPdfReplacement &&
              el.originalMask &&
              el.backgroundColor &&
              el.backgroundColor !== 'transparent' ? (
                <div
                  key={`mask_${el.id}`}
                  className="absolute pointer-events-none"
                  style={{
                    left: ptToPx(el.originalMask.x - 0.5, zoom),
                    top: ptToPx(el.originalMask.y - 0.5, zoom),
                    width: ptToPx(el.originalMask.width + 1, zoom),
                    height: ptToPx(el.originalMask.height + 1, zoom),
                    backgroundColor: el.backgroundColor,
                    opacity: el.opacity,
                  }}
                />
              ) : null
            )}

            {/* Live Watermark Preview */}
            {watermark.enabled && watermark.text.trim() && (
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none select-none overflow-hidden">
                <span
                  style={{
                    color: watermark.color,
                    opacity: watermark.opacity,
                    fontSize: ptToPx(watermark.fontSize, zoom),
                    fontWeight: 700,
                    transform: 'rotate(-35deg)',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {watermark.text}
                </span>
              </div>
            )}

            {/* Live Page Number Footer Preview */}
            {pageNumbers.enabled && (
              <div
                dir={pageNumbers.format === 'hebrew' ? 'rtl' : 'ltr'}
                className="absolute left-8 right-8 bottom-3 pointer-events-none select-none"
                style={{
                  color: pageNumbers.color,
                  fontSize: ptToPx(pageNumbers.fontSize, zoom),
                  textAlign:
                    pageNumbers.position === 'bottom-left'
                      ? 'left'
                      : pageNumbers.position === 'bottom-right'
                      ? 'right'
                      : 'center',
                }}
              >
                {pageNumbers.format === 'number-only'
                  ? `${pageNumber}`
                  : pageNumbers.format === 'hebrew'
                  ? `עמוד ${pageNumber} מתוך ${totalPages}`
                  : `Page ${pageNumber} of ${totalPages}`}
              </div>
            )}

            {/* Smart Snap Alignment Guides */}
            {snapGuides.x !== undefined && (
              <div
                className="absolute top-0 bottom-0 w-[1px] bg-fuchsia-500/90 pointer-events-none z-40"
                style={{ left: ptToPx(snapGuides.x, zoom) }}
              />
            )}
            {snapGuides.y !== undefined && (
              <div
                className="absolute left-0 right-0 h-[1px] bg-fuchsia-500/90 pointer-events-none z-40"
                style={{ top: ptToPx(snapGuides.y, zoom) }}
              />
            )}

            {/* Active Search Match Highlight */}
            {activeSearchHighlight && activeSearchHighlight.pageId === page.id && (
              <div
                className="absolute pointer-events-none rounded bg-amber-400/40 ring-2 ring-amber-500 z-30"
                style={{
                  left: ptToPx(activeSearchHighlight.x - 2, zoom),
                  top: ptToPx(activeSearchHighlight.y - 2, zoom),
                  width: ptToPx(activeSearchHighlight.width + 4, zoom),
                  height: ptToPx(activeSearchHighlight.height + 4, zoom),
                }}
              />
            )}
          </div>

          {/* Instant Click-to-Edit Detected PDF Text Blocks (seamless in Select mode, outlined in Edit PDF Text mode) */}
          {(activeTool === 'select' || activeTool === 'edit-pdf-text') &&
            page.source &&
            detectedBlocks.length > 0 && (
              <div className="absolute inset-0 z-10 overflow-hidden pointer-events-none">
                {detectedBlocks
                  .filter((b) => !page.replacedBlockIds.includes(b.id))
                  .map((block) => (
                    <button
                      key={block.id}
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        const sampled = sampleBlockStyleFromCanvas(
                          canvasRef.current,
                          block,
                          sourceDisplayWidthPt,
                          sourceDisplayHeightPt
                        );
                        replacePdfTextBlock(page.id, block, sampled);
                      }}
                      title={tf(lang, 'clickToEditBlock', { text: block.text })}
                      className={`pointer-events-auto absolute transition-colors cursor-text rounded-[2px] ${
                        activeTool === 'edit-pdf-text'
                          ? 'border border-dashed border-blue-500/75 bg-blue-500/5 hover:bg-blue-500/20 hover:border-blue-600'
                          : 'border border-transparent hover:border-blue-400/70 hover:bg-blue-500/10'
                      }`}
                      style={{
                        left: ptToPx(block.x, zoom),
                        top: ptToPx(block.y, zoom),
                        width: ptToPx(block.width, zoom),
                        height: ptToPx(block.height, zoom),
                      }}
                    />
                  ))}
              </div>
            )}

          {/* Interactive User Elements Layer */}
          {page.elements.map((el) => {
            const isSelected = selectedElementId === el.id;
            const isEditing = editingElementId === el.id;

            return (
              <div
                key={el.id}
                onPointerDown={(e) => startElementDrag(e, el)}
                onDoubleClick={(e) => {
                  e.stopPropagation();
                  if (el.type === 'text') {
                    selectElement(page.id, el.id);
                    setEditingElementId(el.id);
                  }
                }}
                className={`absolute group ${
                  isSelected ? 'z-20' : 'z-10'
                } ${el.type === 'text' ? 'cursor-text' : 'cursor-move'}`}
                style={{
                  left: ptToPx(el.x, zoom),
                  top: ptToPx(el.y, zoom),
                  width: ptToPx(el.width, zoom),
                  height: ptToPx(el.height, zoom),
                  opacity: el.opacity,
                  transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
                  transformOrigin: 'center center',
                }}
              >
                {/* Selection outline */}
                <div
                  className={`absolute -inset-[1px] pointer-events-none rounded-[2px] ${
                    isSelected
                      ? 'ring-2 ring-blue-500'
                      : 'group-hover:ring-1 group-hover:ring-blue-400/60'
                  }`}
                />

                {/* Top Floating Move & Widen Bar for selected/editing text boxes */}
                {el.type === 'text' && isSelected && (
                  <div
                    className={`absolute flex items-center gap-1 z-30 select-none ${
                      el.direction === 'rtl' ? 'right-0' : 'left-0'
                    } ${el.y < 26 ? 'top-full mt-1' : '-top-7'}`}
                  >
                    <div
                      onPointerDown={(e) => startElementDrag(e, el, true)}
                      title={t(lang, 'moveBoxTitle')}
                      className="px-2 py-1 rounded-md bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-semibold flex items-center gap-1 cursor-grab active:cursor-grabbing shadow-md whitespace-nowrap"
                    >
                      <Move className="w-3 h-3" />
                      <span>{t(lang, 'move')}</span>
                    </div>
                    <button
                      type="button"
                      onPointerDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        const step = 80;
                        if (el.direction === 'rtl') {
                          const rightEdge = el.x + el.width;
                          const nextX = Math.max(12, el.x - step);
                          updateElement(
                            page.id,
                            el.id,
                            { x: nextX, width: rightEdge - nextX, styleModified: true },
                            true
                          );
                        } else {
                          const nextW = Math.min(page.widthPt - el.x - 12, el.width + step);
                          updateElement(
                            page.id,
                            el.id,
                            { width: nextW, styleModified: true },
                            true
                          );
                        }
                      }}
                      title={t(lang, 'widerBoxTitle')}
                      className="px-1.5 py-1 rounded-md bg-white hover:bg-blue-50 text-blue-700 border border-blue-300 text-[11px] font-semibold flex items-center gap-1 shadow-sm cursor-pointer whitespace-nowrap"
                    >
                      <ArrowLeftRight className="w-3 h-3" />
                      <span>{t(lang, 'wider')}</span>
                    </button>
                  </div>
                )}

                {/* Draggable top border strip so grabbing near the top edge moves the box effortlessly */}
                {el.type === 'text' && isSelected && (
                  <div
                    onPointerDown={(e) => startElementDrag(e, el, true)}
                    title={t(lang, 'dragBorderTitle')}
                    className="absolute -top-1.5 left-2 right-2 h-2.5 cursor-grab active:cursor-grabbing z-20"
                  />
                )}

                {/* Render by element type */}
                {el.type === 'text' && (
                  <RichTextBox
                    pageId={page.id}
                    el={el}
                    zoom={zoom}
                    isEditing={isEditing}
                    onChange={(patch) => updateElement(page.id, el.id, patch)}
                    onEndEditing={() => setEditingElementId(null)}
                  />
                )}

                {el.type === 'image' && (
                  <img
                    src={el.dataUrl}
                    alt="Inserted graphic"
                    draggable={false}
                    className="w-full h-full object-fill pointer-events-none select-none"
                  />
                )}

                {el.type === 'shape' && (
                  <div className="w-full h-full pointer-events-none">
                    {el.shapeKind === 'line' ? (
                      <svg className="w-full h-full overflow-visible">
                        <line
                          x1="0"
                          y1="50%"
                          x2="100%"
                          y2="50%"
                          stroke={el.strokeColor}
                          strokeWidth={Math.max(1, ptToPx(el.strokeWidth, zoom))}
                        />
                      </svg>
                    ) : el.shapeKind === 'ellipse' ? (
                      <div
                        className="w-full h-full rounded-full"
                        style={{
                          backgroundColor: el.fillColor,
                          border:
                            el.strokeColor !== 'transparent' && el.strokeWidth > 0
                              ? `${ptToPx(el.strokeWidth, zoom)}px solid ${el.strokeColor}`
                              : 'none',
                        }}
                      />
                    ) : (
                      <div
                        className="w-full h-full"
                        style={{
                          backgroundColor: el.fillColor,
                          border:
                            el.strokeColor !== 'transparent' && el.strokeWidth > 0
                              ? `${ptToPx(el.strokeWidth, zoom)}px solid ${el.strokeColor}`
                              : 'none',
                        }}
                      />
                    )}
                  </div>
                )}

                {el.type === 'drawing' && (
                  <svg
                    className="w-full h-full overflow-visible pointer-events-none"
                    viewBox={`0 0 ${Math.max(1, el.width)} ${Math.max(1, el.height)}`}
                    preserveAspectRatio="none"
                  >
                    <polyline
                      fill="none"
                      stroke={el.strokeColor}
                      strokeWidth={el.strokeWidth}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={el.points.map((p) => `${p.x},${p.y}`).join(' ')}
                    />
                  </svg>
                )}

                {el.type === 'table' && (
                  <div className="w-full h-full bg-white overflow-hidden">
                    <table
                      className="w-full h-full border-collapse table-fixed"
                      style={{
                        fontFamily: cssFontFamily(el.fontFamily),
                        fontSize: ptToPx(el.fontSize, zoom),
                        color: el.textColor,
                      }}
                    >
                      <tbody>
                        {el.cells.map((rowCells, rIdx) => (
                          <tr key={rIdx}>
                            {rowCells.map((cellVal, cIdx) => (
                              <td
                                key={cIdx}
                                className="p-0 align-middle"
                                style={{
                                  border: `1px solid ${el.borderColor}`,
                                  backgroundColor:
                                    rIdx === 0 && el.headerRow ? el.headerBgColor : '#ffffff',
                                }}
                              >
                                <input
                                  type="text"
                                  dir="auto"
                                  value={cellVal}
                                  onPointerDown={(e) => {
                                    e.stopPropagation();
                                    selectElement(page.id, el.id);
                                  }}
                                  onChange={(e) =>
                                    updateTableCell(page.id, el.id, rIdx, cIdx, e.target.value)
                                  }
                                  className="w-full h-full px-1.5 py-0.5 bg-transparent outline-none select-text"
                                  style={{
                                    fontFamily: 'inherit',
                                    fontSize: 'inherit',
                                    color: 'inherit',
                                    fontWeight: rIdx === 0 && el.headerRow ? 700 : 400,
                                  }}
                                />
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Easy-to-grab Left & Right full-edge resize strips + corner handles + rotation handle */}
                {isSelected && (
                  <>
                    <div
                      onPointerDown={(e) => startElementResize(e, el, 'w')}
                      title={t(lang, 'resizeLeftEdgeTitle')}
                      className="absolute top-0 bottom-0 -left-2 w-4 cursor-ew-resize z-30 flex items-center justify-center group/edge"
                    >
                      <div className="w-1.5 h-5 max-h-[85%] rounded-full bg-white border-2 border-blue-600 shadow-xs group-hover/edge:bg-blue-600 group-hover/edge:scale-110 transition-transform" />
                    </div>
                    <div
                      onPointerDown={(e) => startElementResize(e, el, 'e')}
                      title={t(lang, 'resizeRightEdgeTitle')}
                      className="absolute top-0 bottom-0 -right-2 w-4 cursor-ew-resize z-30 flex items-center justify-center group/edge"
                    >
                      <div className="w-1.5 h-5 max-h-[85%] rounded-full bg-white border-2 border-blue-600 shadow-xs group-hover/edge:bg-blue-600 group-hover/edge:scale-110 transition-transform" />
                    </div>

                    {CORNER_HANDLES.map((h) => (
                      <div
                        key={h.dir}
                        onPointerDown={(e) => startElementResize(e, el, h.dir)}
                        className="absolute w-3 h-3 bg-white border-2 border-blue-600 rounded-xs shadow-xs hover:bg-blue-600 hover:scale-110 transition-transform z-30"
                        style={{ ...h.style, cursor: h.cursor }}
                      />
                    ))}

                    {el.type !== 'table' && (
                      <div
                        onPointerDown={(e) => startElementRotate(e, el)}
                        title={tf(lang, 'rotateHandleTitle', { deg: el.rotation ?? 0 })}
                        className="absolute -bottom-7 left-1/2 -translate-x-1/2 w-5 h-5 rounded-full bg-white hover:bg-blue-600 text-blue-600 hover:text-white border-2 border-blue-600 shadow-sm flex items-center justify-center cursor-grab active:cursor-grabbing z-30"
                      >
                        <RotateCw className="w-2.5 h-2.5" />
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}

          {/* Draft shape rubberband while drawing */}
          {draftShape && (
            <div
              className="absolute pointer-events-none border-2 border-dashed border-blue-500 bg-blue-500/10 z-30"
              style={{
                left: ptToPx(draftShape.x, zoom),
                top: ptToPx(draftShape.y, zoom),
                width: ptToPx(draftShape.width, zoom),
                height: ptToPx(draftShape.height, zoom),
                borderRadius: activeTool === 'ellipse' ? '9999px' : '2px',
              }}
            />
          )}

          {/* Draft freehand stroke while drawing */}
          {draftStroke && draftStroke.length > 1 && (
            <svg
              className="absolute inset-0 w-full h-full pointer-events-none z-30"
              viewBox={`0 0 ${page.widthPt} ${page.heightPt}`}
            >
              <polyline
                fill="none"
                stroke={drawColor}
                strokeWidth={drawWidth}
                strokeLinecap="round"
                strokeLinejoin="round"
                points={draftStroke.map((p) => `${p.x},${p.y}`).join(' ')}
              />
            </svg>
          )}
        </div>

        {/* Direct Canvas Page-Width Resize Handle */}
        <div
          onPointerDown={startPageWidthResize}
          title={t(lang, 'dragWidthTitle')}
          className={`ml-1.5 py-3 px-1 rounded-full flex flex-col items-center justify-center gap-1 text-[10px] font-medium cursor-ew-resize select-none transition-all ${
            isResizingWidth
              ? 'bg-blue-600 text-white shadow-md scale-105'
              : 'bg-white/90 hover:bg-blue-50 text-slate-500 hover:text-blue-700 border border-slate-200 hover:border-blue-300 shadow-xs'
          }`}
        >
          <GripVertical className="w-3.5 h-3.5" />
          {isResizingWidth && (
            <span className="whitespace-nowrap px-1">
              {formatUnitValue(page.widthPt, unit)}
            </span>
          )}
        </div>
      </div>

      {/* Direct Canvas Page-Length Resize Handle */}
      <div
        onPointerDown={startPageLengthResize}
        title={t(lang, 'dragLengthTitle')}
        className={`mt-1.5 px-3 py-1 rounded-full flex items-center gap-1.5 text-[11px] font-medium cursor-ns-resize select-none transition-all ${
          isResizingLength
            ? 'bg-blue-600 text-white shadow-md scale-105'
            : 'bg-white/90 hover:bg-blue-50 text-slate-500 hover:text-blue-700 border border-slate-200 hover:border-blue-300 shadow-xs'
        }`}
      >
        <GripHorizontal className="w-3.5 h-3.5" />
        <span>
          {isResizingLength
            ? tf(lang, 'lengthValue', { v: formatUnitValue(page.heightPt, unit) })
            : t(lang, 'dragToChangeLength')}
        </span>
      </div>
    </div>
  );
};
