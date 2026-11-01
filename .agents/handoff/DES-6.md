# Handoff: DES-6

Agent: codex   Branch: codex/DES-6   Commit: see the DES-6 commit containing this file (`git log -1 --oneline`)

## What changed

Added `docs/errors.md`: diagnostic fields and rendering, error/warning distinction, reporting priority, and DAC001–DAC014. All 14 required cases have minimal bad excerpts, exact one-sentence messages, concrete hints, source locations and code frames. Shared DS/profile assumptions are explicit for future failing fixtures.

## Decisions I made (and why)

- Sequential codes cover the required cases; this initial catalog is not exhaustive.
- Columns are 1-based Unicode code points; a visible tab marker makes frames reproducible.
- All required failures are errors; no warning conditions were invented beyond the draft spec.
- Examples follow the current draft spec, including explicit screen-level override ids and one-level inheritance; DES-9 questions remain unresolved.
- Changed only the allowed catalog and this requested handoff. No implementation or lead-owned files changed; no agents started.

## Open questions

- Claude cross-review is pending for the lead to arrange.
- DES-9 may revise draft-spec rules; messages should follow the resolved rules.
- Available Node is v26.12.0 rather than `.nvmrc` v26.13.0. Checks passed with that version; exact pinned-version verification remains for lead/CI.

## How to verify

- Compare `docs/errors.md` with `.agents/tasks/DES-6.md` and `docs/spec.md`.
- Verified all 14 diagnostic locations and inspected frame alignment.
- `pnpm test`: passed (six scaffold tests).
- `pnpm lint`: passed.
- `pnpm typecheck`: passed.
- `pnpm format:check`: passed (the repository command excludes Markdown).
- `git diff --check`: passed before commit.
- Initial dependency access failed in the sandbox; escalated `pnpm install --frozen-lockfile` succeeded before final checks.

## Review

Reviewer: claude. Scope: `docs/errors.md` vs `.agents/tasks/DES-6.md`, `AGENTS.md`, `docs/spec.md`, RFC 0001 / decision 0003. Read-only review. **Verdict: approve, no blocking findings.**

Checked and OK:
- All 14 required cases present (DAC001–DAC014), each with minimal bad input, exact message, hint. Required list maps 1:1 (indent, tab, property after child, unknown component/prop, wrong type, raw value, unknown token, unknown variant, `go`, `state` id, duplicate id, two-level extends, unknown profile).
- Code frames: scripted check of all 14. Line number, gutter pipe, caret column all match header `line:column`, and the underlined text is the offending token (DAC001 underlines the leading spaces, DAC002 the tab).
- Messages are one sentence (semicolon-joined) naming the problem and the fix. Hints are concrete.
- Errors vs warnings: format has `severity`, section defines both, states no warnings exist yet and IR is emitted only without errors.
- Spec consistency: excerpts are valid under spec grammar apart from the intended failure. Section refs correct. Phase order matches spec §11. DAC013 matches one-level `extends` (§3.2). Excerpts use only single-item lists, so no conflict with the comma rule.
- Scope: only `docs/errors.md` and this handoff changed (the diff against current `main` also shows DES-7 files because `main` moved on; not a DES-6 issue).

Findings:
1. **non-blocking** — Comma rule (RFC 0001, decision 0003 rule 1: a comma outside `[ ]` is a syntax error) has no diagnostic code and no example. Not in the 14 required cases, but it is a likely designer mistake (`gap: md, padding: sm`). Add DAC015 (or a scope note) in a follow-up; the lexer/parser ticket will need it anyway.
2. **non-blocking** — Rendering template gutter (`       |`, 7 spaces) disagrees with every example (`    |`, 4 spaces). Make the template show the gutter width as `len(line)+3` or match the examples.
3. **non-blocking** — Wording not fully designer-plain: "this design system or file set" (DAC004), "outside text or a comment" (DAC002), "override group" (DAC011), "explicit id". Consider "this design system or your files", "outside a quoted string or comment", "the name under `state saved`".
4. **non-blocking** — DAC013 also covers screen variant-of-variant (scope note). Message and code are named "Two-level extends"; either rename to "Extends chain too deep" or give variant-of-variant its own code so fixtures have one failing case each (AGENTS.md: every error code has a failing fixture).
5. **non-blocking** — No warning example exists, so the error/warning distinction is defined but untested by any case. Fine for now; reserve a code range (e.g. DAC1xx) for warnings so numbering does not collide later.
6. **non-blocking** — Hints for DAC006/DAC007/DAC008/DAC010 pick arbitrary replacements (`"Save"`, `md`, `Home`). `go Home` from screen Home is a odd suggestion; prefer "choose a screen that exists, e.g. Home" or drop the example. Catalog already says suggestions must exist; just keep it true for each.
7. **non-blocking** — Spec Q1 (commas) is resolved by RFC 0001 but still listed open in `docs/spec.md` section 13; lead should close it. errors.md line 3 ("spec questions remain") is fine as is.
