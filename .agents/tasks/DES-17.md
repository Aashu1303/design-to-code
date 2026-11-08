# DES-17: Design tokens: W3C format and resolution

Linear: https://linear.app/design-to-code/issue/DES-17
Assignee: codex   Reviewer: claude
Branch: codex/DES-17   Worktree: ../design-to-code-codex-DES-17

## Goal
Load the design system's DTCG (W3C Design Tokens) files, resolve bare token names in properties by category, and carry resolved token values in the IR so the preview, Figma export and MCP stop reading token files on their own (open question from DES-23 and DES-36).

## Read first
- AGENTS.md
- docs/spec.md v0.2: token references, value types (sections 4-5), section 13 open items
- docs/errors.md: DAC007 (raw value where a token is expected), DAC008 (unknown token), DAC100 (prop shadows token)
- packages/compiler/src/lower/ (README "deferred" notes: token symbols by leaf name, keywords indexed as tokens) and src/ir/ (schema.ts, README)
- fixtures/listing/ds/tokens/*.json, apps/preview/src/tokens.ts (how the preview converts DTCG today)
- W3C Design Tokens format: `$type`, `$value`, groups, aliases `{group.token}`

## Allowed files
- packages/compiler/src/tokens/** (new): DTCG loader, alias resolution, themes, tests
- packages/compiler/src/lower/** (token resolution, DAC007/DAC008, symbols keyed by canonical token path, no token uses for keyword/enum values)
- packages/compiler/src/ir/** and packages/compiler/schema/ir.schema.json (add resolved tokens to the IR; keep `version` at 0.2 unless the change is breaking, then 0.3 and say why)
- fixtures/listing/** (token files: add a dark theme and an alias; update IR snapshots/ListingDetail.ir.json as the schema requires)
- fixtures/errors/** (DAC007/DAC008 fixtures)
- packages/figma-plugin/fixtures/listing.bundle.json (regenerate only, via `pnpm --filter @dac/figma-plugin sample`)
- docs/errors.md (only if a token error needs a new code or a corrected example)
- .agents/handoff/DES-17.md (new)

Do not edit packages/cli/** (DES-16 runs in parallel) or apps/preview/** (switching the preview to IR tokens is a follow-up; note it).

## Acceptance criteria
- [ ] DTCG loader: groups, `$type` inheritance, aliases (incl. chains; cycles are a diagnostic), color/dimension/typography/number values; malformed token files give diagnostics with file ranges, never throws
- [ ] Bare token names in properties (`padding: md`) resolve by the property's category; resolution is explicit about which category each property type uses
- [ ] Unknown token → DAC008; raw value where a token is expected (`padding: 16`) → DAC007; each with a fixture
- [ ] Themes: light (default) and dark. Pick the smallest DTCG-compatible convention (e.g. `$extensions` mode values or `*.dark.json` override files), document it in the IR README, and resolve every token per theme
- [ ] IR carries a resolved token table (canonical path, type, per-theme value) and token refs in elements point into it; ListingDetail and all listing snapshots updated; `ir.Project` validates it
- [ ] Symbol index: tokens keyed by canonical path (`spacing.md`), declaration ranges exact in the JSON file, uses only for real token references (fixes DES-14 N1/N2)
- [ ] `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass

## Out of scope
- Preview switch to IR tokens, DS-rule enforcement (DES-21), component prop types beyond what token resolution needs (DES-18), Figma variable import (DES-22).

## When done
Run compiler tests per step and the full checks at the end. Commit after each step, write .agents/handoff/DES-17.md, report with `hc send`, and stop.
