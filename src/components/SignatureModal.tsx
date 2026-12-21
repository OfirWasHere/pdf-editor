import React, { useEffect, useRef, useState } from 'react';
import { PenTool, Trash2, Type, Upload, X, Check } from 'lucide-react';
import { useEditorStore } from '../store/useEditorStore';
import type { ImageElement } from '../types/editor';
import { createId } from '../utils/units';
import { ensureFontKeyLoaded } from '../utils/fonts';
import { t } from '../utils/i18n';

const SAVED_SIGS_KEY = 'pdf-studio-signatures-v1';

interface SavedSig {
  id: string;
  dataUrl: string;
  aspectRatio: number;
}

function loadSavedSigs(): SavedSig[] {
  try {
    const raw = localStorage.getItem(SAVED_SIGS_KEY);
    return raw ? (JSON.parse(raw) as SavedSig[]) : [];
  } catch {
    return [];
  }
}

function saveSigs(list: SavedSig[]): void {
  try {
    localStorage.setItem(SAVED_SIGS_KEY, JSON.stringify(list.slice(0, 8)));
  } catch {
    // Ignore storage quota
  }
}

const TYPED_STYLES = [
  { id: 'dancing', labelKey: 'sigStyleScript' as const, css: '"Dancing Script", cursive', key: 'dancing-script' as const },
  { id: 'caveat', labelKey: 'sigStyleHandwritten' as const, css: '"Caveat", cursive', key: 'caveat' as const },
  { id: 'serif', labelKey: 'sigStyleClassic' as const, css: 'italic Georgia, serif', key: 'georgia' as const },
];

export const SignatureModal: React.FC = () => {
  const open = useEditorStore((s) => s.signatureModalOpen);
  const setOpen = useEditorStore((s) => s.setSignatureModalOpen);
  const pages = useEditorStore((s) => s.pages);
  const activePageId = useEditorStore((s) => s.activePageId);
  const addElement = useEditorStore((s) => s.addElement);
  const pushToast = useEditorStore((s) => s.pushToast);
  const lang = useEditorStore((s) => s.uiPrefs.language);

  const [mode, setMode] = useState<'draw' | 'type' | 'upload'>('draw');
  const [inkColor, setInkColor] = useState('#1e3a8a');
  const [typedName, setTypedName] = useState('');
  const [typedStyleIdx, setTypedStyleIdx] = useState(0);
  const [savedSigs, setSavedSigs] = useState<SavedSig[]>(() => loadSavedSigs());

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef(false);
  const hasDrawnRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    ensureFontKeyLoaded('dancing-script');
    ensureFontKeyLoaded('caveat');
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, setOpen]);

  if (!open) return null;

  const clearPad = () => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    ctx?.clearRect(0, 0, c.width, c.height);
    hasDrawnRef.current = false;
  };

  const getPadPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const c = canvasRef.current!;
    const rect = c.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * c.width,
      y: ((e.clientY - rect.top) / rect.height) * c.height,
    };
  };

  const onPadDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getPadPoint(e);
    isDrawingRef.current = true;
    hasDrawnRef.current = true;
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 4.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  };

  const onPadMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getPadPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const onPadUp = () => {
    isDrawingRef.current = false;
  };

  const placeSignatureOnPage = (dataUrl: string, aspectRatio: number) => {
    const activePage = pages.find((p) => p.id === activePageId) ?? pages[0];
    if (!activePage) return;
    const width = Math.min(180, activePage.widthPt * 0.4);
    const height = Math.max(24, width / Math.max(0.5, aspectRatio));
    const el: ImageElement = {
      id: createId('sig'),
      type: 'image',
      x: (activePage.widthPt - width) / 2,
      y: Math.min(activePage.heightPt - height - 40, activePage.heightPt * 0.65),
      width,
      height,
      opacity: 1,
      dataUrl,
      mimeType: 'image/png',
      aspectRatio,
    };
    addElement(activePage.id, el);
    setOpen(false);
    pushToast(t(lang, 'toastSigAdded'), 'success');
  };

  const persistAndPlace = (dataUrl: string, aspectRatio: number) => {
    const next = [{ id: createId('ssig'), dataUrl, aspectRatio }, ...savedSigs].slice(0, 6);
    setSavedSigs(next);
    saveSigs(next);
    placeSignatureOnPage(dataUrl, aspectRatio);
  };

  const handleConfirm = () => {
    if (mode === 'draw') {
      const c = canvasRef.current;
      if (!c || !hasDrawnRef.current) {
        pushToast(t(lang, 'toastDrawSigFirst'), 'info');
        return;
      }
      persistAndPlace(c.toDataURL('image/png'), c.width / c.height);
      return;
    }

    if (mode === 'type') {
      const text = typedName.trim();
      if (!text) {
        pushToast(t(lang, 'toastTypeSigFirst'), 'info');
        return;
      }
      const c = document.createElement('canvas');
      c.width = 640;
      c.height = 180;
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, c.width, c.height);
      const st = TYPED_STYLES[typedStyleIdx] ?? TYPED_STYLES[0];
      ctx.fillStyle = inkColor;
      ctx.font = st.id === 'serif' ? `italic 64px Georgia, serif` : `600 72px ${st.css}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, c.width / 2, c.height / 2);
      persistAndPlace(c.toDataURL('image/png'), c.width / c.height);
    }
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = String(reader.result);
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext('2d');
        ctx?.drawImage(img, 0, 0);
        persistAndPlace(
          c.toDataURL('image/png'),
          img.naturalWidth / Math.max(1, img.naturalHeight)
        );
      };
      img.src = url;
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t(lang, 'signatureModalTitle')}
        className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
      >
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <PenTool className="w-4 h-4 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">
              {t(lang, 'signatureModalTitle')}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {/* Mode tabs */}
          <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-lg">
            {(
              [
                ['draw', t(lang, 'sigTabDraw'), PenTool],
                ['type', t(lang, 'sigTabType'), Type],
                ['upload', t(lang, 'sigTabUpload'), Upload],
              ] as const
            ).map(([m, label, Icon]) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`py-1.5 px-2 rounded-md font-semibold flex items-center justify-center gap-1.5 cursor-pointer ${
                  mode === m
                    ? 'bg-white text-blue-700 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {/* Ink colors */}
          {mode !== 'upload' && (
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-600">{t(lang, 'inkColor')}</span>
              <div className="flex items-center gap-1.5">
                {['#0f172a', '#1e3a8a', '#1d4ed8', '#b91c1c'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setInkColor(c)}
                    className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                      inkColor === c ? 'border-blue-500 scale-110' : 'border-slate-300'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          )}

          {mode === 'draw' && (
            <div className="space-y-2">
              <div className="relative rounded-xl border-2 border-dashed border-slate-300 bg-white overflow-hidden">
                <canvas
                  ref={canvasRef}
                  width={640}
                  height={200}
                  onPointerDown={onPadDown}
                  onPointerMove={onPadMove}
                  onPointerUp={onPadUp}
                  className="w-full h-36 cursor-crosshair touch-none"
                />
                <button
                  type="button"
                  onClick={clearPad}
                  className="absolute top-2 right-2 px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-[11px] font-medium text-slate-700 cursor-pointer"
                >
                  {t(lang, 'clear')}
                </button>
              </div>
            </div>
          )}

          {mode === 'type' && (
            <div className="space-y-3">
              <input
                type="text"
                dir="auto"
                value={typedName}
                onChange={(e) => setTypedName(e.target.value)}
                placeholder={t(lang, 'typeNamePlaceholder')}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 text-sm text-slate-900"
              />
              <div className="grid grid-cols-3 gap-2">
                {TYPED_STYLES.map((st, i) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setTypedStyleIdx(i)}
                    className={`p-2 rounded-lg border text-center cursor-pointer ${
                      typedStyleIdx === i
                        ? 'border-blue-600 bg-blue-50'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div
                      className="text-lg truncate"
                      style={{
                        fontFamily: st.css,
                        fontStyle: st.id === 'serif' ? 'italic' : 'normal',
                        color: inkColor,
                      }}
                    >
                      {typedName || t(lang, 'sigPreviewFallback')}
                    </div>
                    <div className="text-[10px] text-slate-500">{t(lang, st.labelKey)}</div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {mode === 'upload' && (
            <div className="p-6 rounded-xl border-2 border-dashed border-slate-300 text-center space-y-2">
              <p className="text-slate-600">
                {t(lang, 'sigUploadDesc')}
              </p>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold cursor-pointer"
              >
                {t(lang, 'sigChooseFile')}
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => void handleUploadFile(e)}
              />
            </div>
          )}

          {/* Saved Signatures */}
          {savedSigs.length > 0 && (
            <div className="space-y-1.5 pt-2 border-t border-slate-200">
              <span className="text-[11px] font-semibold text-slate-500 uppercase">
                {t(lang, 'savedSignaturesTitle')}
              </span>
              <div className="grid grid-cols-3 gap-2">
                {savedSigs.map((sig) => (
                  <div
                    key={sig.id}
                    className="relative group rounded-lg border border-slate-200 bg-white p-1.5 hover:border-blue-400 cursor-pointer"
                    onClick={() => placeSignatureOnPage(sig.dataUrl, sig.aspectRatio)}
                  >
                    <img
                      src={sig.dataUrl}
                      alt="Saved signature"
                      className="w-full h-10 object-contain"
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const next = savedSigs.filter((s) => s.id !== sig.id);
                        setSavedSigs(next);
                        saveSigs(next);
                      }}
                      title={t(lang, 'deleteSavedSigTitle')}
                      className="absolute top-0.5 right-0.5 p-0.5 rounded bg-rose-600 text-white opacity-0 group-hover:opacity-100 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {mode !== 'upload' && (
          <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="px-3.5 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              {t(lang, 'cancel')}
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" />
              <span>{t(lang, 'saveAndPlaceSignature')}</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
