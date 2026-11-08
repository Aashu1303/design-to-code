# DES-14: Lower AST to IR with stable element ids

Linear: https://linear.app/design-to-code/issue/DES-14
Assignee: codex   Reviewer: claude
Branch: codex/DES-14   Worktree: ../design-to-code-codex-DES-14

## Goal
Compile a project (all its `.dac` files) from the parser's AST (`parse()` in `packages/compiler/src/parser`) into the IR (`packages/compiler/src/ir`), with stable element ids, resolved states, source spans on everything, and a cross-file symbol index the language server (DES-42) will use. This is the compiler's critical path: preview, diff, MCP, Figma export and `dac check` all wait on it.

## Read first
- AGENTS.md
- docs/spec.md v0.2 + v0.2.1: sections 3-8 and 11 (compilation outline, validation order), 13 items 20-21 (slot-child `children/` ids, component-ref value ids `#prop[n]`)
- docs/errors.md (catalog; use catalog codes only; follow its "first failure per phase, no follow-on errors" rule)
- packages/compiler/src/ir/ (schema.ts, README.md, check.ts, apply.ts): the target. The IR is fully resolved
- packages/compiler/src/parser/ (ast.ts, index.ts) and .agents/handoff/DES-13.md ("Open questions": checks deferred to you)
- fixtures/listing/ (screens, ds/components, ds/profiles, ds/tokens) and fixtures/listing/ir/ListingDetail.ir.json (hand-written target)

## Allowed files
- packages/compiler/src/lower/** (new): lowering, id assignment, state resolution, symbol index, tests, snapshots
- packages/compiler/src/ir/schema.ts, ir/check.ts, ir/README.md and packages/compiler/schema/ir.schema.json (regenerate): only to add the v0.2.1 `children/` id segment and `#prop[n]` ids, and what lowering genuinely needs (justify each change in the handoff; keep `version: 0.2`)
- fixtures/listing/ir/ListingDetail.ir.json (update to v0.2.1 ids; make it match real compiler output where the hand-written file was wrong)
- packages/figma-plugin/fixtures/listing.bundle.json (regenerate only, via `pnpm --filter @dac/figma-plugin sample`)
- docs/errors.md: only to add new catalog entries DAC038+ (same format as existing entries, example + message + hint) for semantic errors no existing code covers (review B2)
- fixtures/errors/** (new fixtures for codes you emit; do not change existing parser fixtures)
- .agents/handoff/DES-14.md (new)

Do not edit packages/compiler/src/index.ts (lead wires exports), src/parser/**, src/lexer/**, src/format/** or packages/cli/** (DES-15 runs in parallel).

## Acceptance criteria
- [ ] `compile(files: {path, source}[])` (or similar) returns `{ project?: IR, diagnostics, symbols }`; parser diagnostics included; never throws
- [ ] Every fixtures/listing project lowers to IR that passes `ir.Project` (schema + `checkProject`)
- [ ] Path-based ids per spec 8 incl. v0.2.1; explicit `id:` pins override the path; inserting a sibling above a pinned element doesn't change its id (test); duplicate explicit ids are errors
- [ ] `state` blocks resolved against pinned ids into IR overrides + effects; unknown targets are errors
- [ ] Screen variants (`screen X.v extends`), component `extends`, slots and children lowered and resolved as the IR README requires
- [ ] Name resolution with catalog codes: unknown component/variant/screen/state/profile, duplicate declarations, `go`/`state` targets, plus the DES-13 deferrals (multiple `use`, `on` in profiles/screen properties, `children:` as a property). Validation order per spec 11
- [ ] Every IR element/declaration carries source file + range
- [ ] Symbol index across files: declaration and every use of each component, screen, profile, token, variant, state and explicit id, with exact name ranges (from the parser's name ranges). Enough for go-to-definition, find-references and rename
- [ ] Snapshot test per fixture's IR; the lowered ListingDetail matches the hand-written `ListingDetail.ir.json` (update the hand-written file where it was wrong, explain in handoff)
- [ ] Each new error code has a failing fixture
- [ ] Linear-ish time on a large generated project (test)
- [ ] `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass

## Out of scope (later tickets; leave a clean seam)
- Token value resolution from DTCG files and carrying token values / token file location in the IR: DES-17. Treat token refs by name; record unknown-token checking as a TODO seam
- Prop type checking, defaults and required props beyond what the IR schema forces: DES-18. Built-in profiles: DES-20. DS-rule checks: DES-21
- `dac check` CLI (DES-16), language server (DES-42)
If a later ticket's check is trivial once lowering exists, you may add it, but say so.

## When done
Commit on your branch, write .agents/handoff/DES-14.md, report with `hc send`, and stop.
