import type { PageModel, PageNumberSettings, WatermarkSettings } from '../types/editor';
import { getSourcePdfBytes, hydrateSourcePdfBytes } from '../pdf/pdfLoader';

const DB_NAME = 'pdf-studio-autosave-v1';
const STORE_NAME = 'sessions';
const SESSION_KEY = 'latest';

export interface SavedSessionPayload {
  savedAt: number;
  title: string;
  pages: PageModel[];
  watermark: WatermarkSettings;
  pageNumbers: PageNumberSettings;
  /** Raw bytes for any imported source PDFs referenced by pages */
  sourceBlobs: Record<string, Uint8Array>;
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveAutoSaveSession(
  title: string,
  pages: PageModel[],
  watermark: WatermarkSettings,
  pageNumbers: PageNumberSettings
): Promise<number | null> {
  const db = await openDb();
  if (!db) return null;

  const sourceBlobs: Record<string, Uint8Array> = {};
  for (const p of pages) {
    const id = p.source?.sourcePdfId;
    if (id && !sourceBlobs[id]) {
      const bytes = getSourcePdfBytes(id);
      if (bytes) sourceBlobs[id] = bytes;
    }
  }

  const savedAt = Date.now();
  const payload: SavedSessionPayload = {
    savedAt,
    title,
    pages: structuredClone(pages),
    watermark,
    pageNumbers,
    sourceBlobs,
  };

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(payload, SESSION_KEY);
      tx.oncomplete = () => resolve(savedAt);
      tx.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function loadAutoSaveSession(): Promise<SavedSessionPayload | null> {
  const db = await openDb();
  if (!db) return null;

  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(SESSION_KEY);
      req.onsuccess = () => {
        const res = req.result as SavedSessionPayload | undefined;
        resolve(res && Array.isArray(res.pages) && res.pages.length > 0 ? res : null);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function hydrateSessionSources(session: SavedSessionPayload): Promise<void> {
  const entries = Object.entries(session.sourceBlobs ?? {});
  await Promise.all(
    entries.map(async ([id, bytes]) => {
      if (bytes && bytes.byteLength > 0) {
        await hydrateSourcePdfBytes(id, bytes, `${session.title}.pdf`);
      }
    })
  );
}

export async function clearAutoSaveSession(): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(SESSION_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
