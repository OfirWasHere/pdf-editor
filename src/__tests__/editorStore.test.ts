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

  it('replaces detected PDF text blocks and restores them on delete', () => {
    const s = useEditorStore.getState();
    const pageId = s.pages[0].id;
    s.replacePdfTextBlock(pageId, {
      id: 'blk_1',
      text: 'Original Invoice Total',
      x: 100,
      y: 200,
      width: 160,
      height: 18,
      fontSize: 12,
      fontFamily: 'helvetica',
      bold: true,
      italic: false,
    });

    const after = useEditorStore.getState();
    expect(after.pages[0].replacedBlockIds).toContain('blk_1');
    const added = after.pages[0].elements.find((e) => e.id === after.selectedElementId);
    expect(added?.type).toBe('text');
    if (added?.type === 'text') {
      expect(added.text).toBe('Original Invoice Total');
      expect(added.isPdfReplacement).toBe(true);
      expect(added.backgroundColor).toBe('#ffffff');
    }

    after.deleteSelectedElement();
    expect(useEditorStore.getState().pages[0].replacedBlockIds).not.toContain('blk_1');
  });

  it('supports UI scale clamping, Easy Reading (Senior Mode), and resetting UI prefs', () => {
    const s = useEditorStore.getState();
    s.updateUiPrefs({ uiScale: 220 });
    expect(useEditorStore.getState().uiPrefs.uiScale).toBe(160);

    s.updateUiPrefs({ uiScale: 40 });
    expect(useEditorStore.getState().uiPrefs.uiScale).toBe(80);

    useEditorStore.getState().applySeniorMode();
    const senior = useEditorStore.getState();
    expect(senior.uiPrefs.uiScale).toBe(135);
    expect(senior.uiPrefs.highContrast).toBe(true);
    expect(senior.uiPrefs.boldUiText).toBe(true);
    expect(senior.uiPrefs.alwaysShowLabels).toBe(true);
    expect(senior.textDefaults.fontSize).toBeGreaterThanOrEqual(16);

    senior.resetUiPrefs();
    expect(useEditorStore.getState().uiPrefs).toEqual({
      uiScale: 100,
      highContrast: false,
      boldUiText: false,
      alwaysShowLabels: false,
    });
  });
});
