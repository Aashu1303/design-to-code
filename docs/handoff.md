# Handoff

The lead keeps this file current. Newest state at the top. Any agent starting work reads this first.

## Current state (2026-11-07)

- Phase 0 done. **Spec frozen at v0.2** (tag `spec-v0.2`). Human decision: no readability sessions before building; feedback comes from the public release (DES-8 rescoped). Language stays v0.x and unstable; later syntax changes should ship with a `dac fmt` migration.
- Error catalog v0.2 (DES-41): DAC001-DAC033, warnings DAC1xx (DAC100). Deferred: codes for `native` outside DS source and `screen X extends Y` without a dot.
- Editor tooling planned: DES-42 language server, DES-34 thin VS Code client. DES-13/14/16 criteria extended (partial AST, name ranges, comments, symbol index, warnings).
- **Wave 3 merged:** DES-11 lexer (Codex, Claude-reviewed) and DES-12 IR schema (Claude, Codex-reviewed). `@dac/compiler` exports `lex`, the diagnostic and range types, and `ir` (Zod schema, `checkProject`, `applyState`). Ranges everywhere count UTF-16 columns and offsets; diagnostic display `line:column` counts code points. A test keeps the lexer `SourceRange` equal to the IR `Span`.
- Lexer review items deferred to the parser: `Photo-1` lexes as UPPER plus NUMBER and reserved words inside profile names are accepted lexically (parser must reject); invalid-character run coalescing; shared frame rendering. See `.agents/handoff/DES-11.md`.
- Spec v0.2.1 (lead default, spec 13 items 20-21): slot children get a `children/` id segment; component-ref values use `#prop[n]`. The IR schema's id regex and `ListingDetail.ir.json` still need the `children/` segment: fold into DES-14.
- **Wave 4 (2026-11-08):** DES-13 parser (codex, hc `codex-des13`, branch `codex/DES-13`), DES-23 preview primitives (claude, `claude-des23`, `claude/DES-23`), DES-36 Figma plugin scaffold (codex, `codex-des36`, `codex/DES-36`). DES-23/36 build against the hand-written IR (Linear blocks them on DES-21; human approved starting early). Both may touch `pnpm-lock.yaml`: lead regenerates it at merge. Codex runs with `--approve-for-me --add-dir <repo>/.git` (human asked for auto mode).
- DES-36 merged: Figma plugin scaffold (bundle format + `buildBundle`, validating UI, plugin build in `packages/figma-plugin/dist/plugin/`). Needs a human smoke test in Figma desktop (README). Root now formats `.tsx/.mjs/.html` and allows the esbuild build script.
- DES-23 merged: `apps/preview` (React + Vite) renders IR layout primitives as flexbox, DTCG tokens → `--dac-*` CSS vars (re-themes on token file change), DS components as placeholders, profile viewport. `pnpm --filter @dac/preview dev`. Open: IR doesn't carry token values or a token file location (preview pairs by fixture folder): decide in DES-14/DES-17.
- DES-13 merged: `parse(source, file)` → `{ ast, diagnostics }` (exported with `ast` types). Recoverable, one diagnostic per line, exact name ranges, comments side list, linear time, bad-character runs coalesce into one DAC036. Open for DES-14 (see `.agents/handoff/DES-13.md`): multiple `use`, `on` in profiles/screen properties, `children:` as a property (DAC024), generic hints (R4), NBSP naming.
- DES-14 merged: `compile(files)` → `{ project?, diagnostics, symbols }` (`packages/compiler/src/lower/`, 9 modules). Resolves names across files, expands components and slots, assigns stable path/pinned ids (v0.2.1 `children/`, `#prop[n]`), lowers states and screen variants with re-materialized effects, emits a cross-file symbol index, output independent of file order, never throws. Catalog v0.3 adds DAC038-DAC050; every code has a fixture. ListingDetail compiles to exactly `fixtures/listing/ir/ListingDetail.ir.json`. Deferred (handoff N1-N4, non-blocking): token symbols keyed by leaf name, `children` prop shown on instances, lower/index.ts still a large closure.
- **Wave 5 (2026-11-08):** DES-14 lowering (codex gpt-6-luna, hc `codex-des14`, `codex/DES-14`), DES-15 formatter + `dac fmt` (claude sonnet, `claude-des15`, `claude/DES-15`). Token values in IR moved to DES-17.
- DES-15 merged: `format(source, file, options?)` (id first, `on` last, source order otherwise; `propertyOrder` hook for DS order later), comments kept, idempotent, round-trips. `pnpm exec dac fmt [--check] <paths|globs>` from the repo root (bin shim `packages/cli/bin/dac.mjs` loads sources through tsx).
- DES-16 merged: `pnpm exec dac check [path] [--json]` compiles `ds/` + `screens/` (fallback: all `.dac`/`.json`), prints catalog-format diagnostics, exit 0/1/2, warnings don't fail. `--json` shape documented in `packages/cli/README.md` (contract for DES-42/MCP). Listing checks in ~0.2s. No DAC1xx emitted by the compiler yet (DES-18).
- DES-17 merged: `packages/compiler/src/tokens/` loads DTCG files (groups, `$type` inheritance, aliases with cycle detection, DAC051 for bad token files, BOM-safe). Themes: light default, `*.dark.json` override files (inherit light `$type`). Bare names resolve by property category (top-level group = category); DAC007/DAC008. IR carries a resolved token table (canonical path, type, light/dark value), still IR 0.2. Symbols keyed by canonical path. Follow-ups: preview should read the IR token table instead of DTCG files; deferred N4/N5/N7/N8 in `.agents/handoff/DES-17.md`.
- DES-42 phase 1 merged: `packages/lsp` (`pnpm exec dac-lsp --stdio`): diagnostics as you type (<100 ms), definition/references/rename across files and screen variants (compiler-validated names, dry-run compile refuses breaking renames), semantic tokens, formatting, outline, quick fixes (DAC001/002/015 + Replace/Rename hints). Setup for VS Code (generic client) and Neovim in the README. Phase 2 (hover, completion, colour swatches) after DES-18/21. Compiler follow-up: primitives and owners in the symbol index (DES-42 handoff open questions 3-6).
- DES-43 merged: all 10 sample components are `native` (props/variants only). `fixtures/listing/ds/figma.json` maps component → Figma key, variant → variant properties, prop → component property (text/boolean/instance swap/variant); Zod schema + loader in `packages/compiler/src/figma/`, DAC052 for mapping errors; the plugin bundle's `figmaKeys` come from it (placeholder keys in the sample). Mapping component names are symbol references (rename-safe). Follow-ups: reject mapping entries for composed components; scope `figma.json` to the DS folder; field paths in DAC052 messages; variant/prop rename in the mapping.
- **RESUME HERE (lead ran out of usage, 2026-11-08):** wave 10 open, DES-38 MERGED (library instances; fonts loaded before text overrides; defaultVariant; library sizing kept unless IR fill/fixed; needs a real-Figma smoke run by the human; Linear comment + Done still to post). DES-32 (`claude-des32`, `../design-to-code-claude-DES-32`): Codex review `review-des32` running; check `## Review` in its handoff (also judge @dac/mcp → @dac/cli dependency). DES-26 (`opencode-des26`, GLM free model): building; Claude reviews next. DES-34 (`copilot-des34`): blocked on human approvals in its pane; human may want `--allow-all-tools`. New follow-up DES-44 (slot mapping for children in library instances). Main is ~50 commits ahead of origin, not pushed. Waiting on human: Notion PRD open questions.
- **Wave 10 in progress (2026-11-08):** DES-34 VS Code extension (copilot, `copilot-des34`, `copilot/DES-34`), DES-26 preview prototype interactions (opencode, `opencode-des26`, `opencode/DES-26`), DES-32 `dac diff`/`dac log` + MCP `get_history` (claude sonnet, `claude-des32`, `claude/DES-32`), DES-38 Figma library instances (codex gpt-6.1-sol, `codex-des38`, `codex/DES-38`).
- DES-31 merged: `diffProjects(before, after)` + `formatDiffText` in `packages/compiler/src/diff/` (JSON contract v1 documented there). Matches by stable id, minimal moves with destinations, parent wording ("added AttributeRow[Pets] in List[attributes]"), human values, variant/swap noise suppressed, inherited states marked, document order, element ids on records, token added/removed/changed per theme. Gaps: DS component changes print only "component changed Button" (say what changed: prop/default/variant) — fold into DES-32; no rename detection.
- **Wave 9 done (2026-11-08):** DES-29, DES-30, DES-31.
- DES-30 merged: MCP write tools `update_screen` (full source; may create screens and screen variants) and `apply_edit` (exact single match). Every write compiles the whole project with the change and formats it; any error returns diagnostics and leaves disk untouched. Atomic writes (`.<name>.dac-tmp-<uuid>`, stale cleanup), `.dac` under `screens/`/`ds/` only, no symlinks anywhere in the path, optional `expectedHash` against concurrent edits.
- DES-29 merged: `packages/mcp` (`dac-mcp [project]`, stdio) with read tools `list_components`, `get_component`, `list_screens`, `get_screen` (only the requested declaration + the components it uses; ListingDetail ~454 tokens), `list_tokens`, `validate` (CLI `--json` diagnostics, never writes). Confined to the project's real path (symlinks out are ignored/rejected). Setup for Claude Code and Claude Desktop in its README. Next: DES-30 write tools, `get_history` after DES-31/32.
- Product docs (human-requested, 2026-11-08) live in Notion: workspace "Design-as-Code (dac) workspace" https://app.notion.com/p/3c8116762b448074844ceb4e9722fc80 with PRD (MVP), Design Doc (MVP) and Future proposals. Awaiting human confirmation of the PRD's open questions.
- Wave 9 (2026-11-08): DES-31 codex, DES-29 and DES-30 claude. Human motive (2026-11-08): a master design that designers and AI ideate on and branch variants from; Figma designs are translated into an org repo in this language; preview is a bonus.
- DES-37 merged: `pnpm exec dac export figma [path] [-o file]` writes the plugin bundle (fails with diagnostics on compile errors). The plugin re-validates the bundle on the main thread and builds one auto layout frame per screen per target profile (safe areas, gap/padding/alignment/hug/fill/scroll/dividers matching the preview), binding Figma variables by token name with IR values as fallback; native components are labelled placeholder frames with plugin data (id, component, variant). Pure builder tested against a fake Figma API that models resize/sizing coupling. Not yet smoke-tested in real Figma desktop (human). Gaps: states not exported, prototype links (DES-39), library instances (DES-38).
- DES-28 merged: `pnpm exec dac preview [--port n] [path]` runs the preview app through Vite with a `dacLive` plugin (in `packages/cli/src/live.ts`) that watches `ds/` + `screens/`, compiles and pushes IR over HMR (save-to-update 47–144 ms); broken saves keep the last good IR with an error overlay; selection (screen/state/device/theme) in the URL hash; token CSS vars from the IR token table, light/dark switch; the browser no longer parses DTCG. Vite loads only for `preview`. Follow-ups: extract a preview-server package before distribution (CLI reaches into apps/preview by path), CSS for lab/oklch/hsl colors without hex, real websocket integration test.
- **Wave 7 done (2026-11-08):** DES-43 sample DS native + Figma mapping (codex gpt-6.1-sol, `codex-des43`, `codex/DES-43`), DES-28 `dac preview` live reload + IR tokens + dark theme (claude sonnet, `claude-des28`, `claude/DES-28`). Next: DES-37 (`dac export figma` + auto layout) after DES-43.
- **Decision 0006 (human, 2026-11-08):** the Figma library supplies component visuals. Library components are `native`; Figma keys live in a generated DS mapping file (no syntax change); composed components only for patterns not in Figma. Browser preview shows cached Figma renders of native components (DES-24 rewritten); Figma export with real instances is the exact view; code components later. New DES-43 (sample DS to native + mapping file); DES-22 and DES-37 (now includes `dac export figma`) updated.
- **Wave 6 done (2026-11-08):** DES-16 `dac check` (claude sonnet, `claude-des16`, `claude/DES-16`), DES-17 tokens (codex gpt-6.1-sol, `codex-des17`, `codex/DES-17`), DES-42 phase 1 LSP core (claude sonnet, `claude-des42`, `claude/DES-42`; phase 2 hover/completion/swatches after DES-17/18/21).
- **Wave 5 done.** Next: DES-16 `dac check`, DES-17 tokens (token values/location in IR), DES-18 component defs, DES-20 profiles, DES-42 LSP. Lesson: DES-14 was too big for one ticket and for gpt-6-luna; keep tickets to one subsystem.
- **Wave 4 done.** Was next: DES-14 lowering (fold in `children/` id segment, token source in IR), DES-15 formatter (needs DES-13 only), DES-42 LSP.
- Open: typed-slot subtype acceptance; DS format (tokens, enums, assets, native registry) is phase 2.
- Deferred non-blocking, DES-10 review: `engines.node` too strict, package `exports` point at `src`.
- Worker models (human, 2026-11-08): Claude workers/reviewers `claude --model sonnet`; Codex workers/reviewers `codex --no-daemon -m gpt-6.1-sol --approve-for-me --add-dir <repo>/.git` (switched from gpt-6-luna after DES-14).
- Team update (human, 2026-11-08): OpenCode retired (unreliable); its DES-26 work is reviewed and fixed by Claude. Antigravity (`agy --model gemini-4-argon-high -i "<task>"`) is the QA tester, not a builder: real-browser/terminal acceptance testing per ticket, reports in `.agents/qa/<ticket>.md` (see `.agents/qa/README.md`), never edits code.
- More worker agents (human, 2026-11-08): OpenCode (`opencode --prompt "<task>"`, v2.2.6) and GitHub Copilot CLI (`copilot --add-dir <repo>/.git -i "<task>"`, v1.0.107) may take worker tickets. Models seen: Copilot "Fusion" auto-picked GPT-5.6 Luna; OpenCode runs GLM-5.3-Flash Free (no provider connected). Started without auto-approve flags (`opencode --auto`, `copilot --allow-all-tools`) unless the human asks; Claude reviews their work.
- Tooling notes: Codex workers can't write git metadata from a worktree (sandbox); the lead commits for them after checking the diff. Workers' permission prompts need the human (the lead can't press keys in their panes). Machine Node is 26.12.0 vs `.nvmrc` 26.13.0.
- Linear: DES-5, 6, 7, 9, 10, 11, 12, 13, 14, 15, 16, 17, 23, 36, 41, 43, 28, 37, 29, 30, 31 Done; DES-42 phase 1 merged (ticket stays open for phase 2).

## First session (lead, run once)

1. Run `bash scripts/check-setup.sh` and fix anything marked MISSING.
2. Install the lead skill: `mkdir -p .claude/skills && cp -r .agents/skills/herdr-lead .claude/skills/`, then restart Claude Code so it loads.
3. Initialise git and push the scaffold (the GitHub repo `Aashu1303/design-to-code` is empty):
   ```
   git init -b main
   git remote add origin https://github.com/Aashu1303/design-to-code.git
   git add -A && git commit -m "Project scaffold: plan, decisions, agent protocol"
   ```
   Ask the human before `git push -u origin main`.
4. Check the Linear MCP is connected in Claude Code (`/mcp`). If not, ask the human to add it; until then, read tickets from the briefs in `.agents/tasks/`.
5. Start Wave 1 below.

## Work plan: Phase 0 → start of Phase 1

| Wave | Ticket | Who | Allowed files | Reviewer |
| --- | --- | --- | --- | --- |
| 1 | DES-5 Write language spec v0.1 | Claude worker | `docs/spec.md` | Codex |
| 1 | DES-10 Monorepo + CI | Codex | root config, `packages/*/package.json` + `src/index.ts` stubs, `apps/preview` stub, `.github/`, `fixtures/.gitkeep` | Claude |
| 2 | DES-6 Error message catalog | Codex | `docs/errors.md` | Claude |
| 2 | DES-7 Sample DS + listing flow | Claude worker | `fixtures/**/*.dac` | Codex |
| — | DES-8 Readability sessions | Human | notes in `docs/research/` | — |
| — | DES-9 Revise + freeze spec | Lead | `docs/spec.md`, `fixtures/` | Codex |

Wave 1 tickets don't share files, so they run in parallel. Wave 2 starts once DES-5 is merged. Briefs for DES-5, DES-6, DES-7 and DES-10 are in `.agents/tasks/`.

## Log

- 2026-11-08: Wave 3 merged (DES-11, DES-12). Lead reconciled range columns to UTF-16 and wired compiler exports.
- 2026-11-07: Spec frozen at v0.2 without readability sessions (human decision). DES-9 Done, DES-8 rescoped. Wave 3 started: DES-11 (Codex), DES-12 (Claude).
- 2026-11-07: Editor tooling planned: DES-42 language server (new), DES-34 now a thin VS Code client, DES-13/14/16 criteria extended for partial ASTs, name ranges, comments, symbol index, warnings.
- 2026-11-04: DES-41 merged (Codex, Claude-reviewed, 11 non-blocking fixes applied). DES-8 session kit written.
- 2026-11-02: RFC 0002 decided (decision 0005). Spec v0.2 + fixtures revised, Codex-reviewed.
- 2026-11-02: Wave 2 merged (DES-6, DES-7).
- 2026-11-02: Wave 1 merged. RFC 0001 (list commas) decided A.
- 2026-11-02: First session. Installed pnpm 12.16.1 and codex-cli 0.166.0 (were missing). Repo initialised and pushed.
- 2026-11-01: Scaffold created from the claude.ai planning conversation. See `docs/context.md`.
