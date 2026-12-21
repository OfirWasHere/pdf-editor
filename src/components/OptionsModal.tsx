import React, { useEffect } from 'react';
import {
  Contrast,
  Eye,
  Globe,
  Minus,
  Monitor,
  Moon,
  Plus,
  RotateCcw,
  Sparkles,
  Sun,
  Type,
  X,
} from 'lucide-react';
import { useEditorStore } from '../store/useEditorStore';
import { t } from '../utils/i18n';
import type { Unit } from '../types/editor';

const SCALE_PRESETS = [
  { labelKey: 'scaleCompact' as const, value: 85, hintKey: 'scaleCompactHint' as const },
  { labelKey: 'scaleStandard' as const, value: 100, hintKey: 'scaleStandardHint' as const },
  { labelKey: 'scaleLarge' as const, value: 120, hintKey: 'scaleLargeHint' as const },
  { labelKey: 'scaleExtraLarge' as const, value: 140, hintKey: 'scaleExtraLargeHint' as const },
];

const DEFAULT_FONT_SIZES = [11, 12, 14, 16, 18, 20, 24];
const UNITS: Unit[] = ['px', 'mm', 'in', 'pt'];

export const OptionsModal: React.FC = () => {
  const optionsOpen = useEditorStore((s) => s.optionsOpen);
  const setOptionsOpen = useEditorStore((s) => s.setOptionsOpen);
  const uiPrefs = useEditorStore((s) => s.uiPrefs);
  const updateUiPrefs = useEditorStore((s) => s.updateUiPrefs);
  const applySeniorMode = useEditorStore((s) => s.applySeniorMode);
  const resetAllSettings = useEditorStore((s) => s.resetAllSettings);

  const textDefaults = useEditorStore((s) => s.textDefaults);
  const updateTextDefaults = useEditorStore((s) => s.updateTextDefaults);
  const unit = useEditorStore((s) => s.unit);
  const setUnit = useEditorStore((s) => s.setUnit);
  const showThumbnails = useEditorStore((s) => s.showThumbnails);
  const showInspector = useEditorStore((s) => s.showInspector);
  const showMargins = useEditorStore((s) => s.showMargins);
  const toggleThumbnails = useEditorStore((s) => s.toggleThumbnails);
  const toggleInspector = useEditorStore((s) => s.toggleInspector);
  const toggleMargins = useEditorStore((s) => s.toggleMargins);
  const pushToast = useEditorStore((s) => s.pushToast);

  useEffect(() => {
    if (!optionsOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOptionsOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [optionsOpen, setOptionsOpen]);

  if (!optionsOpen) return null;
  const lang = uiPrefs.language;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[2px] flex items-center justify-center p-4"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) setOptionsOpen(false);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Display and Accessibility Options"
        className="w-full max-w-xl max-h-[90vh] bg-white rounded-2xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Monitor className="w-5 h-5 text-blue-600" />
            <div>
              <h2 className="text-base font-bold text-slate-900">
                {t(lang, 'optionsTitle')}
              </h2>
              <p className="text-xs text-slate-500">
                {t(lang, 'optionsSubtitle')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOptionsOpen(false)}
            aria-label="Close options"
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-sm">
          {/* Language Switcher: English / עברית */}
          <section className="space-y-2">
            <h3 className="font-semibold text-slate-900 flex items-center gap-1.5">
              <Globe className="w-4 h-4 text-blue-600" />
              <span>{t(lang, 'languageLabel')}</span>
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => updateUiPrefs({ language: 'en' })}
                className={`py-2 px-3 rounded-xl border-2 text-xs font-semibold transition-colors cursor-pointer ${
                  lang === 'en'
                    ? 'border-blue-600 bg-blue-50 text-blue-800 shadow-xs'
                    : 'border-slate-200 hover:border-slate-300 text-slate-700'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => updateUiPrefs({ language: 'he' })}
                className={`py-2 px-3 rounded-xl border-2 text-xs font-semibold transition-colors cursor-pointer ${
                  lang === 'he'
                    ? 'border-blue-600 bg-blue-50 text-blue-800 shadow-xs'
                    : 'border-slate-200 hover:border-slate-300 text-slate-700'
                }`}
              >
                עברית (Hebrew)
              </button>
            </div>
          </section>

          {/* Theme: Light Mode vs Dark Mode */}
          <section className="space-y-2">
            <h3 className="font-semibold text-slate-900 flex items-center gap-1.5">
              {uiPrefs.theme === 'dark' ? (
                <Moon className="w-4 h-4 text-blue-500" />
              ) : (
                <Sun className="w-4 h-4 text-amber-500" />
              )}
              <span>{t(lang, 'appearanceTheme')}</span>
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => updateUiPrefs({ theme: 'light' })}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border-2 text-xs font-semibold transition-colors cursor-pointer ${
                  uiPrefs.theme === 'light'
                    ? 'border-blue-600 bg-blue-50 text-blue-800 shadow-xs'
                    : 'border-slate-200 hover:border-slate-300 text-slate-700'
                }`}
              >
                <Sun className="w-4 h-4 text-amber-500" />
                <span>{t(lang, 'lightMode')}</span>
              </button>
              <button
                type="button"
                onClick={() => updateUiPrefs({ theme: 'dark' })}
                className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl border-2 text-xs font-semibold transition-colors cursor-pointer ${
                  uiPrefs.theme === 'dark'
                    ? 'border-blue-500 bg-blue-950/60 text-blue-200 shadow-xs'
                    : 'border-slate-200 hover:border-slate-300 text-slate-700'
                }`}
              >
                <Moon className="w-4 h-4 text-sky-400" />
                <span>{t(lang, 'darkMode')}</span>
              </button>
            </div>
          </section>

          {/* Quick Presets Banner: Senior / Easy Reading vs Small Screen */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                applySeniorMode();
                pushToast(t(lang, 'toastSeniorEnabled'), 'success');
              }}
              className="text-start p-3.5 rounded-xl border-2 border-blue-500 bg-blue-50/70 hover:bg-blue-100/70 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2 font-bold text-blue-900">
                <Sparkles className="w-4 h-4 text-blue-600 shrink-0" />
                <span>{t(lang, 'seniorModeTitle')}</span>
              </div>
              <p className="text-xs text-blue-800/80 mt-1">
                {t(lang, 'seniorModeDesc')}
              </p>
            </button>

            <button
              type="button"
              onClick={() => {
                updateUiPrefs({
                  uiScale: 85,
                  highContrast: false,
                  boldUiText: false,
                  alwaysShowLabels: false,
                });
                pushToast(t(lang, 'toastCompactEnabled'), 'info');
              }}
              className="text-start p-3.5 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <Monitor className="w-4 h-4 text-slate-600 shrink-0" />
                <span>{t(lang, 'compactModeTitle')}</span>
              </div>
              <p className="text-xs text-slate-600 mt-1">
                {t(lang, 'compactModeDesc')}
              </p>
            </button>
          </div>

          {/* UI Size Presets + Fine Slider */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-slate-900 flex items-center gap-1.5">
                <Eye className="w-4 h-4 text-blue-600" />
                <span>{t(lang, 'interfaceSize')}</span>
              </h3>
              <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 font-bold text-xs">
                {uiPrefs.uiScale}%
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {SCALE_PRESETS.map((preset) => {
                const active = uiPrefs.uiScale === preset.value;
                return (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => updateUiPrefs({ uiScale: preset.value })}
                    className={`p-2 rounded-lg border text-center transition-colors cursor-pointer ${
                      active
                        ? 'border-blue-600 bg-blue-600 text-white shadow-sm'
                        : 'border-slate-200 hover:border-blue-300 hover:bg-blue-50/40 text-slate-800'
                    }`}
                  >
                    <div className="font-semibold text-xs">{t(lang, preset.labelKey)}</div>
                    <div
                      className={`text-[11px] ${
                        active ? 'text-blue-100' : 'text-slate-500'
                      }`}
                    >
                      {preset.value}% · {t(lang, preset.hintKey)}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => updateUiPrefs({ uiScale: uiPrefs.uiScale - 5 })}
                aria-label="Decrease UI size"
                className="p-1.5 rounded-md border border-slate-300 hover:bg-slate-100 cursor-pointer"
              >
                <Minus className="w-4 h-4" />
              </button>
              <input
                type="range"
                min={80}
                max={160}
                step={5}
                value={uiPrefs.uiScale}
                onChange={(e) => updateUiPrefs({ uiScale: Number(e.target.value) })}
                aria-label="Interface size percentage"
                className="flex-1 accent-blue-600"
              />
              <button
                type="button"
                onClick={() => updateUiPrefs({ uiScale: uiPrefs.uiScale + 5 })}
                aria-label="Increase UI size"
                className="p-1.5 rounded-md border border-slate-300 hover:bg-slate-100 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </section>

          <hr className="border-slate-200" />

          {/* Readability & Accessibility Toggles */}
          <section className="space-y-2">
            <h3 className="font-semibold text-slate-900 flex items-center gap-1.5">
              <Contrast className="w-4 h-4 text-blue-600" />
              <span>{t(lang, 'readabilityTitle')}</span>
            </h3>

            <label className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer">
              <div>
                <div className="font-medium text-slate-900 text-xs">
                  {t(lang, 'highContrastTitle')}
                </div>
                <div className="text-[11px] text-slate-500">
                  {t(lang, 'highContrastDesc')}
                </div>
              </div>
              <input
                type="checkbox"
                checked={uiPrefs.highContrast}
                onChange={(e) => updateUiPrefs({ highContrast: e.target.checked })}
                className="w-5 h-5 accent-blue-600 cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer">
              <div>
                <div className="font-medium text-slate-900 text-xs">
                  {t(lang, 'boldUiTitle')}
                </div>
                <div className="text-[11px] text-slate-500">
                  {t(lang, 'boldUiDesc')}
                </div>
              </div>
              <input
                type="checkbox"
                checked={uiPrefs.boldUiText}
                onChange={(e) => updateUiPrefs({ boldUiText: e.target.checked })}
                className="w-5 h-5 accent-blue-600 cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer">
              <div>
                <div className="font-medium text-slate-900 text-xs">
                  {t(lang, 'alwaysLabelsTitle')}
                </div>
                <div className="text-[11px] text-slate-500">
                  {t(lang, 'alwaysLabelsDesc')}
                </div>
              </div>
              <input
                type="checkbox"
                checked={uiPrefs.alwaysShowLabels}
                onChange={(e) => updateUiPrefs({ alwaysShowLabels: e.target.checked })}
                className="w-5 h-5 accent-blue-600 cursor-pointer"
              />
            </label>
          </section>

          <hr className="border-slate-200" />

          {/* Document Defaults & Screen Layout */}
          <section className="space-y-3">
            <h3 className="font-semibold text-slate-900 flex items-center gap-1.5">
              <Type className="w-4 h-4 text-blue-600" />
              <span>{t(lang, 'docDefaultsTitle')}</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1">
                <span className="text-xs font-medium text-slate-700">
                  {t(lang, 'defaultTextSize')}
                </span>
                <select
                  value={textDefaults.fontSize}
                  onChange={(e) =>
                    updateTextDefaults({ fontSize: Number(e.target.value) })
                  }
                  className="w-full h-9 px-2.5 text-xs border border-slate-300 rounded-lg bg-white text-slate-900"
                >
                  {DEFAULT_FONT_SIZES.map((sz) => (
                    <option key={sz} value={sz}>
                      {sz} pt {sz >= 16 ? t(lang, 'largeEasyToRead') : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-xs font-medium text-slate-700">
                  {t(lang, 'measurementUnit')}
                </span>
                <div className="grid grid-cols-4 gap-1 h-9">
                  {UNITS.map((u) => (
                    <button
                      key={u}
                      type="button"
                      onClick={() => setUnit(u)}
                      className={`rounded-lg border text-xs font-semibold cursor-pointer ${
                        unit === u
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {u}
                    </button>
                  ))}
                </div>
              </label>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={toggleThumbnails}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                  showThumbnails
                    ? 'bg-blue-50 border-blue-300 text-blue-800'
                    : 'bg-white border-slate-300 text-slate-600'
                }`}
              >
                {showThumbnails ? t(lang, 'pagesSidebarShown') : t(lang, 'pagesSidebarHidden')}
              </button>
              <button
                type="button"
                onClick={toggleInspector}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                  showInspector
                    ? 'bg-blue-50 border-blue-300 text-blue-800'
                    : 'bg-white border-slate-300 text-slate-600'
                }`}
              >
                {showInspector ? t(lang, 'propertiesPanelShown') : t(lang, 'propertiesPanelHidden')}
              </button>
              <button
                type="button"
                onClick={toggleMargins}
                className={`px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer ${
                  showMargins
                    ? 'bg-blue-50 border-blue-300 text-blue-800'
                    : 'bg-white border-slate-300 text-slate-600'
                }`}
              >
                {showMargins ? t(lang, 'marginGuidesShown') : t(lang, 'marginGuidesHidden')}
              </button>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              resetAllSettings();
              pushToast(t(lang, 'toastSettingsReset'), 'info');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-700 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t(lang, 'resetAllSettings')}</span>
          </button>

          <button
            type="button"
            onClick={() => setOptionsOpen(false)}
            className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer"
          >
            {t(lang, 'done')}
          </button>
        </div>
      </div>
    </div>
  );
};
