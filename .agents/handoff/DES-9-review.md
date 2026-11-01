# DES-9 review — spec v0.2 and listing fixtures

Reviewed commit `285bb30` on `codex/DES-9-review`. Scope: `docs/spec.md`, all of `fixtures/listing/`, decisions 0002/0003/0005-component-model (also read 0005-multi-agent-workflow), RFCs 0001/0002, and listing NOTES. No source changes made.

## Findings

1. **Blocking — the new prop/token collision rule rejects the sample DS.** `docs/spec.md:101` and section 13 item 4 prohibit a prop name equal to any DS token name. `fixtures/listing/ds/tokens/type.json` contains `title` and `body`, but `EmptyState.dac:5-6` declares both names; `NavBar.dac:5` and `Sheet.dac:5` also declare `title`. This is a known semantic failure independent of the deferred package/asset registry format. If token names mean full paths instead, the spec must define that and explain how it removes ambiguity for bare values. Resolve the rule and fixture names together before freezing; NOTES currently attributes semantic incompleteness only to the deferred DS format.

2. **Blocking — screen-authored slot children have contradictory state-target rules.** `docs/spec.md:355` excludes elements inside component instances from overrides, while section 3.3 permits explicit screen ids and section 8 distinguishes screen-written pins from body-local pins. `ListingDetail.dac:9-12,54-57` explicitly targets `save` inside a `NavBar` instance; the replacement tree preserves that child at `ListingDetail.empty.dac:7-10`. Literal application of the blanket ban rejects the central saved-state fixture and its inherited state. Specify that screen-authored slot children with explicit screen pins remain targetable, while elements authored in the component definition are excluded, or choose another consistent rule and revise the example.

3. **Non-blocking — NUMBER acceptance for Ratio disagrees between normative sections.** Section 3.2.1 (`docs/spec.md:109`) defines `Ratio` as `RATIO`, but section 13 item 3 explicitly permits raw `NUMBER` for `Ratio`. Thus `ratio: 2` on the fixture's `ImagePager` has two validation answers. Make the type table and item 3 agree, including whether NUMBER ratios are supported and their domain. Existing `16:9` fixture values are unaffected.

4. **Non-blocking — universal sizing properties conflict with the Space table and leave prop redeclaration precedence unspecified.** Section 4 (`docs/spec.md:225`) grants every element `width`/`height`, excluding only actions on `List`/`Space`; section 5 lists only `size` and `id` for `Space`. `Button.dac:6` also declares a DS `width: Size = hug` despite the universal width rule. Clarify whether `Space` accepts width/height and whether a DS can redeclare universal properties, change their type/default, or narrow their accepted values. The current fixture's `width: fill` agrees with both descriptions, so this does not invalidate its parse.

5. **Non-blocking — stale version qualifiers make current restrictions appear historical.** Active rules still say “in v0.1” at `docs/spec.md:71` (multiline lists), `:83` (one DS), `:179` (screen properties), `:355` (override targeting), and section 13 item 12 (`:475`, Space sizing). State these as v0.2 rules or remove the version qualifier. References to v0.1 in the change log and section 13's account of previous questions/shadowing are legitimate history. Q1–Q19 in the change log map to the numbered section 13 outcomes; Q-number references below the explicit historical divider in NOTES are historical, not unresolved current requirements.

6. **Non-blocking — composed slot projection is not exercised by any listing fixture.** Section 12 (`docs/spec.md:454`) says the added forms, including `children`, are exercised by the fixtures. The fixtures declare `children: Slot` and `children: Slot<IconButton>` only on native components; none contains the standalone `children` projection marker or a composed component with a slot. The marker's `slotMark` production hand-parses in section 3.2.4's Card example, but the fixture claim overstates coverage. Add a small composed-slot fixture in follow-up or narrow the claim. No fixture currently tests component `extends` either.

## Hand-parse record

All 17 `.dac` files were read line by line against section 10, including lexical categories, indentation, required newlines, property-before-child ordering, and block closure. All parse successfully; this is a manual syntax review, not a claim of validator success.

Paths below are relative to `fixtures/listing/`. Each component/screen file begins with `use LOWER @ VERSION NEWLINE`; profile files correctly omit `use`.

| File | Derivation checked |
| --- | --- |
| `ds/components/AttributeRow.dac` | `component` → `props` (four propDecls, including `= none`) → one Row root; properties precede Label and Text.body children. |
| `ds/components/Button.dac` | Native component; props then three variant blocks, each one property; no root. |
| `ds/components/Text.dac` | Native component; two propDecls then title/body/caption variants; Text in type position is UPPER, dotted Text instances use element syntax elsewhere. |
| `ds/components/IconButton.dac` | Native component with one required propDecl; no root. |
| `ds/components/HostCard.dac` | Props then Row root, nested Stack and dotted Text elements; body prop references are LOWER values. |
| `ds/components/EmptyState.dac` | Props, two variant blocks with STRING values, then Stack root and dotted Text children. Syntax succeeds despite finding 1. |
| `ds/components/NavBar.dac` | Native props; reserved `children` is explicitly accepted by propDecl; Slot `<` IconButton `>` matches type's parameter alternative. |
| `ds/components/ImagePager.dac` | Native props; Image `[` `]` matches list type; `16:9` is one RATIO, true is a literal, horizontal is LOWER. |
| `ds/components/Sheet.dac` | Native props; optional title default and reserved children prop with unparameterized Slot type. |
| `ds/components/Label.dac` | Native props; none and primary defaults match value; no root. |
| `ds/profiles/web-desktop.dac` | Profile PROFILE_NAME with three property lines; 1440x900 is SIZE. |
| `ds/profiles/android-compact.dac` | Profile properties then safeArea group; 2.75 and 0 are NUMBER values. |
| `ds/profiles/ios-iphone-15.dac` | Profile properties then safeArea group; viewport SIZE and numeric density/insets. |
| `screens/ListingDetail.dac` | Base screen: targets property (comma-separated PROFILE_NAME list), four roots, then stateBlock → save group → icon property and on tap action `state default`. Nested List fallback is elementRef; image list and RATIO parse. |
| `screens/ListingDetail.empty.dac` | Dotted screen alternative with matching extends UPPER; first body token NavBar is UPPER, selecting replacement-tree branch; four element roots, no groups or state blocks mixed in. Empty List still has a property body. |
| `screens/ContactSheet.dac` | Base screen targets then Sheet root; Stack is its supplied slot child; button actions use contextual back alternative. |
| `screens/ListingList.dac` | Base screen targets then NavBar and List roots; three explicit Stack children; go actions include dotted ListingDetail.empty; fallback is EmptyState.noListings elementRef. |

The section 3.2.4 standalone projection example also parses: Card props declare children, Stack's padding property is followed by `slotMark = "children" NEWLINE`. In section 10, variant/native/Slot/slotMark and the replacement-tree alternatives have distinguishable starts; property versus group requires looking for the colon after LOWER. I found no ambiguous derivation in the fixture token streams. Syntax that the grammar deliberately leaves broad still requires the stated validators (native roots, legal type parameters, valid projection placement, inherited states, etc.).

## Decision and section 13 audit

No additional silent change to accepted decisions found. RFC 0001's comma exception is represented by the list production. Decision 0005's variant defaults/precedence, native components, one ordered slot, replacement-tree versus override-group screen variants, and rejection of hidden/implicit omission are retained. The replacement tree preserves `save`, so the inherited saved state has a concrete target subject to finding 2. EmptyState's two variants supply both required text props for bare fallback references. The dead badge prop remains explicitly acknowledged; no conditional rendering was introduced.

Section 13 defaults do not independently authorize logic or deeper inheritance: section 3.2 retains the one-level limit and native identity restrictions. `state default` uses the already accepted state action; `go Screen.variant` navigates to a concrete named screen. Slot subtype acceptance is explicitly exact-component-plus-variants, despite appearing under “Still open.” DS loading, enum/asset registration, and unsupported-native handling remain documented future integration requirements rather than evidence that the fixtures compile today.

Verification: manual review and repository text searches only; no compiler implementation is involved and no tests were run. Only this review file was changed.

## Resolution (lead)

1. Fixed: prop name wins over a same-named token (v0.1 shadowing kept), validator warns; collision error dropped (spec 3.2, section 13 item 4).
2. Fixed: screen-written slot children with explicit ids are targetable; elements inside component definitions are not (spec 8).
3. Fixed: `Ratio` takes only `RATIO` literals.
4. Fixed: `Space` takes only `size` and `id`; universal `width`/`height`/actions listed per element; components cannot redeclare them; `Button.width` prop removed from the fixture.
5. Fixed: stale "v0.1" qualifiers removed from active rules (history mentions kept).
6. Narrowed the section 12 claim; composed slot projection and component `extends` still have no fixture (follow-up).
