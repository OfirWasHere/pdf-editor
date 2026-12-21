import { beforeEach, describe, expect, it } from 'vitest';
import { useEditorStore } from '../store/useEditorStore';

describe('useEditorStore', () => {
  beforeEach(() => {
    useEditorStore.getState().newBlankDocument('a4');
  });

  it('supports resizing page width & length, returning to original size, and undoing/redoing', () => {
    const store = useEditorStore.getState();
    const pageId = store.pages[0].id;
    const origWidth = store.pages[0].widthPt;
    const origHeight = store.pages[0].heightPt;

    store.resizePage(pageId, 900, 1300);
    expect(useEditorStore.getState().pages[0].widthPt).toBe(900);
    expect(useEditorStore.getState().pages[0].heightPt).toBe(1300);

    useEditorStore.getState().resetPageSize(pageId);
    expect(useEditorStore.getState().pages[0].widthPt).toBeCloseTo(origWidth, 1);
    expect(useEditorStore.getState().pages[0].heightPt).toBeCloseTo(origHeight, 1);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().pages[0].widthPt).toBe(900);
    expect(useEditorStore.getState().pages[0].heightPt).toBe(1300);

    useEditorStore.getState().redo();
    expect(useEditorStore.getState().pages[0].widthPt).toBeCloseTo(origWidth, 1);
    expect(useEditorStore.getState().pages[0].heightPt).toBeCloseTo(origHeight, 1);
  });

  it('adds, duplicates, reorders, and rotates pages', () => {
    const s = useEditorStore.getState();
    const firstId = s.pages[0].id;
    s.addBlankPage(firstId);
    expect(useEditorStore.getState().pages).toHaveLength(2);

    const secondId = useEditorStore.getState().pages[1].id;
    useEditorStore.getState().reorderPages(0, 1);
    expect(useEditorStore.getState().pages[0].id).toBe(secondId);

    const beforeW = useEditorStore.getState().pages[0].widthPt;
    const beforeH = useEditorStore.getState().pages[0].heightPt;
    useEditorStore.getState().rotatePage(secondId, 90);
    expect(useEditorStore.getState().pages[0].rotation).toBe(90);
    expect(useEditorStore.getState().pages[0].widthPt).toBeCloseTo(beforeH, 1);
    expect(useEditorStore.getState().pages[0].heightPt).toBeCloseTo(beforeW, 1);
  });

  it('replaces detected PDF text blocks, preserves original font until explicitly changed, and restores on delete', () => {
    const s = useEditorStore.getState();
    const pageId = s.pages[0].id;
    s.replacePdfTextBlock(
      pageId,
      {
        id: 'blk_1',
        text: 'Original Invoice Total',
        x: 100,
        y: 200,
        width: 160,
        height: 18,
        fontSize: 18.5,
        fontFamily: 'times',
        originalFontName: 'Georgia',
        bold: true,
        italic: false,
        direction: 'ltr',
      },
      { textColor: '#1e3a8a', backgroundColor: '#f8fafc' }
    );

    const after = useEditorStore.getState();
    expect(after.pages[0].replacedBlockIds).toContain('blk_1');
    const added = after.pages[0].elements.find((e) => e.id === after.selectedElementId);
    expect(added?.type).toBe('text');
    if (added?.type === 'text') {
      expect(added.text).toBe('Original Invoice Total');
      expect(added.originalFontName).toBe('Georgia');
      expect(added.fontFamily).toBe('times');
      expect(added.color).toBe('#1e3a8a');
      expect(added.backgroundColor).toBe('#f8fafc');
      expect(added.isPdfReplacement).toBe(true);
      expect(added.originalMask).toEqual({ x: 100, y: 200, width: 160, height: 18 });
    }

    // Changing text or size or color must NOT overwrite originalFontName
    after.updateTextDefaults({ fontSize: 20 });
    const afterSizeChange = useEditorStore
      .getState()
      .pages[0].elements.find((e) => e.id === after.selectedElementId);
    if (afterSizeChange?.type === 'text') {
      expect(afterSizeChange.originalFontName).toBe('Georgia');
    }

    // Explicitly changing fontFamily clears originalFontName
    useEditorStore.getState().updateTextDefaults({ fontFamily: 'courier' });
    const afterFontChange = useEditorStore
      .getState()
      .pages[0].elements.find((e) => e.id === after.selectedElementId);
    if (afterFontChange?.type === 'text') {
      expect(afterFontChange.fontFamily).toBe('courier');
      expect(afterFontChange.originalFontName).toBeUndefined();
    }

    useEditorStore.getState().deleteSelectedElement();
    expect(useEditorStore.getState().pages[0].replacedBlockIds).not.toContain('blk_1');
  });

  it('auto-reverts an unmodified PDF text replacement when deselected and keeps RTL right-aligned', () => {
    const s = useEditorStore.getState();
    const pageId = s.pages[0].id;
    s.replacePdfTextBlock(pageId, {
      id: 'blk_rtl',
      text: 'פריט ראשון ברשימה',
      x: 320,
      y: 150,
      width: 180,
      height: 16,
      fontSize: 12,
      fontFamily: 'helvetica',
      originalFontName: 'David',
      bold: false,
      italic: false,
      direction: 'rtl',
    });

    const el = useEditorStore.getState().pages[0].elements.find((e) => e.type === 'text' && e.replacedBlockId === 'blk_rtl');
    expect(el?.type).toBe('text');
    if (el?.type === 'text') {
      expect(el.direction).toBe('rtl');
      expect(el.align).toBe('right');
      // RTL box must keep its right edge anchored so it never covers bullets/numbers on the right!
      expect(el.x + el.width).toBeCloseTo(320 + 180, 1);
    }

    // Deselecting without changing text or style restores the untouched original PDF block
    useEditorStore.getState().selectElement(pageId, null);
    expect(useEditorStore.getState().pages[0].replacedBlockIds).not.toContain('blk_rtl');
  });

  it('keeps PDF replacement when styled via Inspector and strips replacement mask on duplicate', () => {
    const s = useEditorStore.getState();
    const pageId = s.pages[0].id;
    s.replacePdfTextBlock(pageId, {
      id: 'blk_dup',
      text: 'Headline',
      x: 50,
      y: 80,
      width: 120,
      height: 20,
      fontSize: 16,
      fontFamily: 'helvetica',
      bold: true,
      italic: false,
      direction: 'ltr',
    });

    const origId = useEditorStore.getState().selectedElementId!;
    // Changing color via updateElement (InspectorPanel) must mark styleModified so deselect keeps it
    useEditorStore.getState().updateElement(pageId, origId, { color: '#dc2626' }, true);
    useEditorStore.getState().selectElement(pageId, null);
    expect(useEditorStore.getState().pages[0].replacedBlockIds).toContain('blk_dup');

    // Duplicating a PDF replacement must produce an independent text box with no stale whiteout mask
    useEditorStore.getState().selectElement(pageId, origId);
    useEditorStore.getState().duplicateSelectedElement();
    const dupId = useEditorStore.getState().selectedElementId!;
    expect(dupId).not.toBe(origId);
    const dupEl = useEditorStore.getState().pages[0].elements.find((e) => e.id === dupId);
    expect(dupEl?.type).toBe('text');
    if (dupEl?.type === 'text') {
      expect(dupEl.isPdfReplacement).toBeUndefined();
      expect(dupEl.originalMask).toBeUndefined();
      expect(dupEl.replacedBlockId).toBeUndefined();
      expect(dupEl.backgroundColor).toBe('transparent');
    }
  });

  it('supports UI scale clamping, Dark/Light theme, Easy Reading (Senior Mode), and Reset All Settings', () => {
    const s = useEditorStore.getState();
    s.updateUiPrefs({ uiScale: 220, theme: 'dark' });
    expect(useEditorStore.getState().uiPrefs.uiScale).toBe(160);
    expect(useEditorStore.getState().uiPrefs.theme).toBe('dark');

    s.updateUiPrefs({ uiScale: 40 });
    expect(useEditorStore.getState().uiPrefs.uiScale).toBe(80);

    useEditorStore.getState().setUnit('mm');
    useEditorStore.getState().toggleInspector();
    useEditorStore.getState().applySeniorMode();
    const senior = useEditorStore.getState();
    expect(senior.uiPrefs.theme).toBe('dark');
    expect(senior.uiPrefs.uiScale).toBe(135);
    expect(senior.uiPrefs.highContrast).toBe(true);
    expect(senior.uiPrefs.boldUiText).toBe(true);
    expect(senior.uiPrefs.alwaysShowLabels).toBe(true);
    expect(senior.textDefaults.fontSize).toBeGreaterThanOrEqual(16);

    senior.resetAllSettings();
    const resetState = useEditorStore.getState();
    expect(resetState.uiPrefs).toEqual({
      language: 'en',
      theme: 'light',
      uiScale: 100,
      highContrast: false,
      boldUiText: false,
      alwaysShowLabels: false,
    });
    expect(resetState.unit).toBe('px');
    expect(resetState.showInspector).toBe(true);
    expect(resetState.textDefaults.fontSize).toBe(12);
  });

  it('inserts and resizes tables, inserts quick stamps, and updates watermark & page numbers', () => {
    const s = useEditorStore.getState();
    s.insertTable(2, 3);
    const tblId = useEditorStore.getState().selectedElementId!;
    const pageId = useEditorStore.getState().pages[0].id;
    useEditorStore.getState().updateTableCell(pageId, tblId, 1, 2, '42');
    useEditorStore.getState().resizeTableGrid(pageId, tblId, 4, 2);

    const tbl = useEditorStore.getState().pages[0].elements.find((e) => e.id === tblId);
    expect(tbl?.type).toBe('table');
    if (tbl?.type === 'table') {
      expect(tbl.rows).toBe(4);
      expect(tbl.cols).toBe(2);
      expect(tbl.cells).toHaveLength(4);
      expect(tbl.cells[0]).toHaveLength(2);
    }

    useEditorStore.getState().insertQuickStamp('check');
    const stamp = useEditorStore.getState().pages[0].elements.find(
      (e) => e.id === useEditorStore.getState().selectedElementId
    );
    expect(stamp?.type).toBe('text');
    if (stamp?.type === 'text') {
      expect(stamp.text).toBe('✓');
    }

    useEditorStore.getState().updateWatermark({ enabled: true, text: 'CONFIDENTIAL' });
    useEditorStore.getState().updatePageNumbers({ enabled: true, format: 'hebrew' });
    expect(useEditorStore.getState().watermark.enabled).toBe(true);
    expect(useEditorStore.getState().pageNumbers.format).toBe('hebrew');
  });
});
