import React from 'react';
import { Keyboard, X } from 'lucide-react';
import { useEditorStore } from '../store/useEditorStore';

interface ShortcutItem {
  keys: string[];
  label: string;
}

interface ShortcutGroup {
  title: string;
  items: ShortcutItem[];
}

const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: 'Text Formatting (Microsoft Word)',
    items: [
      { keys: ['Ctrl', 'B'], label: 'Bold text' },
      { keys: ['Ctrl', 'I'], label: 'Italic text' },
      { keys: ['Ctrl', 'U'], label: 'Underline text' },
      { keys: ['Ctrl', ']'], label: 'Increase font size (+2 pt)' },
      { keys: ['Ctrl', '['], label: 'Decrease font size (−2 pt)' },
      { keys: ['Ctrl', 'Shift', 'L'], label: 'Align text Left' },
      { keys: ['Ctrl', 'Shift', 'E'], label: 'Align text Center' },
      { keys: ['Ctrl', 'Shift', 'R'], label: 'Align text Right' },
    ],
  },
  {
    title: 'Quick Tools (when not typing)',
    items: [
      { keys: ['V'], label: 'Select & Move tool' },
      { keys: ['T'], label: 'Add Text Box tool' },
      { keys: ['H'], label: 'Highlight marker tool' },
      { keys: ['W'], label: 'Whiteout / Cover tool' },
      { keys: ['D'], label: 'Draw / Sign freehand tool' },
      { keys: ['Ctrl', 'Enter'], label: 'Insert new blank page' },
    ],
  },
  {
    title: 'Editing & Positioning',
    items: [
      { keys: ['Ctrl', 'Z'], label: 'Undo (up to 60 steps)' },
      { keys: ['Ctrl', 'Y'], label: 'Redo (or Ctrl + Shift + Z)' },
      { keys: ['Ctrl', 'D'], label: 'Duplicate selected item' },
      { keys: ['Del'], label: 'Delete selected item' },
      { keys: ['↑ ↓ ← →'], label: 'Nudge selected item (2 pt)' },
      { keys: ['Shift', '↑ ↓ ← →'], label: 'Nudge faster (10 pt)' },
      { keys: ['Esc'], label: 'Stop typing / deselect / close menu' },
    ],
  },
  {
    title: 'File, Zoom & View',
    items: [
      { keys: ['Ctrl', 'S'], label: 'Save & Download PDF' },
      { keys: ['Ctrl', 'P'], label: 'Print PDF directly' },
      { keys: ['Ctrl', 'F'], label: 'Find & Replace across all pages' },
      { keys: ['Ctrl', '+'], label: 'Zoom in' },
      { keys: ['Ctrl', '−'], label: 'Zoom out' },
      { keys: ['Ctrl', '0'], label: 'Reset zoom to 100%' },
      { keys: ['Ctrl', 'Wheel'], label: 'Smooth zoom in / out' },
      { keys: ['Shift', 'Drop PDF'], label: 'Merge / append PDF pages' },
      { keys: ['Ctrl', '/'], label: 'Open / close this Cheat Sheet (or ?)' },
    ],
  },
];

export const ShortcutsModal: React.FC = () => {
  const shortcutsOpen = useEditorStore((s) => s.shortcutsOpen);
  const setShortcutsOpen = useEditorStore((s) => s.setShortcutsOpen);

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
        aria-label="Keyboard Shortcuts Cheat Sheet"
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
                Keyboard Shortcuts Cheat Sheet
              </h2>
              <p className="text-xs text-slate-500">
                Word-style formatting shortcuts work both while typing and when a text box is selected (use Cmd on Mac)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShortcutsOpen(false)}
            aria-label="Close shortcuts cheat sheet"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Shortcut Grid */}
        <div className="flex-1 overflow-y-auto p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          {SHORTCUT_GROUPS.map((group) => (
            <section
              key={group.title}
              className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 space-y-2"
            >
              <h3 className="text-xs font-bold uppercase tracking-wider text-blue-700 pb-1 border-b border-slate-200">
                {group.title}
              </h3>
              <ul className="space-y-1.5">
                {group.items.map((item) => (
                  <li
                    key={item.label}
                    className="flex items-center justify-between gap-2 text-xs"
                  >
                    <span className="text-slate-700">{item.label}</span>
                    <span className="flex items-center gap-1 shrink-0">
                      {item.keys.map((k, idx) => (
                        <React.Fragment key={`${item.label}_${k}_${idx}`}>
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
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span>
            Tip: Press <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-300 font-mono text-[11px] text-slate-800">Ctrl</kbd> + <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-300 font-mono text-[11px] text-slate-800">/</kbd> or <kbd className="px-1.5 py-0.5 rounded bg-white border border-slate-300 font-mono text-[11px] text-slate-800">?</kbd> anytime to open this list.
          </span>
          <button
            type="button"
            onClick={() => setShortcutsOpen(false)}
            className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold cursor-pointer"
          >
            Got it
          </button>
        </div>
      </div>
    </div>
  );
};
