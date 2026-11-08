# DES-28: Live preview: `dac preview` with hot reload

Linear: https://linear.app/design-to-code/issue/DES-28
Assignee: claude   Reviewer: codex
Branch: claude/DES-28   Worktree: ../design-to-code-claude-DES-28

## Goal
Edit a `.dac` file, save, and see the screen update in the browser. The preview stops reading hand-written IR and DTCG files: it compiles the project with `compile()` and reads token values from the IR token table (DES-17), with a light/dark switch.

## Read first
- AGENTS.md (rule 4: the preview reads the IR, never source text; compiling in the dev server and sending IR is fine)
- apps/preview/ (DES-23: App, Render, layout, tokens, sources) and its handoff .agents/handoff/DES-23.md
- packages/compiler/src/index.ts (`compile`), src/ir/README.md (token table, themes), packages/cli/src/ (commands map, check.ts file collection, bin)
- docs/decisions/0006 (native components stay labelled placeholders here; Figma images are DES-24)

## Allowed files
- apps/preview/**
- packages/cli/** (new `preview` command)
- pnpm-lock.yaml (only if a dependency is truly needed; say why)
- .agents/handoff/DES-28.md

Do not edit packages/compiler/**, packages/figma-plugin/** or fixtures/** (DES-43 runs in parallel and changes the sample DS).

## Acceptance criteria
- [ ] `pnpm exec dac preview [path]` starts the preview for a project folder (same file collection as `dac check`), prints the URL
- [ ] Watches `ds/` and `screens/`; on save recompiles and pushes the new IR to the browser (Vite dev server + HMR or a small websocket); edit-to-render under 500 ms on the sample project (test the compile+push path with a time budget)
- [ ] Keeps the current screen, state, device and theme across reloads
- [ ] Compile errors show as an overlay with file:line:col, code, message and hint, keeping the last good render; a broken save never blanks the preview
- [ ] Token CSS variables come from the IR token table, not DTCG files; light/dark switch; remove the preview's own DTCG parsing
- [ ] `pnpm --filter @dac/preview dev` still works for development
- [ ] Tests for the watcher/compile/push path, error overlay and theme switch; `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass

## Out of scope
- Figma images for native components (DES-24), states/navigation UI beyond keeping the selection (DES-26/27), device frames (DES-25).

## When done
Commit after each step, run package tests per step and full checks at the end, write .agents/handoff/DES-28.md, report with `hc send`, and stop.
