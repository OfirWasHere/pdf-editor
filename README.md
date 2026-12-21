# PDF Studio — Fast Browser PDF Editor & Document Maker

[English User Guide](#english-user-guide) | [מדריך שימוש בעברית](#מדריך-שימוש-בעברית) | [Developer & AI Handoff (`AI_README.md`)](./AI_README.md)

A fast, privacy-first **PDF Editor & Document Maker** inspired by **Adobe Acrobat** and **Microsoft Word**. Everything runs 100% locally inside your web browser — your PDFs are never uploaded to any external server.

---

## English User Guide

### Why PDF Studio?
- **PDF-Editor-First:** Drag and drop any `.pdf` and click directly on existing text to edit it in place — keeping the original font, boldness, colors, Hebrew/RTL direction, bullet points (`•`), and numbered lists (`1. 2. 3.`) intact unless you explicitly change them.
- **Full Page Width & Length Control:** Make any page longer, shorter, wider, or narrower (for both imported PDFs and new documents) using pixel (`px`), `mm`, `in`, or `pt` inputs — or by dragging the page edges directly on screen.
- **Accessible for All Screens & Ages:** Built-in **Options** menu with **UI Scaling (`80%–160%`)**, **Compact Mode** for small laptops, and one-click **Easy Reading (Senior Mode)** with big letters, high contrast, bold menus, and clear text labels on buttons.
- **Fast & Smooth:** Uses a dedicated background Web Worker (`pdfjs-dist`), lazy viewport rendering (so long PDFs stay responsive), and lossless local `.pdf` export (`pdf-lib`).

---

### Quick Start (Running Locally)

**Requirements:** Node.js 18+ (includes `npm`).

```bash
npm install
npm run dev
```

Open the local URL shown in the terminal (usually `http://localhost:5173`).

---

### Complete Feature List

#### 1. Opening, Merging & Creating Documents
- **Drag & Drop PDF:** Drop any `.pdf` anywhere onto the window to open it immediately.
- **Merge / Append PDFs:** Click **Merge PDF** in the top bar, or **hold `Shift` while dropping** a second `.pdf` onto the window to append its pages to your current document.
- **New Blank Document:** Click **New** in the top bar to start a fresh Word-style blank page.
- **Rename Document:** Click the title in the top-left bar to rename the file before saving.

#### 2. Editing Existing PDF Text (Acrobat-Style)
- **Instant Click-to-Edit:** In normal **Select** mode, hover over any text in an imported PDF and click it once to start typing immediately.
- **Preserves Original Styling:** Automatically detects the original PDF font family, bold/italic/weight (`500`–`800`), text color, background color, and text direction (**LTR & Hebrew/Arabic RTL**). The original font stays locked until you choose a different font from the **Home** tab or right **Properties** panel.
- **Protects Lists & Bullets:** Uses a tight mask strictly over the edited text bounds so adjacent bullets (`•`), numbered markers (`1.`, `2.`, `3.`, `א.`), and lines are never accidentally erased.
- **Auto-Revert if Unchanged:** Clicking a text line and clicking away without modifying text or style leaves the original PDF vector text completely untouched.
- **See All Editable Text at Once:** Open the **Edit PDF** tab and click **Edit Existing Text** to display dashed outlines around every detected text line on the page.

#### 3. Adding Content & Annotations
- **Home Tab:** Switch between **Select** and **Add Text**, choose from **23 built-in & web fonts** (Sans-Serif, **Hebrew / Bilingual** like *Heebo*, *Assistant*, *Rubik*, *Alef*, *David*, *Frank Ruhl*, Serif, Monospace, and Handwriting), Font Size, **Bold / Italic / Underline**, Text Color, Alignment, Duplicate, and Delete. **Highlight specific words inside a text box** to apply formatting strictly to the selected text!
- **Insert Tab:** Insert **Text Box**, **Image**, **Images → PDF** (turn multiple photos into PDF pages), **Editable Table** (customize rows/columns/header in Properties), **Blank Page**, **Saved Signatures** (Draw, Type in handwriting fonts, or Upload + save for 1-click reuse), **Quick Stamps** (`✓`, `✗`, Today's Date, `☐`), **Shapes**, and **Draw**.
- **Edit PDF Tab:** **Edit Existing Text**, **Whiteout**, **Redact (Black)** (permanent black redaction bar), **Highlight** (4 colors), **Signature**, **Split / Watermark / Page Numbers**, and **Page Size & Length**.
- **Find & Replace (`Ctrl+F`), Direct Print (`Ctrl+P`), Auto-Save & Smart Snap Guides:** Search and replace across all pages (both PDF text and new boxes), print directly with `Ctrl+P`, auto-save work locally to IndexedDB with session restore, rotate any element via its rotation handle, and snap neatly to margins & sibling elements with magnetic alignment guides (hold `Alt` to disable snap).
- **Moving & Resizing Elements:**
  - Click any text box to type right away — **resize handles and the floating `Move` + `Wider` bar stay visible even while typing!**
  - Grab the blue **Move** button or the top border of a text box to drag it anywhere, or use **Arrow keys** (`Shift + Arrow` for bigger steps) when selected.
  - Grab anywhere along the **left or right side edge** (wide vertical resize pills), click the **Wider** button (`↔ Wider`) to quickly expand the box width, or drag any corner/top/bottom handle (hold `Shift` while resizing an image to lock aspect ratio).

#### 4. Changing Page Size, Width & Length
You can resize any single page, a specific page, or all pages at once in **three ways**:
1. **Direct Canvas Handles:**
   - Drag the **bottom handle** (`Drag to change page length`) vertically to make a page longer or shorter.
   - Drag the **right handle** horizontally to make a page wider or narrower.
2. **Page Size & Length Menu** (available in **Page Layout** and **Edit PDF** tabs):
   - Choose the **Target Page** (`Current Page`, a specific `Page 1 / Page 2 / ...`, or `All Pages`).
   - Switch units between **`px`** (pixels), **`mm`**, **`in`**, and **`pt`**.
   - Type exact **Width** and **Height / Length** values or use the quick `−` / `+` nudge buttons.
   - Click **Swap** for Portrait/Landscape, pick a preset (**A4**, **US Letter**, **US Legal**, **Tabloid**, **A5**, **Long Page**, **Widescreen 16:9**), click **Fit Length to Content**, or click **Return to Original** to restore a page's original size and rotation.
3. **Right Properties Panel (`Page Setup`):** Click empty canvas space (deselect elements) to access the same **Select Page**, Width/Length inputs, Wider/Narrower/Longer/Shorter buttons, **Return to Original**, Page Background color, and Word-style Margins.

#### 5. Organizing Pages (Left Sidebar)
- **Jump to Page:** Click any thumbnail in the left **Pages** sidebar.
- **Reorder Pages:** Drag and drop page thumbnails up or down to change page order.
- **Per-Page Quick Actions:** Hover over any thumbnail to **Rotate 90°**, **Duplicate**, or **Delete** that page.
- **Add Page:** Click `+` at the top or **+ Add Page** at the bottom of the sidebar.

#### 6. Display & Accessibility Options (Light/Dark Mode, Big/Small Screens & Senior Mode)
Click **Options** in the top bar (or **UI 100%** in the bottom status bar) to customize the interface:
- **Language Switcher (`English` / `עברית`):** Switch the interface between English and Hebrew (`RTL`) right from **Options**.
- **Light Mode / Dark Mode:** Switch between crisp Light Mode and eye-friendly Dark Mode for all toolbars, panels, and menus (your PDF pages always keep their true paper and ink colors for accurate editing).
- **Easy Reading (Senior Mode):** One-click preset that enlarges menus & letters to **135%**, enables **High Contrast Mode**, **Bold Menu & Button Letters**, **Always Show Text Labels on Buttons** (*Undo*, *Redo*, *Open PDF*, *Pages*, *Properties*, *Fit*), and sets new text size to **16 pt**.
- **Compact (Small Screen):** One-click **85%** UI preset to maximize workspace on small laptops.
- **Custom UI Scale Slider (`80%`–`160%`):** Scales menus, icons, and panels smoothly without distorting your PDF page dimensions.
- **Workspace Toggles:** Show/hide the **Pages Sidebar**, **Properties Panel**, and **Margin Guides**, and choose your preferred measurement unit (`px`, `mm`, `in`, `pt`).
- **Reset All Settings:** All settings save automatically in your browser, and you can click **Reset All Settings** anytime to restore every setting (theme, UI scale, accessibility toggles, units, default font size, and panels) back to factory defaults.

#### 7. Saving / Exporting Your PDF
- Click **Save PDF** in the top-right corner (or press **`Ctrl+S`**) to download your edited `.pdf`.
- Original imported PDF pages are preserved losslessly (including custom extended/resized pages), and edited Hebrew/RTL text, bullets, shapes, highlights, images, and signatures are embedded directly into the exported file.

---

### Step-by-Step How-To Walkthroughs

1. **Edit an existing PDF and save it:**
   1. Drag your `.pdf` file onto the browser window (or click **Open PDF**).
   2. Click directly on any line of text you want to change and type your edits.
   3. Use **Whiteout / Cover** to hide unwanted elements or **Highlight** / **Draw / Sign** to annotate.
   4. Click **Save PDF** (or press `Ctrl+S`) to download the updated PDF.

2. **Make a page longer or wider (and return it to original size later):**
   1. Either drag the **bottom grip** (for length) or **right grip** (for width) directly on the page — **or** click **Page Size & Length** in the toolbar.
   2. Pick your unit (`px`, `mm`, `in`, `pt`), select **Current Page**, a specific page, or **All Pages**, and type your exact width and height.
   3. Want to undo custom sizing later? Open **Page Size & Length** (or the right **Page Setup** panel), select the page (or **All Pages**), and click **Return to Original**.

3. **Combine (merge) multiple PDFs:**
   1. Open the first PDF.
   2. Click **Merge PDF** in the top bar (or hold **`Shift`** and drop the second PDF onto the window).
   3. Drag thumbnails in the left **Pages** sidebar to reorder pages, then click **Save PDF**.

4. **Set up Big Letters / Easy Reading for older users:**
   1. Click **Options** in the top-right bar.
   2. Click **Easy Reading (Senior Mode)** (or slide **Interface Size** up to `140%–160%`).
   3. Click **Done** — the setting stays saved automatically for next time.

---

### Keyboard Shortcuts & Cheat Sheet

Click **Shortcuts** in the top bar (or press **`Ctrl + /`** or **`?`**) anytime to open the built-in **Keyboard Shortcuts Cheat Sheet** modal.

| Shortcut / Action | What It Does |
| --- | --- |
| `Ctrl + B` / `Ctrl + I` / `Ctrl + U` | Toggle **Bold**, *Italic*, or <u>Underline</u> (works while typing or when a text box is selected!) |
| `Ctrl + ]` / `Ctrl + [` (or `Ctrl + Shift + > / <`) | Increase / decrease font size by `2 pt` |
| `Ctrl + Shift + L` / `E` / `R` | Align text Left / Center / Right |
| `V` / `T` / `H` / `W` / `D` | Quick switch tools: Select, Add Text, Highlight, Whiteout, Draw/Sign |
| `Ctrl + Enter` | Insert new blank page after current page |
| `Ctrl + S` | Save / Export PDF |
| `Ctrl + Z` | Undo (up to 60 steps) |
| `Ctrl + Y` or `Ctrl + Shift + Z` | Redo |
| `Ctrl + D` | Duplicate selected element |
| `Delete` / `Backspace` | Delete selected element (when not typing inside text) |
| `Arrow Keys` (`Shift + Arrow`) | Nudge selected element cleanly (`2 pt` / `10 pt`) |
| `Esc` | Exit text editing, deselect, close modal, and return to Select tool |
| `Ctrl + +` / `Ctrl + -` / `Ctrl + 0` | Zoom in / Zoom out / Reset zoom to 100% |
| `Ctrl + Mouse Wheel` | Zoom in / out smoothly |
| `Shift + Drag & Drop PDF` | Append / merge PDF pages into the current document |
| `Shift + Drag Image Handle` | Resize image while locking its aspect ratio |
| `Ctrl + /` or `?` | Open / close the Shortcuts Cheat Sheet modal |

---

## מדריך שימוש בעברית

### מה התוכנה עושה?
**PDF Studio** הוא עורך ויוצר PDF מהיר שפועל **100% בתוך הדפדפן** (בלי להעלות קבצים לשרת חיצוני — פרטיות מלאה ומהירות גבוהה). הוא משלב עריכת PDF בסגנון **Adobe Acrobat** עם נוחות עבודה של **Microsoft Word**:
- פתיחת קבצי PDF בגרירה (`Drag & Drop`) ועריכת טקסט קיים ישירות בלחיצה אחת — תוך שמירה על הפונט, ההדגשה (Bold), הצבעים, כיוון כתיבה בעברית (**RTL**), נקודות (`•`) ורשימות ממוספרות (`1. 2. 3.`).
- שינוי חופשי של **רוחב ואורך כל עמוד** (בפיקסלים `px`, מילימטרים `mm`, אינצ'ים `in` או נקודות `pt`), גם בקבצי PDF קיימים וגם במסמכים חדשים — כולל כפתור **החזרה לגודל המקורי**.
- תפריט **אפשרויות תצוגה ונגישות (`Options`)** שמתאים את גודל הממשק למסכים קטנים או גדולים, וכולל **מצב קריאה קלה למבוגרים (Senior Mode)** עם אותיות גדולות, ניגודיות גבוהה, טקסט מודגש ותוויות טקסט ברורות על כל הכפתורים.

---

### הפעלה ראשונית במחשב

```bash
npm install
npm run dev
```

פתחו בדפדפן את הכתובת שמופיעה בטרמינל (בדרך כלל `http://localhost:5173`).

---

### מדריך שימוש שלב-אחר-שלב

#### 1. פתיחת PDF, יצירת מסמך חדש או מיזוג קבצים
- **פתיחת PDF:** גררו כל קובץ `.pdf` לתוך חלון התוכנה, או לחצו על **Open PDF** בסרגל העליון.
- **מיזוג / הוספת PDF נוסף:** לחצו על **Merge PDF** בסרגל העליון, או החזיקו **`Shift`** בזמן גרירת קובץ PDF שני כדי לצרף את העמודים שלו למסמך הפתוח.
- **מסמך ריק חדש:** לחצו על **New** בסרגל העליון.
- **שינוי שם הקובץ:** לחצו על שם המסמך בצד שמאל למעלה והקלידו שם חדש לפני השמירה.

#### 2. עריכת טקסט קיים בתוך PDF
- **לחיצה אחת לעריכה:** לחצו ישירות על כל שורת טקסט ב-PDF והתחילו להקליד מיד, כמו ב-Word.
- **שמירה על העיצוב המקורי:** התוכנה שומרת אוטומטית על הפונט המקורי, משקל ההדגשה, הצבע, צבע הרקע וכיוון הכתיבה (עברית מימין לשמאל). הפונט המקורי לא משתנה אלא אם תבחרו במפורש פונט אחר בסרגל העליון.
- **שמירה על בולטים (`•`) ורשימות (`1. 2. 3.`):** אזור הכיסוי מדויק לשורת הטקסט בלבד, כך שנקודות ומספרי רשימה שליד הטקסט לא נמחקים.
- **ללא שינוי מיותר:** אם לחצתם על טקסט ולא שיניתם כלום, לחיצה בחוץ מחזירה את השורה למקור הווקטורי של ה-PDF בלי לגעת בו.
- **הצגת כל אזורי הטקסט הניתנים לעריכה:** עברו ללשונית **Edit PDF** ולחצו על **Edit Existing Text** כדי לראות מסגרת מקווקוות סביב כל שורת טקסט בעמוד.

#### 3. הוספת טקסט, תמונות, סימונים וחתימה
- **לשונית Home:** בחירה והזזה (**Select**), הוספת תיבת טקסט, **23 פונטים** (כולל פונטים בעברית כמו *Heebo*, *Assistant*, *Rubik*, *Alef*, *David*, *Frank Ruhl*, פונטי Sans/Serif/Mono וכתב יד), גודל, הדגשה (**B**), נטוי (**I**), קו תחתון (**U**), צבע, יישור, שכפול ומחיקה — עם עיצוב **רק על הטקסט המסומן**!
- **לשונית Insert:** תיבת טקסט, תמונה, **תמונות ← PDF** (הפיכת תמונות לעמודי PDF), **טבלה ניתנת לעריכה**, עמוד ריק, **חתימות שמורות** (ציור, הקלדה בכתב יד או העלאה + שמירה מקומית), **חותמות מהירות** (`✓`, `✗`, תאריך היום, `☐`), צורות וציור חופשי.
- **לשונית Edit PDF:** עריכת טקסט קיים, טיפקס (**Whiteout**), **השחרה (`Redact`)** להסתרת פרטים רגישים, מרקר, חתימה, **פיצול עמודים / סימן מים / מספרי עמודים / שמירת עמוד כתמונת PNG**, ותפריט **גודל ואורך עמוד**.
- **חיפוש והחלפה (`Ctrl+F`), הדפסה ישירה (`Ctrl+P`), שמירה אוטומטית (Auto-Save), ידית סיבוב וקווי יישור חכמים:** חיפוש והחלפה בכל עמודי ה-PDF, הדפסה מהירה בלחיצה, שמירה אוטומטית בדפדפן עם שחזור הפעלה קודמת, סיבוב אלמנטים, וקווי יישור מגנטיים (החזיקו `Alt` לביטול זמני).
- **הזזה והרחבה קלה של תיבת הטקסט:** ידיות ההזזה וההרחבה נשארות גלויות **גם תוך כדי הקלדה!** גררו את כפתור **Move** הכחול (או המסגרת העליונה) כדי להזיז, גררו את **הדופן השמאלית או הימנית** (או לחצו על כפתור **Wider** ליד `Move`) כדי להרחיב את הקובייה במהירות, או הזיזו בדיוק עם **מקשי החצים** (`Shift + חצים` לצעדים גדולים).

#### 4. שינוי אורך ורוחב עמוד והחזרה לגודל המקורי
אפשר לשנות אורך ורוחב עמוד ב-3 דרכים נוחות:
1. **גרירה ישירה על העמוד:** גררו את הידית **מתחת לעמוד** כדי להאריך/לקצר אותו, או את הידית **מימין לעמוד** כדי להרחיב/להצר אותו.
2. **תפריט Page Size & Length** (בלשוניות **Page Layout** ו-**Edit PDF**):
   - בחרו ב-**Target Page** איזה עמוד לשנות: העמוד הנוכחי, עמוד ספציפי (`Page 1`, `Page 2`...) או כל העמודים (**All Pages**).
   - בחרו יחידת מידה: **`px`** (פיקסלים), **`mm`**, **`in`** או **`pt`**.
   - הקלידו רוחב (**Width**) ואורך (**Height / Length**) מדויקים או השתמשו בכפתורי `+` / `−`, החליפו בין לאורך/לרוחב (**Swap**), בחרו גודל מוכן (**A4**, **Letter**, **Long Page** ועוד), התאימו אורך לתוכן (**Fit Length to Content**), או לחצו **Return to Original** להחזרת העמוד לגודלו המקורי.
3. **פאנל המאפיינים הימני (`Page Setup`):** לחצו על אזור ריק כדי לבחור עמוד, לשנות מידות, צבע רקע או שוליים, ולהחזיר לגודל המקורי.

#### 5. סידור וניהול עמודים (סרגל Pages משמאל)
- גררו תמונות ממוזערות של עמודים למעלה/למטה כדי לשנות את סדר העמודים.
- עברו עם העכבר על עמוד כדי **לסובב ב-90°**, **לשכפל** או **למחוק** אותו.
- לחצו **+ Add Page** להוספת עמוד ריק חדש.

#### 6. מצב כהה/בהיר, הגדלת אותיות ואיפוס הגדרות (`Options`)
לחצו על כפתור **Options** בסרגל העליון (או על **UI 100%** בסרגל התחתון):
- **שפת ממשק (`English` / `עברית`):** מעבר מהיר לממשק מלא בעברית או באנגלית מתוך חלון **Options**.
- **Light Mode / Dark Mode:** מעבר מהיר בין מצב בהיר למצב כהה נעים לעיניים (עמודי ה-PDF עצמם תמיד שומרים על צבע הדף והטקסט האמיתיים שלהם).
- **Easy Reading (Senior Mode):** לחיצה אחת מגדילה את כל הממשק ל-**135%**, מפעילה **ניגודיות גבוהה**, **אותיות מודגשות**, **שמות טקסט ברורים ליד כל האייקונים** (*Undo*, *Redo*, *Open PDF*, *Pages*, *Properties*, *Fit*) ומגדילה את ברירת המחדל של טקסט חדש ל-**16 pt**.
- **Compact (Small Screen):** לחיצה אחת מקטינה את הממשק ל-**85%** כדי להשאיר יותר מקום ל-PDF במסכי לפטופ קטנים.
- **סליידר גודל ממשק (`80%`–`160%`):** מגדיל או מקטין את הכפתורים והתפריטים בלי לעוות את גודל ה-PDF עצמו.
- **Reset All Settings:** ההגדרות נשמרות אוטומטית בדפדפן, וכפתור **Reset All Settings** מאפס בלחיצה אחת את כל ההגדרות (ערכת נושא, גודל ממשק, נגישות, יחידות מידה, פונט ברירת מחדל ופאנלים) לברירת המחדל.

#### 7. שמירת הקובץ כ-PDF
לחצו על **Save PDF** בצד ימין למעלה (או **`Ctrl+S`**) והקובץ הערוך יירד מיד למחשב עם כל השינויים, מידות העמודים המותאמות, הטקסט בעברית, הבולטים, התמונות והחתימות.

---

### קיצורי מקלדת (סגנון Word) ו-Cheat Sheet

לחצו על כפתור **Shortcuts** בסרגל העליון (או **`Ctrl + /`** / **`?`**) כדי לפתוח בכל רגע את חלון ה-**Cheat Sheet** המלא של כל הקיצורים:

| קיצור | פעולה |
| --- | --- |
| `Ctrl + B` / `Ctrl + I` / `Ctrl + U` | הדגשה (**Bold**), נטוי (*Italic*), קו תחתון (עובד גם תוך כדי הקלדה!) |
| `Ctrl + ]` / `Ctrl + [` | הגדלת / הקטנת גודל הפונט (`±2 pt`) |
| `Ctrl + Shift + L` / `E` / `R` | יישור טקסט לשמאל / מרכז / ימין |
| `V` / `T` / `H` / `W` / `D` | מעבר מהיר בין כלים: בחירה, טקסט, מרקר, טיפקס, ציור/חתימה |
| `Ctrl + Enter` | הוספת עמוד ריק חדש |
| `Ctrl + S` | שמירה והורדת ה-PDF |
| `Ctrl + Z` | ביטול פעולה (Undo — עד 60 צעדים) |
| `Ctrl + Y` / `Ctrl + Shift + Z` | ביצוע מחדש (Redo) |
| `Ctrl + D` | שכפול אלמנט נבחר |
| `Delete` / `Backspace` | מחיקת אלמנט נבחר |
| `חצים` (`Shift + חצים`) | הזזה מדויקת של אלמנט נבחר |
| `Esc` | יציאה מעריכת טקסט / סגירת חלון וחזרה לכלי הבחירה |
| `Ctrl + +` / `Ctrl + -` / `Ctrl + 0` | זום פנימה / החוצה / איפוס ל-100% |
| `Ctrl + גלגלת עכבר` | זום פנימה / החוצה |
| `Shift + גרירת PDF` | צירוף / מיזוג עמודי PDF למסמך הנוכחי |
| `Ctrl + /` או `?` | פתיחת חלון קיצורי המקלדת (Cheat Sheet) |

---

## Developer Scripts

```bash
npm run dev        # Start Vite development server
npm run typecheck  # Run TypeScript type checking
npm run test       # Run Vitest unit tests
npm run build      # Typecheck and build production bundle into dist/
npm run preview    # Preview production build locally
```

For full architecture notes, coordinate invariants, and the multi-stage development roadmap for AI agents, see [AI_README.md](./AI_README.md).
