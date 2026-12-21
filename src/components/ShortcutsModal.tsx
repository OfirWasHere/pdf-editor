import React from 'react';
import { Keyboard, X } from 'lucide-react';
import { useEditorStore } from '../store/useEditorStore';
import { t, type I18nKey } from '../utils/i18n';

interface ShortcutItem {
  keys: string[];
  labelKey: I18nKey;
}

interface ShortcutGroup {
  titleKey: I18nKey;
  items: ShortcutItem[];
}

const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    titleKey: 'scGroupFormatting',
    items: [
      { keys: ['Ctrl', 'B'], labelKey: 'scBold' },
      { keys: ['Ctrl', 'I'], labelKey: 'scItalic' },
      { keys: ['Ctrl', 'U'], labelKey: 'scUnderline' },
      { keys: ['Ctrl', ']'], labelKey: 'scIncreaseFont' },
      { keys: ['Ctrl', '['], labelKey: 'scDecreaseFont' },
      { keys: ['Ctrl', 'Shift', 'L'], labelKey: 'scAlignLeft' },
      { keys: ['Ctrl', 'Shift', 'E'], labelKey: 'scAlignCenter' },
      { keys: ['Ctrl', 'Shift', 'R'], labelKey: 'scAlignRight' },
    ],
  },
  {
    titleKey: 'scGroupTools',
    items: [
      { keys: ['V'], labelKey: 'scToolSelect' },
      { keys: ['T'], labelKey: 'scToolText' },
      { keys: ['H'], labelKey: 'scToolHighlight' },
      { keys: ['W'], labelKey: 'scToolWhiteout' },
      { keys: ['D'], labelKey: 'scToolDraw' },
      { keys: ['Ctrl', 'Enter'], labelKey: 'scBlankPage' },
    ],
  },
  {
    titleKey: 'scGroupEditing',
    items: [
      { keys: ['Ctrl', 'Z'], labelKey: 'scUndo' },
      { keys: ['Ctrl', 'Y'], labelKey: 'scRedo' },
      { keys: ['Ctrl', 'D'], labelKey: 'scDuplicate' },
      { keys: ['Del'], labelKey: 'scDelete' },
      { keys: ['↑ ↓ ← →'], labelKey: 'scNudge' },
      { keys: ['Shift', '↑ ↓ ← →'], labelKey: 'scNudgeFast' },
      { keys: ['Esc'], labelKey: 'scEsc' },
    ],
  },
  {
    titleKey: 'scGroupFile',
    items: [
      { keys: ['Ctrl', 'S'], labelKey: 'scSave' },
      { keys: ['Ctrl', 'P'], labelKey: 'scPrint' },
      { keys: ['Ctrl', 'F'], labelKey: 'scFind' },
      { keys: ['Ctrl', '+'], labelKey: 'scZoomIn' },
      { keys: ['Ctrl', '−'], labelKey: 'scZoomOut' },
      { keys: ['Ctrl', '0'], labelKey: 'scZoomReset' },
      { keys: ['Ctrl', 'Wheel'], labelKey: 'scZoomWheel' },
      { keys: ['Shift', 'Drop PDF'], labelKey: 'scMergeDrop' },
      { keys: ['Ctrl', '/'], labelKey: 'scOpenCheatSheet' },
    ],
  },
];

export const ShortcutsModal: React.FC = () => {
  const shortcutsOpen = useEditorStore((s) => s.shortcutsOpen);
  const setShortcutsOpen = useEditorStore((s) => s.setShortcutsOpen);
  const lang = useEditorStore((s) => s.uiPrefs.language);

  if (!shortcutsOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) setShortcutsOpen(false);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t(lang, 'shortcutsModalTitle')}
        className="w-full max-w-3xl max-h-[90vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-100 text-blue-700 flex items-center justify-center">
              <Keyboard className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {t(lang, 'shortcutsModalTitle')}
              </h2>
              <p className="text-xs text-slate-500">
                {t(lang, 'shortcutsModalSubtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShortcutsOpen(false)}
            aria-label={t(lang, 'dismiss')}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Shortcut Grid */}
        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          {SHORTCUT_GROUPS.map((group) => (
            <section
              key={group.titleKey}
              className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-2"
            >
              <h3 className="text-xs font-bold uppercase tracking-wider text-blue-700 pb-1 border-b border-slate-200">
                {t(lang, group.titleKey)}
              </h3>
              <ul className="space-y-1.5">
                {group.items.map((item) => (
                  <li
                    key={item.labelKey}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="text-slate-700">{t(lang, item.labelKey)}</span>
                    <span dir="ltr" className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k, idx) => (
                        <React.Fragment key={`${item.labelKey}_${k}_${idx}`}>
                          {idx > 0 && (
                            <span className="text-[10px] text-slate-400">+</span>
                          )}
                          <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-300 shadow-[0_1px_0_rgba(15,23,42,0.12)] font-mono text-[11px] font-semibold text-slate-800">
                            {k}
                          </kbd>
                        </React.Fragment>
                      ))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500 gap-2">
          <span>
            {t(lang, 'shortcutsTipPrefix')}{' '}
            <span dir="ltr" className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-300 font-mono text-[11px] text-slate-800">Ctrl</kbd>
              <span>+</span>
              <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-300 font-mono text-[11px] text-slate-800">/</kbd>
            </span>{' '}
            {t(lang, 'shortcutsTipOr')}{' '}
            <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-300 font-mono text-[11px] text-slate-800">?</kbd>{' '}
            {t(lang, 'shortcutsTipSuffix')}
          </span>
          <button
            type="button"
            onClick={() => setShortcutsOpen(false)}
            className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold cursor-pointer shrink-0"
          >
            {t(lang, 'gotIt')}
          </button>
        </div>
      </div>
    </div>
  );
};
