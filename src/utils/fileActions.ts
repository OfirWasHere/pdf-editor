import { loadPdfFile } from '../pdf/pdfLoader';
import { exportDocumentToPdf } from '../pdf/pdfExporter';
import { useEditorStore } from '../store/useEditorStore';
import type { ImageElement } from '../types/editor';
import { createId } from './units';

export async function openPdfFile(file: File, append = false): Promise<void> {
  const store = useEditorStore.getState();
  store.setIsLoadingPdf(true);
  try {
    const { title, pages } = await loadPdfFile(file);
    store.loadImportedDocument(title, pages, append);
    store.pushToast(
      append
        ? `Appended ${pages.length} page${pages.length === 1 ? '' : 's'} from "${file.name}"`
        : `Opened "${file.name}" (${pages.length} page${pages.length === 1 ? '' : 's'})`,
      'success'
    );
  } catch (err) {
    console.error('Failed to open PDF:', err);
    store.pushToast(
      `Could not open "${file.name}". Make sure it is a valid PDF file.`,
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
  const x = dropXPt !== undefined ? Math.max(12, Math.min(pageWidthPt - width - 12, dropXPt - width / 2)) : (pageWidthPt - width) / 2;
  const y = dropYPt !== undefined ? Math.max(12, Math.min(pageHeightPt - height - 12, dropYPt - height / 2)) : Math.min(120, Math.max(24, (pageHeightPt - height) / 2));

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

export async function exportCurrentDocument(): Promise<void> {
  const store = useEditorStore.getState();
  if (store.isExporting) return;
  store.setIsExporting(true);
  try {
    const bytes = await exportDocumentToPdf(store.title, store.pages);
    const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const safeName = (store.title.trim() || 'document').replace(/[<>:"/\\|?*]+/g, '_');
    link.href = url;
    link.download = safeName.endsWith('.pdf') ? safeName : `${safeName}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    store.pushToast(`Exported "${link.download}"`, 'success');
  } catch (err) {
    console.error('Export failed:', err);
    store.pushToast('Failed to export PDF. Please check console for details.', 'error');
  } finally {
    store.setIsExporting(false);
  }
}
