# QA Report — DES-48: Rasoi Example in Live Preview

- **Date:** 2026-11-09
- **Tester:** Antigravity (QA)
- **Target:** `examples/rasoi` on `http://localhost:5300` and hot-reload copy `./.qa-tmp/rasoi` on `http://localhost:5301`
- **Browser:** Google Chrome (`--headless=new`, `1440×960` @ 2x DPR)
- **Screenshots:** `.agents/qa/DES-48/` (`01-screen-Balances.png` through `19-untracked-copy-git-diff-bug.png`)

---

## Summary Verdict

**Changes required (3 blocking bugs in `apps/preview`, 6 non-blocking bugs/UX gaps).**

All 7 authored Rasoi screens (`Balances`, `BillDetail`, `Bills`, `DeleteBill`, `Pantry`, `Pantry.empty`, `PantryItem`) compile cleanly (`0` errors, `0` warnings), render at the `android/compact` (`360×800`) viewport with zero horizontal/vertical overflow (`overflows: []` across all screens), keep `AppTopBar` (`y: 67..95.3`, width `360px` below the `24px` status bar) and `AppBottomBar` (`y: 814.7..843`, width `360px` flush with the bottom edge) edge-to-edge while inner content uses `screenPadding` (`16px` → `x: 344..672`, width `328px`), and complete every authored prototype interaction (`Bills` → `BillDetail` → back arrow; `Approve split` → `approved` → `default`; `Delete bill` → `DeleteBill` modal → back; `Pantry` row → `PantryItem` bottom sheet → `Save` → back) with zero console errors or uncaught exceptions.

However, real-browser QA uncovered **3 blocking issues** in `apps/preview` that directly break designer workflows on `examples/rasoi` and `./.qa-tmp/rasoi`:
1. **[Blocking] Dark theme has zero visual effect on Rasoi (`apps/preview/src/Render.tsx`):** `Screen` and `DeviceFrame` read `var(--dac-color-background, #fff)` and `var(--dac-color-border, ...)`, whereas Rasoi's Material 3 token set defines `color.surface` (`#FFFBF6` light / `#17130F` dark), `color.onSurface`, and `color.outline`. `Placeholder` also hardcodes `color: #4a5568` and `border: 1px dashed #8a94a6`. Switching Theme between Light and Dark leaves the viewport background `#ffffff` (`rgb(255, 255, 255)`) and placeholder text `#4a5568` in both modes (`10-theme-dark-pantry.png`).
2. **[Blocking] Auto-entering `ComparisonView` on dirty/untracked working trees breaks preview of `./.qa-tmp/rasoi` and any new/edited screen (`apps/preview/src/App.tsx:104-124, 543-555`):** On load, `App` fetches `/__dac/diff?before=HEAD&after=WORKTREE` and sets `compareMode = true` whenever `comparison.changes.some(c => c.screen === screen?.name)` is true — even when `sel.before` and `sel.after` are `undefined`. When running `dac preview --port 5301 ./.qa-tmp/rasoi` inside the git repo, `HEAD:.qa-tmp/rasoi` has no screens (`before.screens = []`), so `ComparisonView` immediately replaces the entire preview with `"No comparable revision for this screen."` and renders **no `Close comparison` button** (`19-untracked-copy-git-diff-bug.png`).
3. **[Blocking] Clicking a screen-creation commit (`2f75e76`) in History traps the user on `"No comparable revision for this screen."` with no Close button (`apps/preview/src/App.tsx:227-234, 543-555`):** Selecting the initial commit (`2f75e76 Add examples/rasoi project...`, summary `screen added <Screen>`) sets `before=<parent>&after=2f75e76`. Because the screen did not exist in `<parent>`, `beforeScreen` is `undefined`, and `ComparisonView` returns `<p>No comparable revision for this screen.</p>` **before** rendering `<button onClick={onClose}>Close comparison</button>` (`13-history-oldest-commit.png`). Clicking other screens in the sidebar also fails to clear `before`/`after`.

---

## What Was Tested & Steps Executed

### 1. Screen Picker (All 7 Screens)
Opened `http://localhost:5300/` and clicked each screen in the left `Screens` navigation list:

| Screen | Screenshot | Presentation | Viewport (`px`) | `AppTopBar` Rect (`x, y, w×h`) | `AppBottomBar` Rect (`x, y, w×h`) | Content Width | Overflows | Expected vs. Actual |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `Balances` | `01-screen-Balances.png` | Full screen | `360×800` (`y: 43..843`) | `328, 67, 360×28.3` | `328, 814.7, 360×28.3` | `328px` (`x: 344..672`) | `0` | **Pass (with visual note):** Top/bottom bars flush at edges; 3 member rows separated by dividers (`role="separator"`). Long placeholder labels (`MemberAvatar "RS"`, `AmountText.owedToYou "₹642.00"`) wrap mid-word (`MemberAva` / `tar "RS"`) due to `overflowWrap: anywhere` in 3-column rows. |
| `BillDetail` | `01-screen-BillDetail.png` | Full screen | `360×800` (`y: 43..843`) | `328, 67, 360×28.3` | None (by design) | `328px` (`x: 344..672`) | `0` | **Pass:** `AppTopBar "Zepto · 28 Oct"` at top edge below `24px` status bar; `ApprovalBanner.pending`, 3 `BillLineRow`s in a `fill` scrolling `List` (`y: 155.6..649.8`), pushing `SplitSelector`, `FileRow`, `Approve split`, and `Delete bill` cleanly to the bottom (`y: 665.8..827`). |
| `Bills` | `01-screen-Bills.png` | Full screen | `360×800` (`y: 43..843`) | `328, 67, 360×28.3` | `328, 814.7, 360×28.3` | `328px` (`x: 344..672`) | `0` | **Pass:** Top/bottom bars flush at edges; 3 clickable `AppCard.clickable` cards with nested `AppText.title`, `AppText.body`, `AmountText.neutral` slots rendered cleanly. |
| `DeleteBill` | `01-screen-DeleteBill.png` | Standalone `modal` (`data-presented="modal"`) | `306×28.3` centered in `360×800` | None | None | `306px` (`85%` of `360px`) | `0` | **Pass:** `presentationOf` detects `modal`; renders `ConfirmDialog "Delete this bill?"` centered (`x: 355..661, y: 428.8..457.1`) over dimmed scrim (`rgba(0,0,0,0.42)`). |
| `Pantry` | `01-screen-Pantry.png` | Full screen | `360×800` (`y: 43..843`) | `328, 67, 360×28.3` | `328, 814.7, 360×28.3` | `328px` (`x: 344..672`) | `0` | **Pass:** Top/bottom bars flush at edges; `NoticeBanner.info` + 5 `PantryItemRow` items in bounded `fill` list. |
| `Pantry.empty` | `01-screen-Pantry-empty.png` | Full screen | `360×800` (`y: 43..843`) | `328, 67, 360×28.3` | `328, 814.7, 360×28.3` | `328px` (`x: 344..672`) | `0` | **Pass:** `StateViews.empty "Your pantry is empty"` has `height: fill` (`687.4px`), pushing `AppBottomBar` flush to the bottom edge (`y: 814.7..843`). |
| `PantryItem` | `01-screen-PantryItem.png` | Standalone `sheet` (`data-presented="sheet"`) | `360×143.1` anchored at bottom | None | None | `360px` (`x: 328..688`) | `0` | **Pass:** `presentationOf` detects `sheet`; renders `AppBottomSheet "Move to"` with 3 `ChoiceChip`s (`Fridge`, `Freezer`, `Shelf`), `QuantityStepper "1 L"`, and `AppButton.primary "Save"` anchored at bottom (`y: 699.9..843`) with `16px 16px 0 0` top border-radius over dimmed scrim. |

---

### 2. Prototype Mode Navigation
With `Prototype mode` checked (`default`):

| Flow Step | Action | Expected | Actual | Screenshot | Status |
| --- | --- | --- | --- | --- | --- |
| 1. `Bills` → `BillDetail` | Click first `AppCard.clickable` on `Bills` | Navigate to `BillDetail`; push `Bills` onto stack | Navigated to `BillDetail`; URL hash `#stack=Bills&screen=BillDetail&mode=light` | `02-nav-bills-to-billdetail.png` | **Pass** |
| 2. `Approve split` → `approved` | Click `AppButton.primary "Approve split"` (`BillDetail:approve`) | Switch `BillDetail` to `state approved` | `ApprovalBanner.pending` updated to `"3 of 3 approved"`; button updated to `"Split approved"`; State dropdown updated to `approved`; hash `#stack=Bills&screen=BillDetail&state=approved&mode=light` | `03-nav-billdetail-approved.png` | **Pass** |
| 3. `Split approved` → `default` | Click `AppButton.primary "Split approved"` again | Return `BillDetail` to `default` state | Banner restored to `"2 of 3 approved"`; button restored to `"Approve split"`; hash `#stack=Bills&screen=BillDetail&mode=light` | `04-nav-billdetail-unapproved.png` | **Pass** |
| 4. `Delete bill` → Modal | Click `AppButton.destructive "Delete bill"` | Open `DeleteBill` as centered modal overlay over `BillDetail` | Modal (`role="dialog" aria-modal="true"`) centered (`y: 428.8..457.1`) over dimmed scrim; underlying `BillDetail` marked `inert`; hash `#stack=Bills&screen=BillDetail&overlay=modal/DeleteBill&mode=light` | `05-nav-billdetail-delete-modal.png` | **Pass** |
| 5. Modal → Back | Click `ConfirmDialog "Delete this bill?"` | Dismiss modal overlay and return to `BillDetail` | Modal closed; returned to `BillDetail` with `stack=Bills` preserved | `06-nav-modal-back-to-billdetail.png` | **Pass** |
| 6. `BillDetail` → Back arrow | Click `AppTopBar "Zepto · 28 Oct"` (`back: true`, `on tap: back`) | Pop navigation stack and return to `Bills` | Returned to `Bills`; hash `#screen=Bills&mode=light` | `07-nav-back-to-bills.png` | **Pass** |
| 7. `Pantry` row → Sheet | Select `Pantry`, click first `PantryItemRow.useSoon "Amul Taaza milk"` | Open `PantryItem` as bottom-sheet overlay over `Pantry` | Sheet (`role="dialog" aria-modal="true"`) anchored at bottom (`y: 699.9..843`) over dimmed scrim; underlying `Pantry` marked `inert`; hash `#screen=Pantry&overlay=sheet/PantryItem&mode=light` | `08-nav-pantry-to-sheet.png` | **Pass** |
| 8. Sheet `Save` → Back | Click `AppButton.primary "Save"` inside sheet | Dismiss bottom sheet and return to `Pantry` | Sheet closed; returned to `Pantry`; hash `#screen=Pantry&mode=light` | `09-nav-sheet-save-back.png` | **Pass** |

---

### 3. State Picker
- **On `BillDetail`:** Selecting `approved` switches to the approved state (`#screen=BillDetail&state=approved&mode=light`); selecting `default` switches back (`#screen=BillDetail&mode=light`).
  - **Bug (Non-blocking):** The dropdown on `BillDetail` lists three options: `default`, `approved`, and a redundant `BillDetail` (`value="screen:BillDetail"`).
- **On `Pantry` / `Pantry.empty`:** Selecting `Pantry.empty` from `Pantry` switches to `Pantry.empty` (`#screen=Pantry.empty&mode=light`).
  - **Bug (Non-blocking):** On `Pantry` and `Pantry.empty`, the State dropdown lists `default`, `Pantry`, and `Pantry.empty`. When viewing `Pantry.empty`, selecting `default` does **nothing** (stays on `Pantry.empty` because `onChange` only changes `screen` when `value.startsWith('screen:')`); the user must select `Pantry` instead of `default` to return to the base screen.

---

### 4. Light / Dark Theme
- Switched Theme dropdown from `Light` to `Dark` on `Pantry` (`#screen=Pantry&mode=dark`, `10-theme-dark-pantry.png`).
- **Expected:** Viewport surface darkens to Rasoi's dark `surface` token (`#17130F`), text/borders adapt to dark `onSurface` (`#ECE1D6`) / `outline` (`#9C9080`).
- **Actual (Blocking Bug #1):** Zero visual change. The viewport stays pure white `rgb(255, 255, 255)` (`#fff`) and placeholders stay `rgb(74, 85, 104)` (`#4a5568`) in both Light and Dark mode.

---

### 5. Zoom Levels & Devices View
- **Zoom levels (`50%`, `75%`, `100%`, `125%`, `150%`):** Tested all 5 options (`11-zoom-0_5.png`, `11-zoom-1_5.png`). `[data-testid="screen-scale"]` scales cleanly via `transform: scale(zoom)` (`180×400` at `50%`, `540×1200` at `150%`) and persists `zoom=` in the URL hash.
- **Devices / Profile view:** All 7 Rasoi screens target `[android/compact]`, so the `Profile` dropdown displays `android/compact (360×800)` (no `All devices` option since `profiles.length === 1`).
  - **Bug (Non-blocking):** In `apps/preview/src/App.tsx:278`, the `Profile` `<label>` is mistakenly gated on `gitAvailable !== false`, while the `History` `<section>` (`line 295`) is not. Whenever `/__dac/history` returns `available: false` (e.g., outside a git repository or when `.git` is unreachable), the `Profile` selector disappears while `History` stays visible (`15-hotreload-initial.png`).

---

### 6. History Panel & Compare Working Tree
- **History list:** Displays commits that changed the active screen (`aff7585`, `b7e4ca4`, `2f75e76` on `Pantry`, plus `f90fb84` on `Balances` and `Pantry.empty`).
- **Clicking a modification commit (`aff7585`):** Renders before/after `DeviceFrame`s side by side with green (`added`) and blue (`moved`) diff outlines, `Legend`, and `Close comparison` button (`12-history-commit-0.png`).
  - **Bug (Non-blocking):** The clickable change list at the bottom of `ComparisonView` uses `JSON.stringify(change.before)` / `JSON.stringify(change.after)` (`App.tsx:597-598`), dumping the entire raw IR JSON tree (~2 KB on one line) when an element like `Stack` is added (`12-history-commit-0.png`).
- **Clicking a screen-creation commit (`2f75e76`):**
  - **Bug (Blocking Bug #3):** Displays `"No comparable revision for this screen."` and omits the `Close comparison` button (`13-history-oldest-commit.png`). Clicking other screens in the sidebar does not exit comparison mode.
- **Clicking `Compare working tree`:** Sets `#screen=Pantry&mode=light&before=HEAD&after=WORKTREE` and displays before/after frames side by side with `Close comparison` (`14-history-compare-working-tree.png`).
  - **Bug (Non-blocking):** When the working tree is clean (0 changes vs `HEAD`), two identical unlabeled frames are shown with no `"No changes"` message and no `"Before"` / `"After"` headers.

---

### 7. Hot Reload on Port 5301 (`./.qa-tmp/rasoi`)
Copied `examples/rasoi` to `./.qa-tmp/rasoi` and ran `pnpm exec dac preview --port 5301 ./.qa-tmp/rasoi`:

1. **With git access (`19-untracked-copy-git-diff-bug.png`):**
   - **Blocking Bug #2:** Because `./.qa-tmp/rasoi` is an untracked directory inside the git repo, `/__dac/diff?before=HEAD&after=WORKTREE` returns `screen-added` changes for every screen on initial load. `App.tsx` auto-enables `compareMode`, and because `before.screens` is empty in `HEAD`, every screen renders `"No comparable revision for this screen."` instead of the device preview, with no `Close comparison` button.
2. **HMR live updates (`15-hotreload-initial.png` → `18-hotreload-fixed.png`):**
   - Set `window.__qaReloadSentinel = 'no-reload'` to verify updates happen over WebSocket without a browser reload.
   - **Text edit:** Changed `title: "Zepto · 28 Oct"` → `title: "Zepto · 29 Oct (Live Edit)"` in `.qa-tmp/rasoi/screens/BillDetail.dac`. Browser updated in **309 ms** without reload (`window.__qaReloadSentinel === 'no-reload'`, `16-hotreload-text-updated.png`).
   - **Typo (`AppButon.primary`):** Replaced `AppButton.primary` with `AppButon.primary`. Error overlay (`role="alert" aria-label="Compile errors"`) appeared in **52 ms** without reload while keeping the last good render visible (`17-hotreload-typo-error.png`), showing:
     - `.qa-tmp/rasoi/screens/BillDetail.dac:52:7 DAC004 — AppButon is not a component in this design system or your files. Hint: Use a declared component or declare this component.`
     - `.qa-tmp/rasoi/screens/BillDetail.dac:54:9 DAC005 — AppButon has no property named label. Hint: Use a property declared for this element.`
   - **Fix typo:** Restored `AppButton.primary` and original title. Error overlay cleared and DOM updated in **102 ms** without reload (`18-hotreload-fixed.png`).

---

## Bugs Found

### Blocking

1. **Dark theme and surface/text tokens have no visual effect on Rasoi in preview**
   - **Where:** `apps/preview/src/Render.tsx:44, 172-176, 354, 465` and `examples/rasoi/ds/tokens/color.json` / `color.dark.json`
   - **Steps to reproduce:** Open `http://localhost:5300/#screen=Pantry`, switch `Theme` from `Light` to `Dark`.
   - **Expected:** Device viewport background switches from light surface (`#FFFBF6`) to dark surface (`#17130F`), and placeholder borders/text remain legible against the dark surface.
   - **Actual:** `Screen` and `DeviceFrame` use `var(--dac-color-background, #fff)` and `var(--dac-color-border, rgba(0,0,0,0.12))`, never falling back to `--dac-color-surface` / `--dac-color-outline`, and `Placeholder` hardcodes `color: '#4a5568'` and `border: '1px dashed #8a94a6'`. Furthermore, `DeviceFrame`'s scale wrapper (`Render.tsx:354`) references `var(--dac-color-background, #fff)` outside the element where `...theme` is spread (`Render.tsx:455`). Consequently, the viewport remains `#ffffff` in both Light and Dark themes (`10-theme-dark-pantry.png`).

2. **Preview auto-enters `ComparisonView` whenever `/__dac/diff` reports working-tree changes, breaking preview of untracked copies (`./.qa-tmp/rasoi`) and newly created screens**
   - **Where:** `apps/preview/src/App.tsx:104-124, 543-555`
   - **Steps to reproduce:** Copy `examples/rasoi` to `./.qa-tmp/rasoi` inside the git repo, run `pnpm exec dac preview --port 5301 ./.qa-tmp/rasoi`, and open `http://localhost:5301/`.
   - **Expected:** The normal interactive device preview renders for the selected screen unless the user explicitly clicks `Compare working tree` or a commit in `History`.
   - **Actual:** `App` fetches `/__dac/diff?before=HEAD&after=WORKTREE` on mount and sets `compareMode = !!(sel.before || sel.after) || comparison.changes.some(c => c.screen === screen?.name)`. Because `./.qa-tmp/rasoi` is not in `HEAD`, `before.screens` is `[]` and `comparison.changes` contains `screen-added` for every screen. `App` immediately enters `ComparisonView`, which sees `beforeScreen === undefined` and renders only `<p>No comparable revision for this screen.</p>` with no `Close comparison` button (`19-untracked-copy-git-diff-bug.png`). Even on tracked projects, any uncommitted edit to a screen forces `compareMode = true` on load and makes `Close comparison` a no-op because `sel.before` and `sel.after` are already `undefined`.

3. **Clicking a screen-creation commit in `History` shows `"No comparable revision for this screen."` with no `Close comparison` button and no way out via the screen picker**
   - **Where:** `apps/preview/src/App.tsx:227-234, 543-555`
   - **Steps to reproduce:** Open `http://localhost:5300/#screen=Pantry`, and in the `History` panel click the initial commit `2f75e76 Add examples/rasoi project from the published Figma library (DES-48)` (`screen added Pantry`).
   - **Expected:** Either render the added `afterScreen` alongside an empty/placeholder "Before (screen did not exist)" frame with a working `Close comparison` button, or always render the `Close comparison` button above the message; clicking a screen in the sidebar should also exit comparison mode.
   - **Actual:** `ComparisonView` returns `<p>No comparable revision for this screen.</p>` before rendering `<button onClick={onClose}>Close comparison</button>` (`13-history-oldest-commit.png`), and clicking screens in the sidebar (`App.tsx:228`) does not clear `before`/`after`.

---

### Non-blocking

4. **`Profile` dropdown is gated on `gitAvailable !== false`, while `History` section is not**
   - **Where:** `apps/preview/src/App.tsx:278, 295`
   - **Details:** Line 278 checks `{screen && gitAvailable !== false && (<label>Profile...`, whereas line 295 checks `{screen && (<section aria-label="History">...`. When `/__dac/history` returns `available: false` (non-git folder), the `Profile` dropdown is hidden and the `History` section remains visible (`15-hotreload-initial.png`).

5. **State picker includes redundant base screen option and `default` is a no-op when viewing a screen variant (`Pantry.empty`)**
   - **Where:** `apps/preview/src/App.tsx:244-276`
   - **Details:**
     - On `BillDetail` (which has `state approved` and no screen variants), `screenChoices` has 1 item (`BillDetail`), so the State dropdown lists `default`, `approved`, and a redundant `BillDetail` (`screen:BillDetail`).
     - On `Pantry` / `Pantry.empty`, the State dropdown lists `default`, `Pantry`, and `Pantry.empty`. When on `Pantry.empty`, selecting `default` calls `update({ state: undefined })` without resetting `screen` to `baseScreenName` (`Pantry`), so selecting `default` does nothing.

6. **Comparison change list dumps raw IR JSON objects for added/removed containers**
   - **Where:** `apps/preview/src/App.tsx:597-598`
   - **Details:** Rendering `{change.path}: {JSON.stringify(change.before)} → {JSON.stringify(change.after)}` prints a ~2 KB raw JSON string when a container (`Stack`) is added (`12-history-commit-0.png`). It should display human-readable diff text (like `formatDiffText`).

7. **`Compare working tree` on a clean working tree shows two identical unlabeled frames with no status message**
   - **Where:** `apps/preview/src/App.tsx:520-603`
   - **Details:** When `changes.length === 0`, `ComparisonView` shows two identical frames without `"Before"` / `"After"` labels or a `"No changes in this screen"` notice (`14-history-compare-working-tree.png`).

8. **Placeholder labels in multi-column rows (`Balances`) wrap mid-word (`MemberAva` / `tar "RS"`)**
   - **Where:** `apps/preview/src/Render.tsx:187`
   - **Details:** `overflowWrap: 'anywhere'` prevents horizontal overflow in `Balances` (`01-screen-Balances.png`), but breaks component names mid-word (`MemberAva` / `tar "RS"`, `AmountText.owed` / `ToYou "₹642.00"`). Breaking at spaces/dots first (`overflowWrap: 'break-word'` or styling the component type badge separately from the text hint) would make rows much easier for a designer to scan.

9. **Unknown component error (`DAC004` on `AppButon`) does not suggest close component names and cascades `DAC005`**
   - **Where:** `packages/compiler/src/lower/` (`17-hotreload-typo-error.png`)
   - **Details:** Introducing `AppButon.primary` in `BillDetail.dac` shows `DAC004` with generic hint `"Use a declared component or declare this component."` (rather than `"Did you mean 'AppButton'?"`) plus a secondary `DAC005` (`AppButon has no property named label`).
