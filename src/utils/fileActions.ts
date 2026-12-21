import { loadPdfFile, renderSourcePageToCanvas } from '../pdf/pdfLoader';
import { exportDocumentToPdf } from '../pdf/pdfExporter';
import { useEditorStore } from '../store/useEditorStore';
import { PAGE_PRESETS, type ImageElement, type PageModel } from '../types/editor';
import { createId, cssFontFamily } from './units';
import { t, tf } from './i18n';

export async function openPdfFile(file: File, append = false): Promise<void> {
  const store = useEditorStore.getState();
  store.setIsLoadingPdf(true);
  try {
    const { title, pages } = await loadPdfFile(file);
    store.loadImportedDocument(title, pages, append);
    const lang = store.uiPrefs.language;
    store.pushToast(
      append
        ? tf(lang, 'toastAppendedPdf', { n: pages.length, name: file.name })
        : tf(lang, 'toastOpenedPdf', { n: pages.length, name: file.name }),
      'success'
    );
  } catch (err) {
    console.error('Failed to open PDF:', err);
    store.pushToast(
      tf(store.uiPrefs.language, 'toastOpenPdfError', { name: file.name }),
      'error'
    );
  } finally {
    store.setIsLoadingPdf(false);
  }
}

export async function createImageElementFromFile(
  file: File,
  pageWidthPt: number,
  pageHeightPt: number,
  dropXPt?: number,
  dropYPt?: number
): Promise<ImageElement> {
  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  // Normalize non-PNG/JPEG formats (e.g. WebP) to PNG via an offscreen canvas so pdf-lib always embeds cleanly
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Invalid image file'));
    el.src = rawDataUrl;
  });

  let finalDataUrl = rawDataUrl;
  let mimeType: 'image/png' | 'image/jpeg' =
    file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';

  if (file.type !== 'image/png' && file.type !== 'image/jpeg') {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0);
      finalDataUrl = canvas.toDataURL('image/png');
      mimeType = 'image/png';
    }
  }

  const aspectRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const maxWidth = Math.min(pageWidthPt * 0.65, 320);
  const width = Math.min(maxWidth, img.naturalWidth * 0.75);
  const height = width / aspectRatio;
  const x =
    dropXPt !== undefined
      ? Math.max(12, Math.min(pageWidthPt - width - 12, dropXPt - width / 2))
      : (pageWidthPt - width) / 2;
  const y =
    dropYPt !== undefined
      ? Math.max(12, Math.min(pageHeightPt - height - 12, dropYPt - height / 2))
      : Math.min(120, Math.max(24, (pageHeightPt - height) / 2));

  return {
    id: createId('el'),
    type: 'image',
    x,
    y,
    width,
    height,
    opacity: 1,
    dataUrl: finalDataUrl,
    mimeType,
    aspectRatio,
  };
}

/**
 * Convert one or more selected images into full PDF pages (Images -> PDF).
 */
export async function importImagesAsPages(files: File[]): Promise<void> {
  const imageFiles = files.filter((f) => f.type.startsWith('image/'));
  if (imageFiles.length === 0) return;

  const store = useEditorStore.getState();
  const a4 = PAGE_PRESETS[0];
  const createdPages: PageModel[] = [];

  for (const file of imageFiles) {
    try {
      const el = await createImageElementFromFile(file, a4.widthPt, a4.heightPt);
      // Fit image generously inside A4 margins while keeping aspect ratio
      const maxW = a4.widthPt - 48;
      const maxH = a4.heightPt - 48;
      let w = maxW;
      let h = w / el.aspectRatio;
      if (h > maxH) {
        h = maxH;
        w = h * el.aspectRatio;
      }
      el.width = w;
      el.height = h;
      el.x = (a4.widthPt - w) / 2;
      el.y = (a4.heightPt - h) / 2;

      createdPages.push({
        id: createId('page'),
        widthPt: a4.widthPt,
        heightPt: a4.heightPt,
        originalWidthPt: a4.widthPt,
        originalHeightPt: a4.heightPt,
        rotation: 0,
        backgroundColor: '#ffffff',
        margins: { top: 24, right: 24, bottom: 24, left: 24 },
        elements: [el],
        replacedBlockIds: [],
      });
    } catch {
      // Skip invalid image
    }
  }

  if (createdPages.length > 0) {
    store.loadImportedDocument(store.title, createdPages, true);
    store.pushToast(
      tf(store.uiPrefs.language, 'toastAddedImagePages', { n: createdPages.length }),
      'success'
    );
  }
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export async function exportCurrentDocument(
  subsetPages?: PageModel[],
  filenameSuffix = ''
): Promise<void> {
  const store = useEditorStore.getState();
  if (store.isExporting) return;
  const pagesToExport = subsetPages && subsetPages.length > 0 ? subsetPages : store.pages;
  store.setIsExporting(true);
  try {
    const bytes = await exportDocumentToPdf(store.title, pagesToExport, {
      watermark: store.watermark,
      pageNumbers: store.pageNumbers,
    });
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
    const baseName = (store.title.trim() || 'document')
      .replace(/\.pdf$/i, '')
      .replace(/[<>:"/\\|?*]+/g, '_');
    const finalName = `${baseName}${filenameSuffix}.pdf`;
    downloadBlob(blob, finalName);
    store.pushToast(
      tf(store.uiPrefs.language, 'toastExportedPdf', { name: finalName }),
      'success'
    );
  } catch (err) {
    console.error('Export failed:', err);
    store.pushToast(t(store.uiPrefs.language, 'toastExportFailed'), 'error');
  } finally {
    store.setIsExporting(false);
  }
}

/**
 * Print the current document directly from the exported PDF using a hidden iframe.
 */
export async function printCurrentDocument(): Promise<void> {
  const store = useEditorStore.getState();
  if (store.isExporting) return;
  store.setIsExporting(true);
  try {
    const bytes = await exportDocumentToPdf(store.title, store.pages, {
      watermark: store.watermark,
      pageNumbers: store.pageNumbers,
    });
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.src = url;
    document.body.appendChild(iframe);
    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        window.open(url, '_blank');
      }
      setTimeout(() => {
        iframe.remove();
        URL.revokeObjectURL(url);
      }, 60_000);
    };
  } catch (err) {
    console.error('Print failed:', err);
    store.pushToast(t(store.uiPrefs.language, 'toastPrintFailed'), 'error');
  } finally {
    store.setIsExporting(false);
  }
}

/**
 * Export a single page (including imported PDF background + overlays) as a crisp 2x PNG image.
 */
export async function exportPageAsPng(pageId: string): Promise<void> {
  const store = useEditorStore.getState();
  const pageIdx = store.pages.findIndex((p) => p.id === pageId);
  const page = store.pages[pageIdx];
  if (!page) return;

  const scale = 2;
  const pxPerPt = (96 / 72) * scale;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(page.widthPt * pxPerPt));
  canvas.height = Math.max(1, Math.round(page.heightPt * pxPerPt));
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = page.backgroundColor || '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  if (page.source) {
    const tmp = document.createElement('canvas');
    const task = await renderSourcePageToCanvas(
      page.source.sourcePdfId,
      page.source.pageIndex,
      tmp,
      pxPerPt / Math.min(window.devicePixelRatio || 1, 2),
      page.rotation
    );
    await task?.promise;
    const srcW =
      page.rotation === 90 || page.rotation === 270
        ? page.source.originalHeightPt
        : page.source.originalWidthPt;
    const srcH =
      page.rotation === 90 || page.rotation === 270
        ? page.source.originalWidthPt
        : page.source.originalHeightPt;
    ctx.drawImage(tmp, 0, 0, srcW * pxPerPt, srcH * pxPerPt);
  }

  for (const el of page.elements) {
    ctx.save();
    ctx.globalAlpha = el.opacity;
    if (el.rotation) {
      const cx = (el.x + el.width / 2) * pxPerPt;
      const cy = (el.y + el.height / 2) * pxPerPt;
      ctx.translate(cx, cy);
      ctx.rotate((el.rotation * Math.PI) / 180);
      ctx.translate(-cx, -cy);
    }
    if (el.type === 'text') {
      if (el.backgroundColor && el.backgroundColor !== 'transparent') {
        const m = el.isPdfReplacement && el.originalMask ? el.originalMask : el;
        ctx.fillStyle = el.backgroundColor;
        ctx.fillRect(m.x * pxPerPt, m.y * pxPerPt, m.width * pxPerPt, m.height * pxPerPt);
      }
      ctx.fillStyle = el.color;
      ctx.font = `${el.italic ? 'italic' : 'normal'} ${el.fontWeight ?? (el.bold ? 700 : 400)} ${el.fontSize * pxPerPt}px ${cssFontFamily(el.fontFamily, el.originalFontName, el.originalCssFont)}`;
      ctx.textBaseline = 'top';
      ctx.direction = el.direction ?? 'inherit';
      ctx.textAlign = el.align;
      const tx =
        el.align === 'center'
          ? (el.x + el.width / 2) * pxPerPt
          : el.align === 'right'
          ? (el.x + el.width - (el.isPdfReplacement ? 0 : 4)) * pxPerPt
          : (el.x + (el.isPdfReplacement ? 0 : 4)) * pxPerPt;
      const lines = el.text.split('\n');
      lines.forEach((ln, li) => {
        ctx.fillText(ln, tx, (el.y + (el.isPdfReplacement ? 0 : 4) + li * el.fontSize * el.lineHeight) * pxPerPt);
      });
    } else if (el.type === 'shape') {
      if (el.shapeKind === 'line') {
        ctx.strokeStyle = el.strokeColor;
        ctx.lineWidth = Math.max(1, el.strokeWidth * pxPerPt);
        ctx.beginPath();
        ctx.moveTo(el.x * pxPerPt, (el.y + el.height / 2) * pxPerPt);
        ctx.lineTo((el.x + el.width) * pxPerPt, (el.y + el.height / 2) * pxPerPt);
        ctx.stroke();
      } else if (el.shapeKind === 'ellipse') {
        ctx.beginPath();
        ctx.ellipse(
          (el.x + el.width / 2) * pxPerPt,
          (el.y + el.height / 2) * pxPerPt,
          (el.width / 2) * pxPerPt,
          (el.height / 2) * pxPerPt,
          0,
          0,
          Math.PI * 2
        );
        if (el.fillColor !== 'transparent') {
          ctx.fillStyle = el.fillColor;
          ctx.fill();
        }
        if (el.strokeColor !== 'transparent' && el.strokeWidth > 0) {
          ctx.strokeStyle = el.strokeColor;
          ctx.lineWidth = el.strokeWidth * pxPerPt;
          ctx.stroke();
        }
      } else {
        if (el.fillColor !== 'transparent') {
          ctx.fillStyle = el.fillColor;
          ctx.fillRect(el.x * pxPerPt, el.y * pxPerPt, el.width * pxPerPt, el.height * pxPerPt);
        }
        if (el.strokeColor !== 'transparent' && el.strokeWidth > 0) {
          ctx.strokeStyle = el.strokeColor;
          ctx.lineWidth = el.strokeWidth * pxPerPt;
          ctx.strokeRect(el.x * pxPerPt, el.y * pxPerPt, el.width * pxPerPt, el.height * pxPerPt);
        }
      }
    } else if (el.type === 'drawing' && el.points.length > 1) {
      ctx.strokeStyle = el.strokeColor;
      ctx.lineWidth = el.strokeWidth * pxPerPt;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      el.points.forEach((pt, idx) => {
        const px = (el.x + pt.x) * pxPerPt;
        const py = (el.y + pt.y) * pxPerPt;
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
    } else if (el.type === 'image') {
      const img = await new Promise<HTMLImageElement | null>((res) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = () => res(null);
        i.src = el.dataUrl;
      });
      if (img) {
        ctx.drawImage(img, el.x * pxPerPt, el.y * pxPerPt, el.width * pxPerPt, el.height * pxPerPt);
      }
    } else if (el.type === 'table') {
      const rowH = el.height / Math.max(1, el.rows);
      const colW = el.width / Math.max(1, el.cols);
      ctx.strokeStyle = el.borderColor;
      ctx.lineWidth = pxPerPt;
      for (let r = 0; r < el.rows; r += 1) {
        for (let c = 0; c < el.cols; c += 1) {
          const cx = (el.x + c * colW) * pxPerPt;
          const cy = (el.y + r * rowH) * pxPerPt;
          if (r === 0 && el.headerRow) {
            ctx.fillStyle = el.headerBgColor;
            ctx.fillRect(cx, cy, colW * pxPerPt, rowH * pxPerPt);
          }
          ctx.strokeRect(cx, cy, colW * pxPerPt, rowH * pxPerPt);
          const cellText = el.cells[r]?.[c] ?? '';
          if (cellText) {
            ctx.fillStyle = el.textColor;
            ctx.font = `${r === 0 && el.headerRow ? 700 : 400} ${el.fontSize * pxPerPt}px ${cssFontFamily(el.fontFamily)}`;
            ctx.textBaseline = 'middle';
            ctx.textAlign = 'left';
            ctx.fillText(cellText, cx + 4 * pxPerPt, cy + (rowH * pxPerPt) / 2);
          }
        }
      }
    }
    ctx.restore();
  }

  canvas.toBlob((blob) => {
    if (!blob) return;
    const baseName = (store.title.trim() || 'document').replace(/[<>:"/\\|?*]+/g, '_');
    downloadBlob(blob, `${baseName}_page_${pageIdx + 1}.png`);
    store.pushToast(
      tf(store.uiPrefs.language, 'toastSavedPng', { n: pageIdx + 1 }),
      'success'
    );
  }, 'image/png');
}

