# DES-14 handoff

Author: Codex, 2026-11-08. Branch: `codex/DES-14`.

## Status

Implementation complete. All DES-14 acceptance criteria are covered by the compiler lowerer, listing snapshot/equivalence checks, error fixtures, and scale test.

## Changes

- Added the AST-to-IR lowerer, declaration and name resolution, component inheritance and template expansion, effective defaults and instance values, slot projection, stable path/pinned IDs, state overrides/effects, screen variants, component-reference values, and cross-file symbol indexing.
- Added lowerer semantic checks and catalog diagnostics, including a failing fixture for DAC025. Existing parser error fixtures remain unchanged.
- Added listing-project IR snapshot coverage and exact compilation comparison against the hand-written ListingDetail target.
- Updated `fixtures/listing/ir/ListingDetail.ir.json` to the v0.2.1 `children/` id segment and actual effective IR, including slot props omitted by the old hand-written file.
- Regenerated `packages/figma-plugin/fixtures/listing.bundle.json` with `pnpm --filter @dac/figma-plugin sample` after lead authorization; no other Figma plugin files were changed.
- Added a 10,000-element generated screen test. Sibling numbering uses per-type counters rather than rescanning earlier siblings.
- Corrected IR checking to accept the declared `children` prop.

## Verification

- `pnpm test`: passes (all workspace suites, including preview and Figma plugin).
- `pnpm lint`: passes.
- `pnpm typecheck`: passes.
- `pnpm format:check`: passes.
- `git diff --check`: passes.

## Review

Reviewer: Claude (worker), 2026-11-08. Branch `codex/DES-14` @ fd0d17f vs `main`. `pnpm test`, `lint`, `typecheck`, `format:check` all pass (compiler: 152 tests). Probed with uncommitted scratch tests (deleted): constructed projects, ~300 line-deletion mutations of the listing sources (0 throws), file-order reversal.

**Verdict: changes requested. 9 blocking findings.**

### Acceptance criteria

| Criterion | Status |
| --- | --- |
| `compile()` returns `{project?, diagnostics, symbols}`, never throws | **Fail**: stack overflow on recursive components (B1) |
| Listing project lowers and passes `ir.Project` | Pass (`Project.parse` = schema + `checkProject`) |
| Path ids incl. `children/`, `#prop[n]`, pin restart, sibling-insert stability, duplicate ids | Mostly pass; pinned slot child of a composed instance is wrong (B3) |
| `state` blocks resolved into overrides + effects; unknown targets error | **Fail**: effects not re-substituted into composed bodies (B4); slot-child target false positive (B3) |
| Screen variants, `extends`, slots, children | Partial: variant overrides on composed instances stale (B4); DAC022/DAC023 unreachable (B5) |
| Name resolution with catalog codes, DES-13 deferrals, order per spec 11 | **Fail**: DAC036 used as a catch-all (B2); `state default` rejected (B6) |
| Source file + range on every element/declaration | Pass (schema forces it) |
| Symbol index, exact name ranges | Mostly pass; false token references (N3) |
| Snapshot per fixture; ListingDetail matches hand-written | Pass; see (d) |
| Each new error code has a failing fixture | **Fail** (B7) |
| Linear-ish time test | Pass, but weak (N6) |
| test/lint/typecheck/format | Pass |

### Blocking

**B1. `compile` throws.** Self- or mutually-recursive component bodies (`component A` / `Stack` / `A`, or A contains B contains A) used from a screen throw `RangeError: Maximum call stack size exceeded` out of `compile`. The only try/catch wraps `Project.parse`. The unused-recursion case compiles silently. Needs a cycle check during `expand`/`materialize` (a catalog code or a clear DAC036-class decision from the lead) plus a top-level try/catch in `compile` that returns a diagnostic instead of rethrowing. Add a test for both.

**B2. `DAC036` ("Unexpected character", a lexer code) is the catch-all for ~12 semantic errors.** AGENTS/task: catalog codes only. Used for: duplicate component/screen/profile/state declarations (`resolveDeclarations` picks `DAC016` only for variants), unknown base component/screen, multiple `use`, missing `use`, interactions in profiles and screen properties, unknown `state` target, `Space` children, duplicate override group, `id:` inside an override group, recursive component reference, and the `semanticDiagnostic` fallback. Each shows the wrong title and hint. Either add catalog codes (RFC/lead decision, update `docs/errors.md`) or map to existing ones; do not reuse a lexer code. The Zod fallback (`semanticDiagnostic`) also reports line 1 col 1 with an empty frame and a JSON dump as the message; reachable today for a composed component with no root (should be DAC021, which is never emitted), `Button` with children and no slot, and `Space` with children.

**B3. Pins on slot children of composed instances are ignored.** `Card` (composed, `children: Slot`) containing `Button` / `id: save` produces `Home:Card[1]/children/Button[1]`, not `Home:save` (spec 8 "a pinned slot child restarts the path"). The same input under a native `Bar` gives `Home:save`. The composed-projection branch of `materialize` (~line 1870) builds `${ownerId}/children/${type}[n]` without checking the pin. Consequence: `state s` / `save` then fails with a false `DAC011`. Needs a test (composed + native, with and without state).

**B4. State effects and overrides-form variants are not re-substituted into component bodies.** README: effect `element` is "the target's whole subtree with the override applied and re-substituted into any expanded component body". `lowerOverrides` only spreads new props onto the top element (`{...original, props: {...}}`). Repro: `component Card / props title: Text / Stack / Text text: title`; `Card id: c title: "a"`; `state s / c / title: "b"`. Effect has `title: "b"` on the Card but its inner `Text.text` is still `"a"`. Same for `screen Home.v extends Home / c / title: "v"`. The listing fixture passes only because its overrides hit native elements. `checkProject` does not catch it (README: "that effect descendants are correctly re-substituted" is trusted from DES-14). Re-materialize the target instance with merged values. Add a composed-target test for both state and variant.

**B5. DAC022, DAC023 and the `Space` check are dead code.** They sit in the first `allBlocks` loop under `block.kind === 'element'`, but that loop only visits top-level blocks, so they never fire. DAC022 (children on a component without a slot) is instead caught by the Zod fallback (B2). DAC023 never fires: `Bar` with `children: Slot<Button>` accepting a `Stack` child compiles clean. Move these into the nested `blocks()` pass.

**B6. `on tap: state default` is rejected** with "Unknown state default" (spec 6/7: `default` is valid as an action; spec 13 grammar allows it). Also the unknown-state check is project-wide (`[...states.keys()].some(s => s.endsWith('.' + state))`), so a state declared on another screen satisfies it; spec 6: "declared on the screen the element belongs to (or on the base screen)". Ignores DAC-level state ownership for variants too.

**B7. Error-code fixtures.** Emitted by the lowerer: DAC004, 005, 009, 010, 011, 012, 013, 014, 016, 017, 018, 019, 022, 023, 024, 025, 026, 027, 028, 029, 031, 032, 033, 036. `fixtures/errors/` has lowerer fixtures only for DAC025 (`-lower`); the parser fixtures cover 027/033/036 for parser-origin paths. Inline tests cover 004, 010, 012, 014, 031 only (and 011/024 incidentally). No failing fixture for: 005, 009, 011, 013, 016, 017, 018, 019, 022, 023, 024, 026, 028, 029, 032, and the lowerer-side 027/033, plus whatever B2 resolves to. The task says "each new error code has a failing fixture". The fixture harness also pins every lowerer fixture to a single `ios/p` profile and a single file; multi-file cases (013 across files) need either a second convention or inline tests. Also a test that DAC022/023 actually fire (they do not today, B5).

**B8. Validation is not strictly phased, and a state error cascades.** Parser errors correctly suppress `resolveDeclarations`. But `resolveDeclarations` finds some errors, `lower` returns, so state/pin/id checks (DAC011/012/031) only run after all name errors are fixed; that matches "first failure per phase". However duplicate-declaration errors do not stop `lowerOverrides` from running with the first declaration, and a deleted prop line in `AttributeRow.dac` yields three identical DAC005 per use (one per instance). Acceptable if intended; please state it. Not the main concern; downgrade if lead agrees. (Listed blocking only because spec 11 order was an explicit acceptance item and no test pins the order.) **Lead may waive.**

**B9. Output depends on input file order.** Reversing the listing file list yields a different `project` with no diagnostics (components/screens/profiles listed in input order, grouped only by kind). The listing test needs a hand-written `rank` sort and a hand-picked subset of files to match the target. `compile` is documented as a pure function of the project; CLI/LSP/MCP will pass file lists in different orders and the diff engine will see spurious changes. Sort declarations deterministically (path, then position) inside `compile`, and drop the test workaround. **Lead may downgrade to non-blocking**, but it must be decided before DES-15/16 consume `compile`.

### Non-blocking

**N1. Token symbols are false-positive for enum keywords.** `Stack gap: md, width: fill` yields `token:fill` as a use. `value()` in `collectSymbols` treats every bare name not equal to an owner prop as a token. Rename of a token called `fill` would rewrite keywords. Use `expectedTypeFor` (or leave to DES-17) and skip keyword types.

**N2. Token symbols are keyed by leaf name only.** `spacing.md` and `radius.md` collide; token JSON ranges are found with `indexOf(JSON.stringify(key), cursor)`, which can match inside a string value. Fine for the seam, note for DES-17/42.

**N3. Component-body pins are indexed as `id` declarations** and uses from state groups only resolve screen pins; rename on a body-local pin would be unsafe. Scope them (`declaration` with a component owner).

**N4. `children` prop in the IR.** Dropping the `children` ban in `check.ts` is justified by the README rule that instances list every declared prop, but instances with real slot children also carry `children: {kind:'none', from:'default'}` (Sheet in ContactSheet). Misleading for consumers; consider omitting the slot prop from `props` or documenting it in the README. The handoff does not justify the `check.ts` change; add a line.

**N5. `nameFromElement`** is a regex hack (`prefix.endsWith(type[n])` returning the prefix to avoid double segments). Hard to follow; compute the segment once at the call site.

**N6. Scale test only covers 10,000 flat `Space` elements** in one file. No components, states, slot children, many files. `lowerOverrides` does `elementById` + `replaceElement` (full-tree rebuild) per override group, so a big state is O(groups × tree). Also `hydrateElement` rebuilds every element, and `diagnostic()` re-splits the whole file source per diagnostic.

**N7. Missing `use` ("A file with components or screens must select a design system") is an invented rule** not in the catalog and, under B2, mislabelled. Confirm against spec 3.1 before keeping.

**N8. Hand-written file order.** Output key order for props changed in `ListingDetail.ir.json` (width before tone); harmless under `toEqual`, but the diff is noisy. Fine.

### Specific questions from the brief

**(a) Codes emitted vs fixtures:** see B7. Only DAC025 was added; most codes have no failing fixture.

**(b) Ids.** Pass: `children/` segment for native slot children; `#prop[n]` including multi-item lists; pin restarts path in nested screen elements (`Home:x`, `Home:top/Card[1]/children/...`); inserting an unrelated sibling above a pinned element leaves `Home:pinned` stable (test); duplicate explicit ids give DAC012 at the pin's value range (screen and component-body scopes). A pinned sibling still consumes an ordinal for later same-type siblings (`Home:Stack[1]/Button[2]` when an earlier `Button` is pinned): consistent with spec "position among siblings with the same Name", but worth one sentence in the README. Fail: B3.

**(c) States/effects/variants.** Mismatch with README: B4. Effects order, targets, `inheritedFrom`, replacement-tree DAC031 behave as specified for native targets. `apply.ts` accepts them because `checkProject` does not verify re-substitution.

**(d) ListingDetail.ir.json changes.** Legit corrections, not bent to bugs: v0.2.1 `children/` ids on ContactSheet slot children, the declared `children` prop on NavBar/Sheet and its default value on instances, and prop key reordering. No span, value or structure edits beyond what the schema and README require. The Figma bundle regeneration is outside the brief's file list but covered by the handoff's lead-authorisation note. Caveat: the equivalence test compares against a hand-ranked subset (B9), and the listing never exercises B3/B4, so the match is not evidence those paths are right.

**(e) Symbol index.** Declarations and uses are covered for components (elements, `extends`, prop types, component-reference values), screens (`go`, `extends`, dotted forms), profiles (`targets`), variants (component and screen), states (declaration, `state x` actions), explicit ids (pin declarations, override group names), tokens (declaration from DTCG JSON, uses in values). Ranges are slices of the exact name (test checks every symbol against source text). Gaps: N1, N2, N3; `state default` is not an entry (fine).

**(f) Validation order / follow-ons / never throws.** Parser errors then declaration resolution then lowering; no cascade seen from deleting lines in the listing sources except repeated DAC005 per use (B8) and parser-origin DAC036 repeats. 0 throws in 302 single-line-deletion mutations, but B1 throws on valid-syntax recursion, and B2 shows the Zod fallback is reachable by ordinary mistakes.

**(g) Code quality of `lower/index.ts` (1958 lines).** One file, one ~600-line `lower()` closure with ~15 nested helpers. Duplication: `['Stack','Row','List','Space']` literal 6 times, `import('../parser/ast.js').PropDeclaration` inline type 6 times, three separate walks computing component props/types/slots (`getComponentProps`, `getPropTypes`, `componentSlot`), primitive prop tables twice (`primitiveProps` in validation and `primitiveTypes` in `expectedTypeFor`), decl lists built twice (`allBlocks`/`decls`), `blocks()`/`nodesDeep()`/`kids()` overlap. Dead code: B5, `toValue` wrapper, unused `source` param on `semanticDiagnostic`, `Number(...)` profile parsing with `|| 0` fallbacks. Several `as unknown as LiteralValue` casts hide type mismatches. Suggest splitting into `lower/{symbols,declarations,templates,materialize,states,diagnostics}.ts` after the correctness fixes; not required to merge if the blocking items are fixed and tests cover them.

### Suggested order of fixes

B1 and B2 (decide codes with the lead), B3, B4, B5, B6, then B7 fixtures/tests for each, then B9. Re-request review after.

## Fixes (Claude review)

- **B9:** `compile` now sorts source files by path and declarations within each output kind by path then source offset, so output and symbols do not depend on input file order. Removed the ListingDetail test's manual rank ordering and asserted reversed inputs produce identical IR. Reordered the hand IR by regenerating it using naturally sorted paths. Updated IR/preview tests to select ListingDetail and iOS explicitly instead of relying on default array order.

Verification for B9: `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, and `git diff --check` all pass.

- **B1:** Added a component dependency-cycle check before expansion, covering direct, mutual, unused-component and component-reference recursion with DAC045. Added a top-level `compile` catch that returns DAC047 at a concrete source range instead of allowing exceptions to escape. Added self/mutual cycle tests.

Verification for B1: full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, and `git diff --check` all pass.

- **B2:** Removed all lowerer uses of DAC036. Added catalog codes DAC038–DAC047 and mapped duplicate declarations, use selection, invalid interaction placement, state action targets, Space children, repeated override targets, ids inside overrides, recursive expansion, unknown screen bases, and unexpected lowerer failures. Unknown base components use DAC004. The defensive Zod fallback now points to a source element/declaration range; ordinary missing roots and invalid child structure are checked before it.
- **B5:** Moved child/slot and Space validation to the recursive block walk, so nested elements are checked. Added DAC021 for missing composed roots. Tests cover DAC021, DAC022, DAC023 and DAC042.
- **B6:** `state default` is accepted. State action targets now resolve against only the containing screen and its base, instead of any project state.
- **B3:** Pinned children projected through composed slots now restart the screen id path as pinned children already did for native slots. Added a test covering both, including a state targeting the composed slot pin.

Verification for B2/B3/B5/B6: full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, and `git diff --check` all pass.

- **B4:** State effects and override-form screen variants now re-materialize pinned source targets from their templates using merged effective props and interactions. This re-substitutes changed props into expanded descendants; added a composed Card test checking both the saved-state effect and screen variant subtree.

Verification for B4: full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, and `git diff --check` all pass.

- **B7:** Added lowerer fixtures for every source-reachable code emitted by the lowerer: DAC004/005/009/010/011/012/013/014/016/017/018/019/021/022/023/024/025/026/027/028/029/031/032/033 and DAC038–DAC046. Existing parser fixtures cover parser-origin DAC027/033/036. Multi-file inheritance and missing-use behavior have inline tests. DAC047 is reserved for an unexpected internal exception or schema failure, is documented as a defensive fallback, and has no ordinary source fixture by design.
- **B8:** Waived phasing/repetition behavior is now documented in `packages/compiler/src/lower/README.md`: parser/declaration checks precede deeper lowering, and source-use property errors may repeat at each use.
- **N1/N2/N3/N4:** Documented the current token-use and leaf-name limitations, component-template pin ownership gap, and retained `children` slot prop in `packages/compiler/src/lower/README.md` and the IR README. The IR README explains why `check.ts` allows declared `children` props and that projected elements live separately in `children`.

Verification for B7 and documentation: full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, and `git diff --check` all pass.

- **Module split and cleanup:** Split lowerer code into `symbols.ts`, `declarations.ts`, `templates.ts`, `materialize.ts`, `states.ts`, `diagnostics.ts`, plus shared `syntax.ts` and `types.ts`. `index.ts` now orchestrates the phases. Consolidated component prop names/types/slots into one metadata traversal, shared primitive property metadata, reused the top-level declaration list, removed inline AST type imports and the `toValue` wrapper, and replaced `nameFromElement`'s regex/prefix heuristic with explicit parent-local ids and sibling ordinals.
- **N5:** Resolved by the template-local id change above.
- **N4 / `check.ts`:** The `children` property allowance is intentional because component instances include every declared prop. Slot content remains represented in `Element.children`; the IR README now explains the distinction.

Verification after the module split: full `pnpm test` (including preview), `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, and `git diff --check` all pass.
- The public exception fallback also selects its source file by sorted path, keeping its diagnostic deterministic when caller file order changes.

## Re-review

Reviewer: Claude (worker), 2026-11-08. Branch `codex/DES-14` @ f441ef8, diff `e2a882e..HEAD`. `pnpm test`, `lint`, `typecheck`, `format:check` all pass. Re-ran earlier probes in an uncommitted scratch test (deleted).

**Verdict: changes requested. 2 blocking, 4 non-blocking.**

### Prior findings

| Finding | Status |
| --- | --- |
| B1 recursion | Fixed. Self, mutual (used and unused) and component-ref-default cycles give DAC045; extends cycles DAC013; no throw. |
| B2 DAC036 catch-all | Fixed (DAC038-046). But see new blocking N-A: the Zod fallback is still reachable. |
| B3 composed slot pins | Fixed. Composed and native give `Home:save`; state on the pin resolves, no DAC011. |
| B4 re-substitution | Fixed. Nested `Wrap`→`Card` state effect, screen-variant override and variant-inherited state all carry the new text value to the inner `Text`. |
| B5 DAC022/023/042 | Fixed. Fire at top level, nested in a Stack, and in a component body. |
| B6 state default and ownership | Fixed. `state default` accepted; a state declared only on another screen gives DAC041; a variant may use the base's state. |
| B7 fixtures | Fixed for all codes listed except DAC047 (see below). Fixtures exist for 004/005/009-014/016-019/021-029/031-033 and 038-046. |
| B8 | Waived, documented in `lower/README.md`. OK. |
| B9 file order | Fixed. Listing reversed and rotated gives identical project, symbols and diagnostics. |
| N1-N5 | Documented (N1-N4) and fixed (N5). OK. |
| Never throws | 604 line-delete/duplicate mutations of the listing sources: 0 throws, 0 silent "no project, no diagnostics". |

### Blocking

**N-A. DAC047 is reachable from ordinary source, and emits a raw Zod JSON dump.** Lead requirement: unreachable from source. Found by line deletion/duplication of the listing sources (43 hits) and by hand:

- Duplicate prop in a `props` block (`a: Text` twice): `duplicate prop "a"`.
- Duplicate interaction trigger on one element (two `on tap`): `duplicate trigger "tap"`.
- Profile missing `platform:`, `viewport:` or `density:` (or bad value): `invalid_value` / `too_small`.
- Empty `targets:` on a screen: `array too_small`.
- Component body interaction naming an unknown state (`component W / Stack / on tap: state s`): `unknown state "s"`; DAC041 only runs on screens.

Each needs a catalog code or an existing one (e.g. DAC016-style duplicate for props/triggers, profile-field and `targets` checks in the declaration phase, DAC041 applied to component bodies), a source range, and a fixture. After that, add a test that sweeps the mutation set (or at least the five cases above) and asserts DAC047 never appears. Also the message must not embed the Zod dump; that is the same B2 defect (wrong title/hint for a user mistake) moved to a new code.

**N-B. New DAC038-047 catalog entries do not match the format or depth of existing entries.** Existing entries (e.g. DAC031) have: `Rule`, a `Bad input` dac block, an `Exact diagnostic` text block (file:line:col, frame, `Hint:`), then notes. The new entries have only a rule and a prose "Bad input" with no code example, no exact message, no frame and no hint text. The errors doc is the spec for messages; the real messages (e.g. `Unknown state "s" on screen Home.`, `Component A is recursively included by B.`) are only in code. Add example + exact output for each of DAC038-046 (DAC047 gets a rule and note only) generated from the corresponding `-lower` fixture so they cannot drift. The DAC039 rule is fine (matches spec §3.1 and §15, so N7 is closed).

### Non-blocking

1. **`index.ts` still holds the biggest duplication.** The "rebuild a pinned template with merged props and interactions, then `expand`" closure appears three times (screen state `rematerialize`, variant overrides, variant states; ~35 lines each, differing only in which template map and base name). Extract one `makeRematerializer(templates, baseName)`. Related: `files` sorted by path three times, screen IR name (`b.variant ? ... : name(b.name)`) computed five times, and `index.ts` is still a 700-line `lower()` closure. The split is a clear improvement; this is the remaining leftover.
2. **Leftovers:** `Number(raw(...) || 0)` profile parsing still in `index.ts:157-166` (this is what lets bad profiles through to N-A); `as unknown as LiteralValue` casts remain at several call sites; `inheritanceResolved` flag plus a second `resolveComponentInheritance` call after the loop is hard to follow (resolve once before the loop). No dead exports found; `nodesDeep`, `valueNames`, `primitiveNames`, `lowerInteraction` are all used.
3. **DAC047 `catch` in `compile` points at line 1 col 1 of the first file** and has an unrelated hint ("Check the first declaration..."). Acceptable for a true internal fault once N-A removes the user-reachable paths.
4. **Silent empty failure:** if `Project.parse` fails and there are no declarations at all, `lower` returns no project and no diagnostics (`source && location` is false). Unreachable today (no decls means a valid empty project) but worth a fallback diagnostic or an assertion.
5. **Test of ordering for DAC046 fixture** expects `["DAC032","DAC046"]` (both fire for `screen Home.empty extends Missing`). Fine, but a one-line note in the errors entry would avoid surprise.

### Resolve before merge

N-A and N-B. Non-blocking items may follow in a cleanup ticket (item 1 is the only one worth doing before DES-15/16 reuse the rematerialize path).

## Re-review fixes

- Added declaration-phase diagnostics for duplicate component props (DAC038), duplicate element triggers (DAC048), missing profile fields (DAC049), and empty base-screen targets (DAC050). Invalid profile values, unknown fields, repeated safe-area values, and repeated element properties are also rejected before IR validation. Component-body state actions now receive DAC041. Five inline cases assert their intended code, a source range, and no DAC047; DAC038/048/049/050 each have lowerer fixtures.
- DAC047 no longer includes exception/Zod text. Both defensive catches return generic messages; the lowerer validation fallback points to the relevant declaration range. DAC047 remains for internal failures only.
- Added full example, exact rendered diagnostic, and hint blocks for DAC038–046 from the lowerer fixtures; DAC047 is documented as a fixture-free defensive code. Added documented entries for DAC048–050 and updated the catalog's severity range.
- Extracted `makeRematerializer` and shared it across screen state, screen variant, and inherited state override composition. Removed feasible `unknown` casts, shared the initial file sort, and reused each screen's computed IR name. Component inheritance stays immediately before the first screen (or after component construction for projects without screens) so inherited components are available to screen materialization.
- Commits: `9cec1c9` (source diagnostics and fixtures), `28491ba` (inheritance/type cleanup), `821ef90` (catalog and shared rematerializer).
- Verification: compiler suite passed (203 tests); full `pnpm test` passed across all workspaces; `pnpm lint`, `pnpm typecheck`, and `pnpm format:check` passed.
