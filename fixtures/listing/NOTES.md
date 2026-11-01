# Fixture notes: spec problems found (DES-7), status after DES-9

**Status (DES-9, spec v0.2):** the files in this directory now use the v0.2 syntax (`variant`, `native`, `Slot`, replacement-tree screen variants, `state default`). Outcome per item below; the original findings follow unchanged as history.

| Items | Outcome |
| --- | --- |
| 1 variants, 2 native, 3 slots | Resolved by decision 0005; spec 3.2.2-3.2.4; fixtures updated |
| 4 actions and layout props | Resolved: every element accepts `id`, `width`, `height`, `on tap`/`on longpress` except `List`/`Space` (spec 4) |
| 5 prop types, 6 list type | Resolved: built-ins + DS types, `Image[]` (spec 3.2.1). Asset registry deferred to DS format (phase 2) |
| 7 omit when `none` | Rejected (decision 0005). `badge` stays a dead prop in `AttributeRow` |
| 8 empty variant | Resolved: replacement tree (0005); `ListingDetail.empty` rewritten |
| 9 return from state | Resolved: `state default` action; used in `ListingDetail` |
| 10-17 | Observations; 11 and 14 answered by spec 13 item 15 (file names irrelevant) |
| 18 required props on component refs | Resolved: variant defaults satisfy them; `EmptyState` variants carry copy |
| 19 DS/token loading | Deferred to DS format (phase 2) |

Still true after DES-9: files are parse-valid against the v0.2 grammar; semantic validation needs the DS format (tokens, enums, assets), which is phase 2.

---

# Fixture notes: spec problems found (DES-7)

Findings against `docs/spec.md` v0.1, each labelled **gap** (spec cannot express it or is ambiguous), **observation** (spec already allows it; recorded for DES-9) or **proposal** (a possible change needing review). Nothing here edits the spec. Layout: `ds/tokens/*.json` (DTCG 2025.10 stable: object dimensions, object colors, complete typography), `ds/components/*.dac`, `ds/profiles/*.dac`, `screens/*.dac`. Nav: ListingList → ListingDetail → ContactSheet (sheet) → back; row 3 of the list goes to `ListingDetail.empty`.

Files are **parse-valid** against section 10 but not **validator-valid** because of gaps 1-6 and 18-19. Spec-level blockers (1, 2, 3, 8) are accepted as pending fixtures, resolved in DES-9; no fixture syntax was invented for them.

## Blocking gaps (the DS cannot be expressed)

1. [gap] **No syntax to declare variants.** `Button.primary`, `Text.title`, `EmptyState.noAttributes` are used in screens, but `component` takes `UPPER` only. Fixtures carry a `# variants:` comment as a stand-in. Propose: `variant name` blocks inside `component`, each with prop-default overrides and an optional root replacement. (Relates Q6, Q7.)
2. [gap] **No leaf/native components.** `Text`, `Label`, `Button`, `IconButton`, `NavBar`, `ImagePager`, `Sheet` cannot be built from `Stack/Row/List/Space`, yet 3.2 requires a root element. Fixtures declare them with `props` only. Propose: `component Name native` (or DS-level `native` flag) meaning rendered by the platform, props only.
3. [gap] **No child slots (Q6 confirmed).** `NavBar` takes an `IconButton` child, `Sheet` takes a `Stack`. Propose `slot` declaration in `props` (`children: Slot`), optionally typed (`Slot<IconButton>`).

## Spec gaps hit while writing

4. [gap] **Actions and layout props are not declarable.** `width: fill` and `on tap` on `Button`: spec says "defined by the component" but gives no way. `Button` declares `width` as a prop; `on tap` has no home. Propose: components list accepted triggers (`on: [tap]`) and standard layout props (`width`, `height`) are accepted by every component by default.
5. [gap] **Prop type vocabulary (Q7).** Used `Text`, `Icon`, `Tone`, `Size`, `Images`, `Ratio`, `Scroll`, `Bool`, `Leading`; all invented. Propose a closed built-in list in the spec plus DS-defined enums (`Tone = primary | secondary | danger`).
6. [gap] **`ImagePager.images` list type.** `[photo-1, photo-2]` needs a list type; used `Images`. Propose `List<Image>` generics or `Image[]`. Image and icon names (`photo-1`, `heart`, `bed`) have no registry; propose `ds/assets` manifest the validator checks.
7. [gap (remedy is a proposal; implicit omission may conflict with decision 0002, needs RFC/human review)] **Optional element rendering.** `AttributeRow.badge` defaults to `none` but the plan's body never renders it, and rendering `Text.caption text: badge` would need "omit if none". Fixture follows the plan body, so `badge` is a dead prop. Propose: an element whose referenced prop is `none` is not rendered (not logic, pure absence).
8. [gap] **Empty state variant is inexpressible (Q11 confirmed).** The ticket wants a detail screen with empty attributes. Variants can only set properties, not remove the three `AttributeRow` children. `ListingDetail.empty` therefore overrides `attributes.divider: false`, which does nothing meaningful. Propose: variants/states may `remove <id>` and `replace <id>` (still no logic), or a `children: none` override on a `List`.
9. [gap] **No way back from `saved` (Q8 confirmed).** `on tap: state saved` on the heart; no unsave. Propose letting a state group override `on tap` with `state default`, and allow `state default` as an action target (not as a declared block).
10. [observation (section 5 already allows actions on Stack/Row children of a List; no new permission needed)] **`on tap` on rows.** `List` and `Space` cannot have actions, so row taps wrap each item in a `Stack`. Fine, but there is no list-row component; propose a DS-level `ListItem` pattern or allowing `on tap` on `List` children only.
11. [gap (file discovery, Q15)] **Profile files.** Spec 3.4 shows `profile ios/iphone-15`; filenames cannot contain `/`, so files are `ios-iphone-15.dac`. Propose: file name is irrelevant, say so (Q15).
12. [observation (explicitly supported; one `use` per file)] **`use` on every file.** Each screen/component file repeats `use acme-ds@3.2` (3.1). Fine but noisy; confirm no project-level DS pin is wanted.
13. [observation (deliberate no-binding constraint)] **Duplicated host data.** `HostCard` content is repeated in two screens; unavoidable without data binding, which is the point of the language. No change proposed.
14. [gap (file discovery, Q15)] **Screen variant filename.** `ListingDetail.empty.dac` mirrors the declaration; not specified.
15. [observation (supported syntax, Q16)] **`go ListingDetail.empty` from a list row** (Q16) parses and reads fine; keep.
16. [proposal (formatter canonicalization, not an ambiguity)] **Android safe area.** `bottom: 0` is allowed but pointless since default is 0; omit-vs-explicit is an arbitrary formatter choice. Propose formatter drops zeros.
17. [observation (valid NUMBER)] **Number fields in profiles.** `density: 2.75` is `NUMBER`; fine.
18. [gap] **Component references cannot supply required props.** `EmptyState.noAttributes` and `.noListings` (used as `empty:` values) carry no props (4.1), but `EmptyState` requires `title` and `body`. Even once variants are declarable, they need per-variant default copy, or the spec must define how fallback props are supplied. Separate from item 1.
19. [gap] **DS and token loading/resolution.** Nothing says how `use acme-ds@3.2` maps to `fixtures/listing/ds/`, which manifest registers name and version, or how a bare value (`md`, `secondary`, `body`) selects a token group (`spacing.md`, `color.secondary`, `type.body`) from the property's declared type. Q15 covers file discovery only.
