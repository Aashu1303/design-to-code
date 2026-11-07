# DES-23: Preview renderer for layout primitives

Linear: https://linear.app/design-to-code/issue/DES-23
Assignee: claude   Reviewer: codex
Branch: claude/DES-23   Worktree: ../design-to-code-claude-DES-23

## Goal
Start `apps/preview`: a React + Vite app that loads an IR project and renders a screen. This ticket renders the layout primitives (`Stack`, `Row`, `List`, `Space`) as flexbox with token values as CSS variables. The compiler can't emit IR yet; build against the hand-written `fixtures/listing/ir/ListingDetail.ir.json` (AGENTS.md rule 4: read the IR, never source text).

## Read first
- AGENTS.md
- docs/spec.md v0.2: section 5 (layout primitives), 4, 8
- docs/plan.md (live preview section)
- packages/compiler/src/ir/ (schema.ts, README.md, check.ts, apply.ts): import `ir` from `@dac/compiler`; validate with `ir.checkProject` before rendering
- fixtures/listing/ir/ListingDetail.ir.json and fixtures/listing/ds/tokens/*.json (DTCG format)

## Allowed files
- apps/preview/** (replace the placeholder; add index.html, vite config, src/**)
- pnpm-lock.yaml (dependency additions only; DES-36 also adds deps in parallel, the lead regenerates the lockfile at merge)
- .agents/handoff/DES-23.md (new)

## Acceptance criteria
- [ ] `pnpm --filter @dac/preview dev` serves the app; it loads an IR file and lists its screens; picking one renders it
- [ ] `Stack`, `Row`, `List`, `Space` render as flexbox: direction, gap, padding, alignment, `width: fill`, `overflow: scroll` per spec 5
- [ ] Token refs (`{kind:'token', category, name}`) become `var(--dac-<category>-<name>)`; the theme is generated from the DTCG token files, so changing a token file re-themes with no code change (test this)
- [ ] Non-primitive DS components render as a labelled placeholder box with their children (real component rendering is a later ticket)
- [ ] Renders inside the selected profile's viewport size (from IR `profiles`)
- [ ] Tests with Vitest (+ jsdom or React Testing Library): a primitives-only screen renders the expected flex styles; token change changes CSS vars
- [ ] `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass at the repo root

## Out of scope
- DS component rendering, states/interactions, live reload from `.dac` files, editing.
- Changing the IR schema. If the preview needs data the IR lacks (e.g. resolved token values), keep it in the preview and list it under "Open questions".

## When done
Commit on your branch, write .agents/handoff/DES-23.md, report with `hc send`, and stop.
