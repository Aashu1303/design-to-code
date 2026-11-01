# Fixture notes: spec problems found (DES-7)

Proposed changes to `docs/spec.md` v0.1. Nothing here edits the spec. Layout: `ds/tokens/*.json` (W3C Design Tokens, 2021 draft string dimensions), `ds/components/*.dac`, `ds/profiles/*.dac`, `screens/*.dac`. Nav: ListingList → ListingDetail → ContactSheet (sheet) → back; row 3 of the list goes to `ListingDetail.empty`.

Files are **parse-valid** against section 10 but several are not **validator-valid** because of gaps 1-3.

## Blocking gaps (the DS cannot be expressed)

1. **No syntax to declare variants.** `Button.primary`, `Text.title`, `EmptyState.noAttributes` are used in screens, but `component` takes `UPPER` only. Fixtures carry a `# variants:` comment as a stand-in. Propose: `variant name` blocks inside `component`, each with prop-default overrides and an optional root replacement. (Relates Q6, Q7.)
2. **No leaf/native components.** `Text`, `Label`, `Button`, `IconButton`, `NavBar`, `ImagePager`, `Sheet` cannot be built from `Stack/Row/List/Space`, yet 3.2 requires a root element. Fixtures declare them with `props` only. Propose: `component Name native` (or DS-level `native` flag) meaning rendered by the platform, props only.
3. **No child slots (Q6 confirmed).** `NavBar` takes an `IconButton` child, `Sheet` takes a `Stack`. Propose `slot` declaration in `props` (`children: Slot`), optionally typed (`Slot<IconButton>`).

## Spec gaps hit while writing

4. **Actions and layout props are not declarable.** `width: fill` and `on tap` on `Button`: spec says "defined by the component" but gives no way. `Button` declares `width` as a prop; `on tap` has no home. Propose: components list accepted triggers (`on: [tap]`) and standard layout props (`width`, `height`) are accepted by every component by default.
5. **Prop type vocabulary (Q7).** Used `Text`, `Icon`, `Tone`, `Size`, `Images`, `Ratio`, `Scroll`, `Bool`, `Leading`; all invented. Propose a closed built-in list in the spec plus DS-defined enums (`Tone = primary | secondary | danger`).
6. **`ImagePager.images` list type.** `[photo-1, photo-2]` needs a list type; used `Images`. Propose `List<Image>` generics or `Image[]`. Image and icon names (`photo-1`, `heart`, `bed`) have no registry; propose `ds/assets` manifest the validator checks.
7. **Optional element rendering.** `AttributeRow.badge` defaults to `none` but the plan's body never renders it, and rendering `Text.caption text: badge` would need "omit if none". Fixture follows the plan body, so `badge` is a dead prop. Propose: an element whose referenced prop is `none` is not rendered (not logic, pure absence).
8. **Empty state variant is inexpressible (Q11 confirmed).** The ticket wants a detail screen with empty attributes. Variants can only set properties, not remove the three `AttributeRow` children. `ListingDetail.empty` therefore overrides `attributes.divider: false`, which does nothing meaningful. Propose: variants/states may `remove <id>` and `replace <id>` (still no logic), or a `children: none` override on a `List`.
9. **No way back from `saved` (Q8 confirmed).** `on tap: state saved` on the heart; no unsave. Propose letting a state group override `on tap` with `state default`, and allow `state default` as an action target (not as a declared block).
10. **`on tap` on rows.** `List` and `Space` cannot have actions, so row taps wrap each item in a `Stack`. Fine, but there is no list-row component; propose a DS-level `ListItem` pattern or allowing `on tap` on `List` children only.
11. **Profile files.** Spec 3.4 shows `profile ios/iphone-15`; filenames cannot contain `/`, so files are `ios-iphone-15.dac`. Propose: file name is irrelevant, say so (Q15).
12. **`use` on every file.** Each screen/component file repeats `use acme-ds@3.2` (3.1). Fine but noisy; confirm no project-level DS pin is wanted.
13. **Duplicated host data.** `HostCard` content is repeated in two screens; unavoidable without data binding, which is the point of the language. No change proposed.
14. **Screen variant filename.** `ListingDetail.empty.dac` mirrors the declaration; not specified.
15. **`go ListingDetail.empty` from a list row** (Q16) parses and reads fine; keep.
16. **Android safe area.** `bottom: 0` is allowed but pointless since default is 0; omit-vs-explicit is an arbitrary formatter choice. Propose formatter drops zeros.
17. **Number fields in profiles.** `density: 2.75` is `NUMBER`; fine.
