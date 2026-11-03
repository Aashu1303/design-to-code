# DES-8 readability session kit

Linear: https://linear.app/design-to-code/issue/DES-8. Spec under test: v0.2 (`docs/spec.md`).

Goal: find out whether people can read a `.dac` file with no preview and no teaching. **Pass:** at least 3 of 5 describe the screen correctly (see scoring below).

People: 3 designers and 2 frontend devs. 20–30 minutes each. One at a time; they must not compare notes.

## Prepare

- Print or share **only** `fixtures/listing/screens/ListingDetail.dac` (Part A), then `fixtures/listing/ds/components/EmptyState.dac` and `Button.dac` (Part B). Plain text, monospace font, no syntax highlighting, no preview.
- Don't share the spec, the plan or this file.
- Paper and pen for sketching, or a whiteboard tool.
- Copy the notes template (bottom) once per person into `docs/research/des-8-notes.md`.

## Script

**Intro (2 min).** Say:
> "This is a file that describes one screen of a rental app. It's an early design language, and I'm testing the language, not you. Please think aloud. I won't explain anything until the end, because whatever confuses you is exactly what I need to find."

If they ask what something means, say "What do you think it means?" and note the question. Don't answer.

**Part A: the screen (10–12 min). Scored.** Show `ListingDetail.dac`.
1. "Describe or sketch what this screen looks like, top to bottom."
2. "What happens when you tap things on this screen?"
3. "Is anything here confusing or surprising?"

**Part B: components (5–7 min). Not scored.** Show `EmptyState.dac`, then `Button.dac`.
4. "What do you think `variant noListings` means?"
5. "`Button` has no layout inside it, just `native`. What do you think that means?"
6. "Back in the screen file, what would `EmptyState.noAttributes` show?"

**Wrap-up (5 min).**
7. "If you could change one thing about how this is written, what would it be?"
8. "Would you trust an AI to edit this file for you? Why or why not?"
9. *(Designers)* "Could you make a small edit yourself, like adding a fourth row?" *(Devs)* "How does this compare to reading JSX or SwiftUI?"

Then explain anything they got wrong, and thank them.

## Answer key (facilitator only)

What `ListingDetail.dac` actually shows, top to bottom:

1. **Top bar** titled "Listing". **Back** control on the left; **heart** (save) icon button on the right.
2. A medium gap.
3. **Image carousel**: 3 photos, 16:9, swipes sideways and snaps one photo at a time.
4. **Content section** with padding:
   - Price **"₹28,000 / month"** as a title.
   - **List with dividers**, 3 rows, each an icon and grey label on the left and a value on the right: Bedrooms · 2 (bed icon); Area · 950 sq ft (area icon); Available from · 1 Dec (calendar icon). If the list were empty it would show "No details yet".
   - **Host card**: "Meera Rao", "Host since 2021".
   - Full-width primary **"Contact owner"** button.

Interactions:
- Tapping the heart switches to the **saved** state (filled heart). Tapping again goes back to the normal state.
- Tapping "Contact owner" opens the **contact screen as a bottom sheet**.
- Back leaves the screen.

Known traps. Record what they say, but don't count these against them:
- **"New" badge:** row 2 sets `badge: "New"`, but `AttributeRow` never renders it, so **no badge appears**. Most people will expect one. This is a known spec issue (spec 13, still open item 4), and their reaction is evidence.
- `AttributeRow` and `HostCard` are defined in other files, so the person has to guess what they look like. Note how they guess.
- `state saved` at the bottom: note whether they link it to `on tap: state saved` on the heart.

## Scoring Part A

Count as **correct** if the person gets all of:
- the order: top bar, then images, then price, then rows, then host, then button
- the top bar has a title, back, and a save/heart action
- the images are a sideways carousel (not a grid or one photo)
- 3 attribute rows with label and value
- the button opens something (sheet, popup or new screen)

and at least one of: the heart toggles saved, or Contact opens as a *sheet*.

Count as **partial** if exactly one item is missing. Count as **wrong** otherwise. Only "correct" counts toward the 3 of 5.

## After all sessions

Hand the notes to the lead. The lead turns them into spec changes (DES-9) and records them in `docs/research/des-8-findings.md`.

## Notes template (one per person)

```
### P<n>: <designer|dev>, <date>, <minutes>

Score (Part A): correct | partial | wrong. Missed: ...

Part A description (their words, short):
Interactions they named:
Questions they asked (verbatim):
Misreadings:
"New" badge: expected it to show? yes/no
state saved: linked to the heart? yes/no

Part B:
- variant:
- native:
- EmptyState.noAttributes:

One change they'd make:
Trust AI to edit? yes/no/maybe. Why:
Could edit it themselves / vs JSX:
Quotes worth keeping:
```
