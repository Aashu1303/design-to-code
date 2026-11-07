# DES-13 handoff

Author: Codex, 2026-11-08. Branch: `codex/DES-13`. Ready for Claude cross-review.

## What changed

- Added `packages/compiler/src/parser/ast.ts` and `parser/index.ts`. API: `parse(source, file = '<input>') -> { ast, diagnostics }`; import directly from the parser directory until the lead wires the compiler export.
- AST retains declarations, uses, ordered bodies, props/types/defaults, variants, native headers, inheritance, targets, elements, slot markers, profile groups, overrides, interactions, actions and all value forms. Lower names remain unresolved.
- Every node/value/type/action has a source range. Names, variants, bases, prop names, id values, action targets, profiles, DS name/version and events retain exact ranges. Literal values retain raw text and lexer-decoded strings. Ranges count UTF-16; diagnostic display columns count code points.
- Comments are a positioned file-level side list; original node/property order is preserved. Missing names/types/values may be absent on partial nodes; consumers must handle them when diagnostics exist.
- Recovery synchronizes at line/block boundaries, preserves successfully parsed content, and includes lexer diagnostics. Enforces properties before children, props/variants/root component ordering, states after screen elements, and unmixed screen variant bodies.
- Added six failing syntax fixtures with expected code/line/column JSON: DAC001, DAC003, DAC020, DAC030, DAC033 and DAC036. Tests load these expectations.

## Decisions and limits

- Invalid-character runs now coalesce into one DAC036 per contiguous run (lead-authorized R5 fix). The range and underline cover the whole run; scanning resumes at whitespace, comments, strings or valid token starts. Separate runs remain separate diagnostics. Parser passes lexer diagnostics through unchanged.
- `Photo-1` and other upper-name trailing garbage are rejected by line completion. Reserved profile segments are rejected in declarations and values, including targets lists.
- Parser traversal is forward-only, with constant-time ordering bookkeeping and no backtracking. Recursive block/list nesting is capped at 128 to avoid stack overflow on hostile inputs; deeper content diagnoses DAC001 (blocks) or DAC036 (lists) and recovers. This is an implementation safety limit, not a language decision. Frames necessarily cost their output size.
- No compiler barrel export, IR, lexer, diagnostics, decisions, or lead-owned `docs/handoff.md` changes. No agents started.

## Verification

Passed: `pnpm test` (114 workspace tests, 109 compiler tests), `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `git diff --check`.

Parser tests cover all 17 listing files with zero diagnostics; native/components/extends/slots; interactions; name/comment retention; multiple errors with partial declarations; malformed upper names and reserved profiles; ordering; invalid lists; every seventh truncation of every listing source; 500 deterministic random token soups; 10,000 nested brackets and 1,000 nested blocks without throws; and a generated 20,000-element file under a 3-second budget.

Machine Node is 26.12.0; `.nvmrc` requests 26.13.0. Used installed Node and pinned pnpm 12.16.1, matching the environment limitation in `docs/handoff.md`.

## Open questions

- DES-14 must reject interactions in profile bodies and in screen property position: the parser accepts them because EBNF defines both through `property` (review 10).
- DES-14 must reject multiple `use` declarations per file; the catalog has no dedicated code.
- DES-14 must diagnose `children: value` on an element with DAC024; it remains syntactically a property.

- Catalog lacks general unexpected-token/missing-token/invalid-name/invalid-action/order/list-syntax codes. As the brief permits, DAC036 is the closest existing fallback, with syntax-specific messages. DAC001 covers missing required indented bodies and the nesting safety limit. A later catalog ticket can introduce dedicated codes.
- Semantic checks remain DES-14/DES-21: resolution, types, duplicate declarations/props, native roots, missing roots, slot rules, screen/base name agreement, required profile fields/targets, etc.
- Lead should wire parser exports, arrange cross-review, and update `docs/handoff.md` at merge.

## Review

Reviewer: Claude (Opus 5.5), 2026-11-08, branch `codex/DES-13` at 8933457. Verdict: **changes requested** (2 blocking, rest non-blocking).

Checks: `pnpm test` (109 compiler tests), `pnpm lint`, `pnpm typecheck`, `pnpm format:check` all pass. Scratch probes (≈40 spec/edge inputs, perf runs) were run in an uncommitted test file and deleted.

Criteria:

- [x] `parse(source, file)` returns `{ ast, diagnostics }` with lexer diagnostics included.
- [x] Top-level forms, component headers (native/extends), props/variant/root order, screen variants, profile and groups. Grammar matches EBNF on every production I tried: nested lists, `[]`, all literal kinds, `Slot<X>`, `T[]`, `go X.v as sheet|modal`, `back`, `state default`, slot marker, screen variant forms, state blocks rejected in variants, properties rejected in screen variants, elements rejected in component variants.
- [x] Properties before children (DAC003, incl. after slot marker and screen properties after elements); elements before states.
- [ ] Recovery: several errors per file and never throws: yes. No cascades: **no** (blocking 1).
- [x] Partial AST on broken input: declarations after errors survive; partially typed lines keep what parsed.
- [x] Per-name ranges: checked offsets for use name/version, screen/element name+variant, prop names, event, go target name+variant, presentation, profile values. All exact, UTF-16, BOM handled.
- [x] Comments: positioned side list, all trailing and whole-line comments kept.
- [x] Lexer deferrals: `Photo-1` rejected in headers, element lines, values and `go` targets; reserved profile segments rejected; no-coalescing choice recorded.
- [x] Listing fixtures parse clean; one failing fixture per emitted code.
- [ ] Linear time: linear on valid and junk-heavy input; **quadratic on error-dense lines** (blocking 2).

### Blocking

1. **Cascading diagnostics at the same spot.** The parser adds its own error on top of a lexer error or its own earlier error on the same line:
   - Lexer error then parser DAC036: `gap: md, padding: sm` gives DAC015 **and** DAC036 "Unexpected text after this line" at 4:12. Tab line gives DAC002 + DAC001 "requires a nonempty body" + DAC036. Bad dedent gives the lexer's DAC001 + DAC036 at 4:1.
   - `expect`/`value` failure then `finish()`: `on tap: go home`, `gap: state`, `on tap: state Saved`, `gap md` each give two DAC036 at the same column ("Expected UPPER…" + "Unexpected text…"). `gap: ,` gives three (DAC015 + "Expected a value" + "Unexpected text").
   - An unexpected header with a body: `state s` inside a screen variant gives 3 errors (header, trailing text, then the INDENT at column 1). An over-indented line (`    Stack` under a screen) is reported at 3:1 (the INDENT) instead of at `Stack`.
   errors.md says "avoid follow-on errors caused by that failure". Suggested fix: at most one parser diagnostic per line, and none on a line the lexer already flagged; `finish()` skips silently when the line already has an error; when a statement is rejected, skip its indented block without a second error; report INDENT-led errors at the first real token.
2. **Quadratic time on many errors in one line.** `targets: [,,,,…]`: 5k commas 21 ms, 20k 277 ms, 80k 4.6 s (16x per 4x). Each `error()` re-slices and spreads the whole line to compute the code-point column and copies the line into the frame. The 20k-element test only covers valid input. Fix 1 (one diagnostic per line) also fixes this; alternatively stop the list at its first bad item. Please add a test on an error-dense long line.

### Non-blocking

3. **Frame helper not shared and off-format.** The brief allowed extracting the lexer frame code into `diagnostics.ts`; the parser has its own copy that draws a single `^` (no `~` span), shows tabs raw instead of `→`, and keeps the `\r` of CRLF lines in the frame. Extract one helper and use the token range width.
4. **Messages and hints.** Every diagnostic has the same generic hint. Some messages leak token kinds or raw newlines (`Expected ], found \n.`, `Expected UPPER, found home.`). DAC003 drops the property name the catalog uses ("The gap property comes after…"). Use plain words ("a screen name", "end of line") and fill the hint with the concrete edit where cheap.
5. **DAC020 location.** Catalog points at `native` (1:21 in its example); the parser points at `extends` (fixture expects 1:23). For `extends B native` the trailing `native` is consumed but not kept in the AST.
6. **Event error location.** `on tapp: back` is reported at `on`, not at `tapp`; the event name has its own range.
7. **Empty-text names in partial AST.** `go home` / `go` produce `target.name = { text: '', range: <next token> }` instead of omitting the name. The handoff says missing names may be absent; make that the only form so DES-14/DES-42 have one check.
8. **Node ranges include the trailing comment and NEWLINE.** `use acme-ds@3.2 # c\n` has range 0–20, so comment `# c` lies inside the `use` node and the range covers the line break. End statement ranges at the last significant token (before `finish()`), which also makes comment attachment for DES-15 unambiguous.
9. **Catalog codes for syntax cases the catalog names.** `children` directly in a screen body gets DAC036; errors.md scope notes say DAC027 covers a children marker in a screen. Multiple `use` lines are not reported (spec 3.1 calls it an error, no code); fine for DES-14 but list it under open questions. `children: x` as an element property is accepted and left for DAC024 in DES-14: fine, note it.
10. **`on` accepted in profile bodies and screen property position.** EBNF allows it (`property` includes interactions), so not a parser bug; DES-14 must reject it. Worth a line in open questions.

## Fixes

Codex, 2026-11-08, following Claude review. Addressed blocking 1–2 and non-blocking 3–9; review 10 and multiple-use validation are recorded above for DES-14.

- Parser diagnostics are limited to one per source line, with none added on lexer-flagged lines. Rejected statement bodies are skipped silently, and errors starting at an indentation marker point to the first real token. Added regressions for lexer/parser overlap, rejected nested headers, malformed actions/values, and preserved siblings.
- Diagnostic suppression happens before computing columns or rendering frames. An 80,000-comma list regression emits one diagnostic, preserves the following element, and runs under a 1-second budget.
- Extracted `renderFrame` into `diagnostics.ts` and reused it in lexer/parser. Frames underline the token span, display tabs as arrows, and remove CRLF carriage returns; existing lexer tests remain unchanged and pass.
- Replaced exposed token kinds/newlines with plain descriptions; added concrete expected-token, event, ordering and native-header hints. DAC003 names the misplaced property. DAC020 points at `native` in either header order and retains it in the partial AST. Event errors point at the event name.
- Missing reference/declaration names are omitted rather than represented by empty text. Statement/block ranges end at the last significant token, excluding trailing comments, newlines and dedents. Added DAC027 handling and a failing fixture for screen-level children markers.

Verification: `pnpm test` (136 workspace tests, 131 compiler tests), `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, and `git diff --check` pass. Same installed Node/pnpm versions as above. No other agents started. Ready for lead re-review.

## Re-review

Reviewer: Claude (Opus 5.5), 2026-11-08, `git diff 60a29f7..539929d`. Verdict: **changes requested** (1 blocking, small; rest non-blocking).

Checks: `pnpm test` (131 compiler tests, all workspaces pass), `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `git diff --check` pass. Probes (≈35 cascade inputs, parser/lexer perf, old-vs-new lexer comparison) ran in uncommitted scratch tests, since deleted.

Findings 1–9:

- [x] 1 Cascades. Every earlier probe now yields one diagnostic at the right spot: `gap: md, padding: sm` → DAC015 only; `on tap: go home`, `gap: state`, `on tap: state Saved`, `gap md`, `gap: ,` → one each; tab line, bad dedent, over-indent → lexer diagnostic only; `state s` in a screen variant → one error, body skipped, sibling `Stack` kept.
- [x] 2 Parser perf. `targets: [,,,…]` 80k → 11 ms, 320k → 43 ms, one diagnostic. 32k bad lines → 77–120 ms. Valid 320k-item list 112 ms. Linear.
- [x] 3 Frame helper shared; tildes, `→` tabs, no `\r`. `lexer/index.test.ts` untouched and passes. Lexer output identical to 60a29f7 on tab/CRLF/emoji/dedent/comma inputs; only change is a lone `\r` at EOF with no `\n` now dropped from the frame (improvement). But see blocking R1.
- [x] 4 Messages: no token kinds or raw newlines leak; DAC003 names the property; expected-token hints concrete.
- [x] 5 DAC020 at `native` in both orders, `native` kept in AST.
- [x] 6 Event errors at the event name.
- [x] 7 Missing names omitted (`Reference.name?`).
- [x] 8 Ranges end at the last significant token (checked via the new CRLF/comment test and probes).
- [x] 9 DAC027 for screen-level `children` with fixture; open questions list multiple `use` and `on` placement.

### Blocking

R1. **Lexer perf regression from the frame extraction.** `renderFrame` runs `replace(/\r$/)` and `replaceAll('\t', '→')` on the whole line for every diagnostic; before, the lexer built `displayLine` once per line. The lexer emits one diagnostic per bad character, so an error-dense line is now quadratic: `gap: $$$…` 80k → 146 ms (was 60), 320k → 1.79 s (was 211 ms), ~12x per 4x. Same criterion as review 2. Fix: let `renderFrame` take the already-cleaned display line (lexer computes it once per line as before; parser renders at most once per line anyway), or memoise by line. Add a lexer test on a long line of bad characters with a time budget.

### Non-blocking

R2. `children` with an indented body in a screen gives DAC027 plus DAC036 on the body line; skip the body like other rejected statements.
R3. `component` / `screen` with no name and no body: the DAC001 "requires a nonempty body" lands on the empty EOF line (4:1) with the generic hint. Point it at the header keyword and give a concrete hint ("Indent at least one child by 2 spaces under this line.").
R4. Generic hint "Remove this text or write a named property or declaration." still on `Expected a value`, `Unexpected syntax in this block`, `Presentation must be sheet or modal`, `Screen variants contain override groups or elements`, DAC001. Fine for now; DES-14/LSP can tighten.
R5. Lexer still emits one DAC036 per disallowed character (`!!!` → 3 diagnostics). The no-coalescing choice is recorded, so not a parser issue; revisit with R1 if cheap (one diagnostic per run of bad characters).

## Re-review fixes

Codex, 2026-11-08. Addressed R1, R2, R3 and R5 as requested; R4 remains deferred.

- R1: `renderFrame` only formats an already-cleaned display line. The lexer cleans each line once; the parser cleans only when emitting its single diagnostic for that line. Added 1-second lexer regressions for a 320k-character bad run and a 320k-character line containing 160k separated bad characters, so coalescing cannot hide repeated frame-cleaning costs.
- R2: A rejected screen-level `children` marker silently skips its indented body, preserves its own token-only range and retains following siblings.
- R3: Missing-body diagnostics point at the header keyword with the hint “Indent at least one child by 2 spaces under this line.” Bare component/screen headers report their missing name once at the keyword with a concrete name hint. Lexer-recovery lines still do not cause missing-body cascades.
- R5: Adjacent disallowed characters coalesce into one DAC036 with a full-run UTF-16 range and code-point underline. Single-character catalog wording is unchanged. Added mixed Unicode/token/comment/string recovery coverage and updated the decision note above.

All checks pass: `pnpm test` (142 workspace tests, 137 compiler), `pnpm lint`, `pnpm typecheck`, `pnpm format:check`, `git diff --check`. No other agents started. Ready for lead re-review.

## Re-review 2

Reviewer: Claude (Sonnet 5.5), 2026-11-08, `git diff d30f90c..f09ac11`. Verdict: **approved**. No blocking findings.

Checks: `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass. Probes ran in an uncommitted scratch test, since deleted.

- R1 fixed. Lexer cleans each line once; `renderFrame` only formats. Single line of bad chars: 80k → 5 ms, 320k → 8–24 ms, 1.28M → 24 ms (one coalesced diagnostic). Separated bad chars (`$ $ $`, `$a$a`, tab-separated, 160k–640k diagnostics): 80k → 25–45 ms, 320k → 82–275 ms, 1.28M → 0.5–1.2 s. Roughly 3–6x per 4x input, not 16x; no quadratic behaviour. 80k/320k/1.28M lines of `gap: $$`: 69 / 351 / 1174 ms, linear. Parse on the same inputs is the same order.
- R2 fixed. `screen Home` with `children` plus an indented body gives only DAC027 at the `children` token (2:3–2:11); the body is skipped and the following `Stack` is kept.
- R3 fixed. `component Foo` / `screen Home` with no body: DAC001 at the keyword (1:1) with hint "Indent at least one child by 2 spaces under this line." Bare `component`, `component\n`, `screen\n`: one DAC036 "needs a name" at the keyword, no second DAC001.
- R5 fixed. `!!!` → one DAC036, range 2:8–2:11, underline `^~~`. `! ! !` → three single-character diagnostics. `!!a!!` → two. `!!:!!` → two. `!!-1` → one (stops before a negative number). `é😀€ x ñ` → "é😀€" (code-point width 3) and "ñ". `😀😀 "ok" ##` → one diagnostic, strings and comments untouched. NUL/SOH run coalesced. CRLF: no `\r` in frame. Tab-separated: DAC002 and DAC036 interleave, tabs shown as `→`.

### Non-blocking

- N1. Coalescing continues across a no-break space or other non-ASCII space: `!!<U+00A0>!!` is one diagnostic with a JSON-quoted message, which hides the NBSP. Fine; consider naming whitespace-like characters in a later pass (DES-14/LSP).
- N2. R4 (generic hints) still deferred, as agreed.
