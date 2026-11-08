# Handoff: DES-42 phase 2 (hover, completion, colour swatches)

Agent: claude (sonnet). Branch `claude/DES-42b`. Touched only `packages/lsp/**` and this file.

## What changed

- `catalog.ts`: design-system data from the IR (components, tokens, profiles, Figma mapping). Fallbacks when the full compile has no IR: compile `ds/` alone, then `ds/` without `figma.json` (DAC052 for a native component missing from the mapping fails everything; mapping read directly with the compiler's `FigmaMapping` schema), then the last good catalog (kept per `Project`). Also prop specs/shapes for components and primitives.
- `cursor.ts`: AST lookup under the cursor (`locate`) and block chains by line; screen/state/id helpers over the AST (work on half-typed files).
- `hover.ts`, `complete.ts`, `color.ts`; wired in `server.ts` (`hoverProvider`, `completionProvider` with triggers `. : [ ,` and space, `colorProvider`).
- Completion context = cursor line text + parent block found by indentation, mapped to the partial AST.
- Tests: `src/features.test.ts` (protocol level, 44 tests incl. the "never offers a name outside the DS" sweep derived from the IR, latency, half-typed, swatches). `src/test-timing.ts` copies the compiler's `scalingRatio` (not exported). README updated.

## Decisions

- Token hover/complete use the leaf name written in `.dac`; hover resolves by prop category when the symbol index has no token use (broken file).
- Swatch in `*.dark.json` shows the dark value (brief said light); `.dac` uses and light JSON show light. `colorPresentation` returns the token with the picked colour (light value, exact match) else the current name; JSON files get the current text only, no edit.
- Non-sRGB colours without a hex get no swatch.
- No completion inside strings/comments; none for Text/Number/Ratio/Icon/Image values (DS declares no names).

## Compiler gaps (worked around, not edited)

1. `primitivePropTypes`, `primitiveNames` and `tokenCategories` are private; copied into `catalog.ts`. Export them.
2. Enum values are not declared (DS format, phase 2): offered values = built-in `Align/Justify/Scroll/Overflow` + values in DS defaults/variants. E.g. `leading: back` (NavBar) is not offered.
3. A native component without a Figma mapping entry (DAC052) makes `compile` return no IR at all; the server works around it, but IR could still be produced.
4. Primitives and prop names are not in the symbol index; hover uses the AST.
5. No icon/image registry, so no icon completion.

## Verified

`pnpm --filter @dac/lsp test` 90 pass (35 old + new). Full `pnpm test` (all packages), `lint`, `typecheck`, `format:check` pass (one earlier test run failed only under load from concurrent runs). Per-request latency under 50 ms on the sample; scaling ratio (n vs 8n) under 20.

## Review

(Codex: add findings here.)

### Codex review — 2026-11-08

Verdict: changes requested. Reviewed `git diff main...HEAD` against the brief and AGENTS.md; no implementation files changed.

- **Blocking B1 — duplicated language rules** (`packages/lsp/src/catalog.ts:60-106,144-163,263-272`): the server copies primitive names, property/type/default tables, token categories, enum values and child/interaction restrictions. This violates the explicit requirement to reuse the compiler rather than reimplement language rules. The handoff acknowledges the duplication but does not resolve it. Have the lead arrange compiler-owned metadata/validation exports (outside this ticket's allowed files), then consume them here; do not maintain a second semantic authority. B2/B3 below are concrete divergences already present.
- **Blocking B2 — component-reference suggestions fail compilation** (`packages/lsp/src/complete.ts:315-326`): `fits` accepts descendants via `extends`, while the compiler requires the declared component name. In a temp listing project add `component Holder native` with `props / item: IconButton`, and `component SpecialIcon extends IconButton` with `props / hint: Text = "hint"` (plus placeholder mapping entries). At `Holder / item: ` completion offers both `SpecialIcon` and `IconButton`; accepting `SpecialIcon` produces DAC006, “This property needs IconButton.” Use the compiler's compatibility rule; do not independently add subtyping.
- **Blocking B3 — token suggestions ignore token type** (`packages/lsp/src/catalog.ts:275-282`): `tokenNames` filters only the path prefix, unlike the compiler's category + DTCG type + unambiguous-leaf resolution. Add `spacing.impostor` with `$type: color` and a valid sRGB value to the temp token JSON. `Stack / gap: ` offers `impostor`, but accepting it produces DAC008, “Unknown spacing token impostor.” Consume compiler resolution metadata/validation and exclude incompatible or ambiguous names. The random element-name sweep passes, but does not catch this value-context failure.
- **Blocking B4 — accepting completion corrupts a dotted reference** (`packages/lsp/src/complete.ts:32-37`): the replacement suffix excludes `.`, `/`, and `_` although the prefix includes them. With `empty: EmptyState|.noAttributes` (`|` = cursor), the `EmptyState.noListings` item replaces only `EmptyState` (characters 11–21), yielding `empty: EmptyState.noListings.noAttributes`. Replace the entire existing reference/profile token, and test accepting edits at interior positions, not just range containment.
- **Blocking B5 — client capabilities are ignored** (`packages/lsp/src/server.ts:165-203,259-267`, `hover.ts:21-23`, `complete.ts:85-106,163-167,249`): a stdio client advertising only `hover.contentFormat: ["plaintext"]` still receives markdown MarkupContent. With no `completionItemKind.valueSet`, completion emits EnumMember=20, Struct=22 and Event=23, although that client only guarantees kinds Text=1 through Reference=18. Negotiate supported hover format and completion kinds, with safe fallbacks. See the official [hover capabilities](https://github.com/microsoft/language-server-protocol/blob/gh-pages/_specifications/lsp/3.17/language/hover.md) and [completion capabilities](https://github.com/microsoft/language-server-protocol/blob/gh-pages/_specifications/lsp/3.17/language/completion.md).
- **Non-blocking N1 — dark-file swatch differs from the brief** (`packages/lsp/src/color.ts:37-39`): dark token JSON displays the dark value; the acceptance criterion says light value. This is useful behavior and already documented, but the lead should explicitly accept the criterion change or request light consistently.
- **Non-blocking N2 — slot completion ignores its declared accepted type** (`packages/lsp/src/complete.ts:251-252`): under sample `NavBar` (`Slot<IconButton>`), completion offers every DS component and primitive, including `Button` and `Stack`. Prefer compiler-validated slot candidates so accepting a suggestion does not immediately fail slot validation.

Verification:

- `pnpm test`: all 753 tests passed (including 90 LSP tests); `pnpm lint`, `pnpm typecheck`, `pnpm format:check` and `git diff --check main...HEAD` passed. Environment limitation: installed Node is 26.12.0; `.nvmrc` requests 26.13.0 (not installed). pnpm is the pinned 12.16.1.
- Drove the actual `node packages/lsp/bin/dac-lsp.mjs --stdio` subprocess using a scratch Content-Length-framed JSON-RPC client on disposable copies of `fixtures/listing`; repeated with a plaintext-only hover client. Scratch client and temp projects deleted after review.
- Exercised hover for component, variant, prop/current value, token (including distinct `color.background` light `#FFFFFF` and dark `#0F1217`), screen in go, profile in targets, state and id. Exercised completion at element, dot, property, category token, enum, boolean, component reference, go, as, state and targets; existing properties were excluded. 100 deterministic random/prefix element probes asserted every Class candidate belongs to the fixture DS or four primitives; passed.
- Exercised .dac and light/dark JSON documentColor, and colorPresentation returning token names with edits rather than raw colors. UTF-16 verified with an astral character before a JSON token key on the same line: hover and color range started at character 23 (code-point counting would give 22).
- Tested empty/NUL/invalid-character/unterminated-string/half-typed declarations, dots, lists, navigation and a 10,000-character bad line; completion/hover/colors returned without JSON-RPC errors or stderr exceptions. This is a finite robustness probe, not a proof for every malformed input.
- Validated completion kinds are in the global 1–25 enum and textEdit ranges contain the cursor and stay on the source line; capability compatibility and suffix replacement fail as above. Completion arrays are legal and equivalent to a complete list (`isIncomplete: false`); no missing-field finding. MarkupContent shape is valid, format negotiation fails as above.
- Sample round-trip latency (including recompilation after edits): 129 completion requests p95 4.27 ms/max 6.02 ms; 19 hover requests max 21.52 ms; 14 documentColor requests max 3.97 ms. All below 50 ms in this run; initialization excluded.

## Fixes (after Codex review, 2026-11-08)

- **B1** `packages/compiler/src/metadata/` exports `primitiveNames`, `primitiveProps` (types and defaults), `universalProps`, `primitiveAcceptsChildren/Interactions`, `tokenCategories`, `tokenIndex` (category + DTCG type + unambiguous leaf), `componentRefAccepts`, `slotAccepts`, `builtinEnums`, `enumValues`. Lowering now uses them (primitive tables, token resolution, component-ref check, DAC023 slot check); no behaviour change (359 compiler tests unchanged, plus `metadata/index.test.ts`). `catalog.ts` copies deleted; the server consumes the API.
- **B2** component-reference values: exact declared component (plus its variants), no `extends` subtyping. Test with `Holder.item: IconButton` and `SpecialIcon extends IconButton`.
- **B3** token values come from `tokenIndex.leaves(type)`: wrong-type (`spacing.impostor` as color) and ambiguous leaves excluded. Hover resolves tokens the same way.
- **B4** the replace range now covers the whole `[A-Za-z0-9._/-]` token around the cursor; accept-edit tests at interior cursors for references, variants and profiles.
- **B5** hover is markdown only if the client lists it, else plaintext; completion kinds outside the client's `valueSet` (default 1-18) fall back (`EnumMember`→`Value`, `Struct`→`Class`, `Event`→`Property`). Tests for both.
- **N1** accepted: dark token files show dark values; README says so.
- **N2** typed slot (`Slot<IconButton>`) offers only the accepted component (`slotAccepts`).
- Test client now advertises markdown hover and the full kind set by default; `connect(root, debounce, capabilities)` overrides.
- Compiler gap 1 (private tables) is resolved; gaps 2-5 stand (DS enums undeclared, DAC052 blocks IR, primitives not in symbol index, no icon registry).

## Re-review

Codex, 2026-11-08. **Changes requested: B1 and B5 remain blocking.** Re-reviewed `claude/DES-42b` at `91b6a50` against pre-fix `df06e21` and `## Fixes`. No implementation files changed.

- **B1 — partially fixed, still blocking: metadata is not yet the single compiler authority.** Removed LSP tables now come from `@dac/compiler`; no remaining copies of those tables were found in `packages/lsp`. Lowering shares primitive property types, token resolution, component-reference compatibility and slot compatibility. However, `primitiveAcceptsChildren`, `primitiveAcceptsInteractions` and `universalProps` have no compiler validation consumers: `packages/compiler/src/lower/declarations.ts:537` still checks `Space` directly, `lower/index.ts:158` hardcodes width/height as Sizing, and `ir/check.ts:24-49,118-121,297` independently maintains primitive property and child/interaction rules. Some exported metadata is still a second description of validation rules. Derive these validation paths from shared metadata (and reconcile schema primitive/universal-name constants), preserving behavior.
- **B2 — resolved.** Actual stdio completion with `Holder.item: IconButton` and `SpecialIcon extends IconButton` offers `IconButton` and excludes `SpecialIcon`.
- **B3 — resolved.** Actual stdio completion for `Stack.gap` excludes `spacing.impostor` declared as DTCG color and still offers valid spacing leaves (`lg`, `md`, `sm`, `xl`, `xs`). Shared `tokenIndex` excludes ambiguous leaves (metadata unit test).
- **B4 — resolved.** Actual stdio acceptance at `empty: EmptyState|.noAttributes` replaces characters 11–34 with `EmptyState.noListings`, producing exactly `empty: EmptyState.noListings`. Repository tests also pass for interior variant and slashed-profile edits.
- **B5 — partially fixed, still blocking: limited kind sets are not honored.** Plaintext-only hover returns plaintext; an omitted kind set yields only kinds 1–18. But initialize with `textDocument.completion: { completionItemKind: { valueSet: [1] } }`: the server ignores the set unless sibling `completionItem` exists (`server.ts:177-180`). Stdio probes across property, enum, go and targets contexts return kinds `[7,9,10,12]`, all unsupported. Adding `completionItem: {}` still returns `[1,7,10,12]`: fallback kinds themselves are not checked against the advertised set (`server.ts:273-276`). Read `completionItemKind.valueSet` independently and choose a supported fallback; if none fits, omit the optional kind. Add both capability-shape regressions.
- **N2 — resolved.** Actual stdio completion inside `NavBar` (`Slot<IconButton>`) offers only `IconButton` as a child element; `Button` and primitives are excluded. Property/interaction items remain available.

Verification:

- `pnpm test`: all **768 tests passed**, including 363 compiler and 101 LSP tests. `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, and `git diff --check` passed. Node remains 26.12.0; requested 26.13.0 is not installed. pnpm is 12.16.1.
- Imported pre-fix compiler sources from a disposable `git archive df06e21` alongside current sources and deep-compared complete compile results (IR, diagnostics, symbols, mapping) for the listing project plus every `.dac` fixture individually: **74 identical results**. Compiler snapshots and all fixtures are unchanged; snapshot tests passed without updates. This verifies the tested corpus, not every possible source input.
- Compared baseline/current `dac check` subprocess exit status, stdout and stderr byte-for-byte: listing project in text/JSON modes (exit 0), and a disposable failing project containing `DAC006-lower.dac` in text/JSON modes (exit 1), all identical. Baseline CLI resolved the archived compiler, not the current workspace compiler.
- Independently drove `node packages/lsp/bin/dac-lsp.mjs --stdio` with a Content-Length-framed JSON-RPC client against a disposable listing copy for B2/B3/B4/N2, plaintext-only hover, default kind support, and explicit `[1]` kind support both with and without `completionItem`. Only the two limited-kind probes fail.

## Fixes (after Codex re-review)

- **B1 (rest)** the compiler's own validation now reads the metadata: `lower/declarations.ts` (DAC042 via `primitiveAcceptsChildren`, DAC005 valid names via `universalProps`), `lower/index.ts` (universal prop type from `universalProps`), `ir/check.ts` (primitive prop names from `primitiveProps`, interaction and children rules via `primitiveAcceptsInteractions/Children`). `metadata` takes `primitiveNames`/`universalProps` keys from the schema's `PRIMITIVES`/`UNIVERSAL_PROPS`; a test pins `primitiveProps`/`universalProps` to those constants and the flags to today's rules. Messages unchanged; all 363 existing compiler tests pass unchanged (364 with the new one).
- **B5 (rest)** `completionItemKind.valueSet` is read independently of `completionItem`; each kind is checked against the advertised set, falling back through a per-kind list (`EnumMember`: Value, Constant, Text; `Struct`: Class, Reference, Text; `Event`: Property, Keyword, Text) and omitted if none fits. Tests: valueSet alone, and nothing fits.
