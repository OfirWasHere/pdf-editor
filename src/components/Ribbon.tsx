import React, { useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowUpDown,
  Bold,
  Calendar,
  Check,
  Circle,
  Copy,
  Eraser,
  FilePlus,
  Highlighter,
  ImageDown,
  ImagePlus,
  Images,
  Italic,
  Minus,
  MousePointer2,
  PenTool,
  RotateCcw,
  RotateCw,
  Ruler,
  ScanText,
  Scissors,
  ShieldAlert,
  Signature,
  Square,
  Table2,
  Trash2,
  Type,
  Underline,
  X,
  RectangleVertical,
  RectangleHorizontal,
} from 'lucide-react';
import { useEditorStore } from '../store/useEditorStore';
import {
  PAGE_PRESETS,
  type FontFamilyKey,
  type RibbonTab,
  type ToolMode,
  type Unit,
} from '../types/editor';
import { ptToUnit, unitToPt } from '../utils/units';
import {
  createImageElementFromFile,
  exportPageAsPng,
  importImagesAsPages,
} from '../utils/fileActions';
import {
  applyInlineCommandToActiveSelection,
  hasInlineEditorTarget,
  type InlineCommand,
} from '../utils/richText';
import { FONT_OPTIONS, ensureFontKeyLoaded } from '../utils/fonts';
import { t, tf, toolLabel } from '../utils/i18n';
import { PageSizeMenu } from './PageSizeMenu';

const TABS: Array<{ id: RibbonTab; label: string; accent?: string }> = [
  { id: 'home', label: 'Home' },
  { id: 'insert', label: 'Insert' },
  { id: 'layout', label: 'Page Layout' },
  { id: 'edit-pdf', label: 'Edit PDF', accent: 'text-rose-600' },
];

const FONT_SIZES = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 64];

export const Ribbon: React.FC = () => {
  const activeTab = useEditorStore((s) => s.activeTab);
  const setActiveTab = useEditorStore((s) => s.setActiveTab);
  const activeTool = useEditorStore((s) => s.activeTool);
  const setActiveTool = useEditorStore((s) => s.setActiveTool);

  const pages = useEditorStore((s) => s.pages);
  const activePageId = useEditorStore((s) => s.activePageId);
  const selectedElementId = useEditorStore((s) => s.selectedElementId);

  const textDefaults = useEditorStore((s) => s.textDefaults);
  const updateTextDefaults = useEditorStore((s) => s.updateTextDefaults);
  const drawColor = useEditorStore((s) => s.drawColor);
  const setDrawColor = useEditorStore((s) => s.setDrawColor);
  const drawWidth = useEditorStore((s) => s.drawWidth);
  const setDrawWidth = useEditorStore((s) => s.setDrawWidth);
  const highlightColor = useEditorStore((s) => s.highlightColor);
  const setHighlightColor = useEditorStore((s) => s.setHighlightColor);

  const unit = useEditorStore((s) => s.unit);
  const setUnit = useEditorStore((s) => s.setUnit);
  const lang = useEditorStore((s) => s.uiPrefs.language);
  const showMargins = useEditorStore((s) => s.showMargins);
  const toggleMargins = useEditorStore((s) => s.toggleMargins);

  const addBlankPage = useEditorStore((s) => s.addBlankPage);
  const duplicatePage = useEditorStore((s) => s.duplicatePage);
  const deletePage = useEditorStore((s) => s.deletePage);
  const rotatePage = useEditorStore((s) => s.rotatePage);
  const resizePage = useEditorStore((s) => s.resizePage);
  const resetPageSize = useEditorStore((s) => s.resetPageSize);
  const fitPageLengthToContent = useEditorStore((s) => s.fitPageLengthToContent);
  const setPageBackground = useEditorStore((s) => s.setPageBackground);
  const addElement = useEditorStore((s) => s.addElement);
  const updateElement = useEditorStore((s) => s.updateElement);
  const deleteSelectedElement = useEditorStore((s) => s.deleteSelectedElement);
  const duplicateSelectedElement = useEditorStore((s) => s.duplicateSelectedElement);
  const setSignatureModalOpen = useEditorStore((s) => s.setSignatureModalOpen);
  const setPageToolsModalOpen = useEditorStore((s) => s.setPageToolsModalOpen);
  const insertQuickStamp = useEditorStore((s) => s.insertQuickStamp);
  const insertTable = useEditorStore((s) => s.insertTable);
  const pushToast = useEditorStore((s) => s.pushToast);

  const [applyToAll, setApplyToAll] = useState(false);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const imagesToPdfInputRef = useRef<HTMLInputElement>(null);

  const activePage = pages.find((p) => p.id === activePageId) ?? pages[0];
  const selectedEl = activePage?.elements.find((e) => e.id === selectedElementId);
  const selectedTextEl = selectedEl?.type === 'text' ? selectedEl : null;
  const activeTextStyle = selectedTextEl ?? textDefaults;
  const roundedActiveSize = Math.round(activeTextStyle.fontSize * 10) / 10;
  const sizeOptions = FONT_SIZES.includes(roundedActiveSize)
    ? FONT_SIZES
    : [...FONT_SIZES, roundedActiveSize].sort((a, b) => a - b);

  // Try applying inline formatting ONLY to highlighted text if user is editing a text box;
  // otherwise fall back to formatting the whole selected text box (or default style).
  const applyTextFormat = (
    cmd: InlineCommand,
    fallbackPatch: Parameters<typeof updateTextDefaults>[0]
  ) => {
    if (selectedTextEl && hasInlineEditorTarget(selectedTextEl.id)) {
      const res = applyInlineCommandToActiveSelection(cmd);
      if (res) {
        if (res.changed) {
          updateElement(
            res.pageId,
            res.elementId,
            { richHtml: res.richHtml, text: res.text, styleModified: true },
            true
          );
        }
        return;
      }
    }
    updateTextDefaults(fallbackPatch);
  };

  const toolBtnClass = (tool: ToolMode, emphasis = false) =>
    `inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer ${
      activeTool === tool
        ? emphasis
          ? 'bg-rose-600 text-white shadow-sm'
          : 'bg-blue-600 text-white shadow-sm'
        : emphasis
        ? 'text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200'
        : 'text-slate-700 hover:bg-slate-100'
    }`;

  const onImagePicked = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activePage) return;
    try {
      const el = await createImageElementFromFile(
        file,
        activePage.widthPt,
        activePage.heightPt
      );
      addElement(activePage.id, el);
      setActiveTool('select');
    } catch {
      pushToast(t(lang, 'toastImageInsertError'), 'error');
    }
  };

  const widthDisplay = activePage
    ? unit === 'px' || unit === 'pt'
      ? Math.round(ptToUnit(activePage.widthPt, unit))
      : Math.round(ptToUnit(activePage.widthPt, unit) * 10) / 10
    : 794;
  const heightDisplay = activePage
    ? unit === 'px' || unit === 'pt'
      ? Math.round(ptToUnit(activePage.heightPt, unit))
      : Math.round(ptToUnit(activePage.heightPt, unit) * 10) / 10
    : 1123;

  return (
    <div className="bg-white border-b border-slate-200 shrink-0 z-20 shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      {/* Ribbon Tab Strip */}
      <div className="flex items-center justify-between px-3 pt-1 bg-slate-50 border-b border-slate-200/80">
        <div className="flex items-center gap-0.5">
          {TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            const tabLabel =
              tab.id === 'home'
                ? t(lang, 'tabHome')
                : tab.id === 'insert'
                ? t(lang, 'tabInsert')
                : tab.id === 'layout'
                ? t(lang, 'tabLayout')
                : t(lang, 'tabEditPdf');
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-t-md border-b-2 transition-colors cursor-pointer ${
                  isActive
                    ? `bg-white border-blue-600 ${tab.accent ?? 'text-blue-700'}`
                    : `border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100/80`
                }`}
              >
                {tabLabel}
              </button>
            );
          })}
        </div>

        <div className="hidden md:flex items-center gap-2 pb-1 text-[11px] text-slate-500">
          <span>
            {t(lang, 'toolLabel')}:{' '}
            <strong className="text-slate-700">
              {toolLabel(lang, activeTool)}
            </strong>
          </span>
        </div>
      </div>

      {/* Ribbon Tool Strip */}
      <div className="min-h-[46px] px-3 py-1.5 flex items-center gap-2 flex-wrap">
        {activeTab === 'home' && (
          <>
            {/* Mode buttons */}
            <div className="flex items-center gap-1 pr-2 border-r border-slate-200">
              <button
                type="button"
                onClick={() => setActiveTool('select')}
                className={toolBtnClass('select')}
                title={t(lang, 'selectTitle')}
              >
                <MousePointer2 className="w-3.5 h-3.5" />
                <span>{t(lang, 'select')}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTool('text')}
                className={toolBtnClass('text')}
                title={t(lang, 'addTextTitle')}
              >
                <Type className="w-3.5 h-3.5" />
                <span>{t(lang, 'addText')}</span>
              </button>
              {activePage?.source && (
                <button
                  type="button"
                  onClick={() => setActiveTool('edit-pdf-text')}
                  className={toolBtnClass('edit-pdf-text', true)}
                  title={t(lang, 'editPdfTextTitle')}
                >
                  <ScanText className="w-3.5 h-3.5" />
                  <span>{t(lang, 'editPdfText')}</span>
                </button>
              )}
            </div>

            {/* Typography */}
            <div
              data-format-control="true"
              className="flex items-center gap-1.5 pr-2 border-r border-slate-200"
            >
              <select
                aria-label="Font family"
                value={
                  selectedTextEl?.originalFontName
                    ? '__original__'
                    : activeTextStyle.fontFamily
                }
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '__original__') return;
                  const fk = val as FontFamilyKey;
                  ensureFontKeyLoaded(fk);
                  applyTextFormat({ kind: 'fontFamily', family: fk }, { fontFamily: fk });
                }}
                className="h-7 max-w-44 px-2 text-xs border border-slate-200 rounded-md bg-white text-slate-800 focus:outline-none focus:border-blue-500"
              >
                {selectedTextEl?.originalFontName && (
                  <option value="__original__">
                    {tf(lang, 'fontOriginal', { name: selectedTextEl.originalFontName })}
                  </option>
                )}
                <optgroup label={t(lang, 'fontCatSans')}>
                  {FONT_OPTIONS.filter((f) => f.category === 'sans').map((f) => (
                    <option key={f.key} value={f.key}>
                      {f.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label={t(lang, 'fontCatHebrew')}>
                  {FONT_OPTIONS.filter((f) => f.category === 'hebrew').map((f) => (
                    <option key={f.key} value={f.key}>
                      {f.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label={t(lang, 'fontCatSerif')}>
                  {FONT_OPTIONS.filter((f) => f.category === 'serif').map((f) => (
                    <option key={f.key} value={f.key}>
                      {f.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label={t(lang, 'fontCatMono')}>
                  {FONT_OPTIONS.filter((f) => f.category === 'mono').map((f) => (
                    <option key={f.key} value={f.key}>
                      {f.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label={t(lang, 'fontCatHandwriting')}>
                  {FONT_OPTIONS.filter((f) => f.category === 'handwriting').map((f) => (
                    <option key={f.key} value={f.key}>
                      {f.label}
                    </option>
                  ))}
                </optgroup>
              </select>

              <select
                aria-label="Font size"
                value={roundedActiveSize}
                onChange={(e) => {
                  const sz = Number(e.target.value);
                  applyTextFormat({ kind: 'fontSize', pt: sz }, { fontSize: sz });
                }}
                className="h-7 w-18 px-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-800 focus:outline-none focus:border-blue-500"
              >
                {sizeOptions.map((sz) => (
                  <option key={sz} value={sz}>
                    {sz} pt
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-0.5 ml-1">
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() =>
                    applyTextFormat({ kind: 'bold' }, { bold: !activeTextStyle.bold })
                  }
                  className={`p-1.5 rounded-md cursor-pointer ${
                    activeTextStyle.bold
                      ? 'bg-blue-100 text-blue-700'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                  title={t(lang, 'boldTitle')}
                >
                  <Bold className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() =>
                    applyTextFormat({ kind: 'italic' }, { italic: !activeTextStyle.italic })
                  }
                  className={`p-1.5 rounded-md cursor-pointer ${
                    activeTextStyle.italic
                      ? 'bg-blue-100 text-blue-700'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                  title={t(lang, 'italicTitle')}
                >
                  <Italic className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() =>
                    applyTextFormat(
                      { kind: 'underline' },
                      { underline: !activeTextStyle.underline }
                    )
                  }
                  className={`p-1.5 rounded-md cursor-pointer ${
                    activeTextStyle.underline
                      ? 'bg-blue-100 text-blue-700'
                      : 'text-slate-700 hover:bg-slate-100'
                  }`}
                  title={t(lang, 'underlineTitle')}
                >
                  <Underline className="w-3.5 h-3.5" />
                </button>
              </div>

              <label
                className="flex items-center gap-1 px-1.5 py-1 rounded-md hover:bg-slate-100 cursor-pointer"
                title={t(lang, 'textColorTitle')}
              >
                <span className="text-xs font-bold text-slate-700">A</span>
                <input
                  type="color"
                  value={activeTextStyle.color}
                  onChange={(e) =>
                    applyTextFormat(
                      { kind: 'color', value: e.target.value },
                      { color: e.target.value }
                    )
                  }
                  className="w-4 h-4 border-0 p-0 bg-transparent cursor-pointer"
                />
              </label>
            </div>

            {/* Alignment */}
            <div
              data-format-control="true"
              className="flex items-center gap-0.5 pr-2 border-r border-slate-200"
            >
              {(['left', 'center', 'right'] as const).map((align) => {
                const Icon =
                  align === 'left'
                    ? AlignLeft
                    : align === 'center'
                    ? AlignCenter
                    : AlignRight;
                return (
                  <button
                    key={align}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => updateTextDefaults({ align })}
                    className={`p-1.5 rounded-md cursor-pointer ${
                      activeTextStyle.align === align
                        ? 'bg-blue-100 text-blue-700'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                    title={
                      align === 'left'
                        ? t(lang, 'alignLeftTitle')
                        : align === 'center'
                        ? t(lang, 'alignCenterTitle')
                        : t(lang, 'alignRightTitle')
                    }
                  >
                    <Icon className="w-3.5 h-3.5" />
                  </button>
                );
              })}
            </div>

            {/* Quick element actions */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={duplicateSelectedElement}
                disabled={!selectedElementId}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs text-slate-700 hover:bg-slate-100 disabled:opacity-35 cursor-pointer disabled:cursor-default"
                title={t(lang, 'duplicateTitle')}
              >
                <Copy className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">{t(lang, 'duplicate')}</span>
              </button>
              <button
                type="button"
                onClick={deleteSelectedElement}
                disabled={!selectedElementId}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs text-rose-600 hover:bg-rose-50 disabled:opacity-35 cursor-pointer disabled:cursor-default"
                title={t(lang, 'deleteTitle')}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">{t(lang, 'delete')}</span>
              </button>
            </div>
          </>
        )}

        {activeTab === 'insert' && (
          <>
            <div className="flex items-center gap-1 pr-2 border-r border-slate-200">
              <button
                type="button"
                onClick={() => setActiveTool('text')}
                className={toolBtnClass('text')}
              >
                <Type className="w-3.5 h-3.5" />
                <span>{t(lang, 'textBox')}</span>
              </button>
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5 text-emerald-600" />
                <span>{t(lang, 'image')}</span>
              </button>
              <button
                type="button"
                onClick={() => imagesToPdfInputRef.current?.click()}
                title={t(lang, 'imagesToPdfTitle')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Images className="w-3.5 h-3.5 text-teal-600" />
                <span>{t(lang, 'imagesToPdf')}</span>
              </button>
              <button
                type="button"
                onClick={() => insertTable(3, 3)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Table2 className="w-3.5 h-3.5 text-indigo-600" />
                <span>{t(lang, 'table')}</span>
              </button>
              <button
                type="button"
                onClick={() => addBlankPage(activePage?.id)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <FilePlus className="w-3.5 h-3.5 text-blue-600" />
                <span>{t(lang, 'blankPage')}</span>
              </button>
            </div>

            <div className="flex items-center gap-1 pr-2 border-r border-slate-200">
              <button
                type="button"
                onClick={() => setSignatureModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 cursor-pointer"
              >
                <Signature className="w-3.5 h-3.5" />
                <span>{t(lang, 'signature')}</span>
              </button>
              <button
                type="button"
                onClick={() => insertQuickStamp('check')}
                title={t(lang, 'stampCheckTitle')}
                className="px-2 py-1.5 rounded-md text-xs font-bold text-emerald-700 hover:bg-emerald-50 cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertQuickStamp('cross')}
                title={t(lang, 'stampCrossTitle')}
                className="px-2 py-1.5 rounded-md text-xs font-bold text-rose-600 hover:bg-rose-50 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => insertQuickStamp('date')}
                title={t(lang, 'stampDateTitle')}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Calendar className="w-3.5 h-3.5 text-blue-600" />
                <span>{t(lang, 'stampDate')}</span>
              </button>
              <button
                type="button"
                onClick={() => insertQuickStamp('checkbox')}
                title={t(lang, 'stampCheckboxTitle')}
                className="px-2 py-1.5 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                ☐
              </button>
            </div>

            <div className="flex items-center gap-1 pr-2 border-r border-slate-200">
              <button
                type="button"
                onClick={() => setActiveTool('rect')}
                className={toolBtnClass('rect')}
              >
                <Square className="w-3.5 h-3.5" />
                <span>{t(lang, 'rectangle')}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTool('ellipse')}
                className={toolBtnClass('ellipse')}
              >
                <Circle className="w-3.5 h-3.5" />
                <span>{t(lang, 'circle')}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTool('line')}
                className={toolBtnClass('line')}
              >
                <Minus className="w-3.5 h-3.5" />
                <span>{t(lang, 'line')}</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActiveTool('draw')}
                className={toolBtnClass('draw')}
              >
                <PenTool className="w-3.5 h-3.5" />
                <span>{t(lang, 'drawSign')}</span>
              </button>
              <input
                type="color"
                value={drawColor}
                onChange={(e) => setDrawColor(e.target.value)}
                title={t(lang, 'penColorTitle')}
                className="w-6 h-6 rounded border border-slate-200 cursor-pointer"
              />
              <select
                value={drawWidth}
                onChange={(e) => setDrawWidth(Number(e.target.value))}
                aria-label="Pen thickness"
                className="h-7 px-1.5 text-xs border border-slate-200 rounded-md bg-white"
              >
                {[1, 2, 3, 5, 8].map((w) => (
                  <option key={w} value={w}>
                    {w}pt
                  </option>
                ))}
              </select>
            </div>
          </>
        )}

        {activeTab === 'layout' && activePage && (
          <>
            {/* Page Size Menu & Presets */}
            <div className="flex items-center gap-1.5 pr-2 border-r border-slate-200">
              <PageSizeMenu buttonLabel={t(lang, 'pageSize')} />
              <select
                aria-label="Page size preset"
                value={
                  PAGE_PRESETS.find(
                    (p) =>
                      Math.abs(p.widthPt - activePage.widthPt) < 2 &&
                      Math.abs(p.heightPt - activePage.heightPt) < 2
                  )?.id ?? 'custom'
                }
                onChange={(e) => {
                  const preset = PAGE_PRESETS.find((p) => p.id === e.target.value);
                  if (preset) {
                    resizePage(activePage.id, preset.widthPt, preset.heightPt, applyToAll);
                  }
                }}
                className="h-7 px-2 text-xs border border-slate-200 rounded-md bg-white text-slate-800"
              >
                <option value="custom" disabled>
                  {t(lang, 'customSize')}
                </option>
                {PAGE_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} ({p.description})
                  </option>
                ))}
              </select>
            </div>

            {/* Custom Width & Page Length */}
            <div className="flex items-center gap-1.5 pr-2 border-r border-slate-200">
              <label className="flex items-center gap-1 text-xs text-slate-600">
                <span className="font-medium">{t(lang, 'width')}</span>
                <input
                  type="number"
                  step={unit === 'in' ? 0.25 : unit === 'px' ? 10 : 5}
                  value={widthDisplay}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (v > 0) {
                      resizePage(
                        activePage.id,
                        unitToPt(v, unit),
                        activePage.heightPt,
                        applyToAll
                      );
                    }
                  }}
                  className="w-16 h-7 px-1.5 text-xs border border-slate-200 rounded-md bg-white text-slate-900"
                />
              </label>

              <label className="flex items-center gap-1 text-xs text-slate-600">
                <span className="font-semibold text-blue-700">{t(lang, 'length')}</span>
                <input
                  type="number"
                  step={unit === 'in' ? 0.5 : unit === 'px' ? 20 : 10}
                  value={heightDisplay}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (v > 0) {
                      resizePage(
                        activePage.id,
                        activePage.widthPt,
                        unitToPt(v, unit),
                        applyToAll
                      );
                    }
                  }}
                  className="w-16 h-7 px-1.5 text-xs border border-blue-300 rounded-md bg-blue-50/40 text-slate-900 font-medium"
                />
              </label>

              <select
                aria-label="Dimension unit"
                value={unit}
                onChange={(e) => setUnit(e.target.value as Unit)}
                className="h-7 px-1 text-[11px] font-medium border border-slate-200 rounded-md bg-slate-50 text-slate-700"
              >
                <option value="px">px</option>
                <option value="mm">mm</option>
                <option value="in">in</option>
                <option value="pt">pt</option>
              </select>

              <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 ml-1 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={applyToAll}
                  onChange={(e) => setApplyToAll(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>{t(lang, 'all')}</span>
              </label>
            </div>

            {/* Orientation, Fit Length & Return to Original */}
            <div className="flex items-center gap-1 pr-2 border-r border-slate-200">
              <button
                type="button"
                onClick={() => {
                  const isLandscape = activePage.widthPt > activePage.heightPt;
                  if (isLandscape) {
                    resizePage(activePage.id, activePage.heightPt, activePage.widthPt, applyToAll);
                  }
                }}
                title={t(lang, 'portraitTitle')}
                className={`p-1.5 rounded-md cursor-pointer ${
                  activePage.heightPt >= activePage.widthPt
                    ? 'bg-blue-100 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <RectangleVertical className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  const isPortrait = activePage.heightPt >= activePage.widthPt;
                  if (isPortrait) {
                    resizePage(activePage.id, activePage.heightPt, activePage.widthPt, applyToAll);
                  }
                }}
                title={t(lang, 'landscapeTitle')}
                className={`p-1.5 rounded-md cursor-pointer ${
                  activePage.widthPt > activePage.heightPt
                    ? 'bg-blue-100 text-blue-700'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
              >
                <RectangleHorizontal className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => fitPageLengthToContent(activePage.id)}
                title={t(lang, 'fitLengthTitle')}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 cursor-pointer"
              >
                <ArrowUpDown className="w-3.5 h-3.5" />
                <span>{t(lang, 'fitLength')}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  resetPageSize(activePage.id, applyToAll);
                  pushToast(
                    applyToAll
                      ? t(lang, 'toastReturnedAllOriginalShort')
                      : t(lang, 'toastReturnedPageOriginalShort'),
                    'success'
                  );
                }}
                title={t(lang, 'originalSizeTitle')}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t(lang, 'originalSize')}</span>
              </button>
            </div>

            {/* Rotate, Background, Margins, Page Actions */}
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => rotatePage(activePage.id, -90)}
                title={t(lang, 'rotateCcwTitle')}
                className="p-1.5 rounded-md text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => rotatePage(activePage.id, 90)}
                title={t(lang, 'rotateCwTitle')}
                className="p-1.5 rounded-md text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>

              <label
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md hover:bg-slate-100 text-xs text-slate-700 cursor-pointer"
                title={t(lang, 'pageBgTitle')}
              >
                <span>{t(lang, 'bgShort')}</span>
                <input
                  type="color"
                  value={activePage.backgroundColor}
                  onChange={(e) =>
                    setPageBackground(activePage.id, e.target.value, applyToAll)
                  }
                  className="w-4 h-4 border border-slate-300 rounded cursor-pointer"
                />
              </label>

              <button
                type="button"
                onClick={toggleMargins}
                className={`inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs cursor-pointer ${
                  showMargins
                    ? 'bg-slate-200/80 text-slate-900 font-medium'
                    : 'text-slate-600 hover:bg-slate-100'
                }`}
                title={t(lang, 'marginsToggleTitle')}
              >
                <Ruler className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">{t(lang, 'margins')}</span>
              </button>

              <button
                type="button"
                onClick={() => setPageToolsModalOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 cursor-pointer"
              >
                <Scissors className="w-3.5 h-3.5" />
                <span>{t(lang, 'pageTools')}</span>
              </button>
              <button
                type="button"
                onClick={() => void exportPageAsPng(activePage.id)}
                title={t(lang, 'exportPngTitle')}
                className="inline-flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <ImageDown className="w-3.5 h-3.5 text-emerald-600" />
                <span className="hidden xl:inline">{t(lang, 'exportPng')}</span>
              </button>

              <button
                type="button"
                onClick={() => duplicatePage(activePage.id)}
                title={t(lang, 'duplicatePageTitle')}
                className="p-1.5 rounded-md text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => deletePage(activePage.id)}
                disabled={pages.length <= 1}
                title={t(lang, 'deletePageTitle')}
                className="p-1.5 rounded-md text-rose-600 hover:bg-rose-50 disabled:opacity-35 cursor-pointer disabled:cursor-default"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </>
        )}

        {activeTab === 'edit-pdf' && (
          <>
            <div className="flex items-center gap-1.5 pr-2 border-r border-slate-200">
              <button
                type="button"
                onClick={() => setActiveTool('edit-pdf-text')}
                className={toolBtnClass('edit-pdf-text', true)}
                title={t(lang, 'editExistingTextTitle')}
              >
                <ScanText className="w-3.5 h-3.5" />
                <span>{t(lang, 'editExistingText')}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTool('select')}
                className={toolBtnClass('select')}
              >
                <MousePointer2 className="w-3.5 h-3.5" />
                <span>{t(lang, 'select')}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTool('text')}
                className={toolBtnClass('text')}
              >
                <Type className="w-3.5 h-3.5" />
                <span>{t(lang, 'addText')}</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 pr-2 border-r border-slate-200">
              <button
                type="button"
                onClick={() => setActiveTool('whiteout')}
                className={toolBtnClass('whiteout')}
                title={t(lang, 'whiteoutTitle')}
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>{t(lang, 'whiteout')}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTool('redact')}
                className={toolBtnClass('redact')}
                title={t(lang, 'redactTitle')}
              >
                <ShieldAlert className="w-3.5 h-3.5" />
                <span>{t(lang, 'redact')}</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTool('highlight')}
                className={toolBtnClass('highlight')}
                title={t(lang, 'highlightTitle')}
              >
                <Highlighter className="w-3.5 h-3.5" />
                <span>{t(lang, 'highlight')}</span>
              </button>
              <div className="flex items-center gap-1">
                {['#fde047', '#86efac', '#fda4af', '#93c5fd'].map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      setHighlightColor(c);
                      setActiveTool('highlight');
                    }}
                    className={`w-4 h-4 rounded-full border cursor-pointer ${
                      highlightColor === c
                        ? 'border-slate-900 scale-110'
                        : 'border-slate-300'
                    }`}
                    style={{ backgroundColor: c }}
                    title={t(lang, 'highlightColorTitle')}
                  />
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSignatureModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 cursor-pointer"
              >
                <Signature className="w-3.5 h-3.5" />
                <span>{t(lang, 'signature')}</span>
              </button>
              <button
                type="button"
                onClick={() => setPageToolsModalOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Scissors className="w-3.5 h-3.5 text-indigo-600" />
                <span>{t(lang, 'pageTools')}</span>
              </button>
              {activePage && <PageSizeMenu buttonLabel={t(lang, 'pageSizeLength')} align="right" />}
            </div>
          </>
        )}
      </div>

      <input
        ref={imageInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => void onImagePicked(e)}
      />
      <input
        ref={imagesToPdfInputRef}
        type="file"
        multiple
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          void importImagesAsPages(files);
        }}
      />
    </div>
  );
};
