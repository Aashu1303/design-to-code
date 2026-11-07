# DES-36: Figma plugin scaffold

Linear: https://linear.app/design-to-code/issue/DES-36
Assignee: codex   Reviewer: claude
Branch: codex/DES-36   Worktree: ../design-to-code-codex-DES-36

## Goal
Scaffold `packages/figma-plugin`: a Figma plugin (Plugin API; the REST API can't create nodes) that loads an IR bundle and lists the screens to export. Build against the hand-written `fixtures/listing/ir/ListingDetail.ir.json`; the CLI's `dac export figma` comes later, so define the bundle format here.

## Read first
- AGENTS.md
- docs/plan.md (Figma export sections; R1: Figma is an output, no sync back)
- packages/compiler/src/ir/ (schema.ts, README.md, check.ts): import `ir` from `@dac/compiler`
- fixtures/listing/ir/ListingDetail.ir.json, fixtures/listing/ds/

## Allowed files
- packages/figma-plugin/** (replace the placeholder: manifest.json, plugin main code, UI html/ts, build script, README with local dev setup)
- pnpm-lock.yaml (dependency additions only; DES-23 also adds deps in parallel, the lead regenerates the lockfile at merge)
- .agents/handoff/DES-36.md (new)

## Acceptance criteria
- [ ] Bundle format defined as a Zod schema in the plugin package: `{ bundleVersion, ir (IR project), profiles, figmaKeys: component name -> Figma component key }` (plus anything else export needs; justify additions). A function builds a bundle from an IR project + key map, for the future CLI
- [ ] Plugin builds (`pnpm --filter @dac/figma-plugin build`, esbuild or similar) to a `dist/` that Figma desktop can load via `manifest.json`
- [ ] UI lets the user pick/paste a bundle file, validates it (bundle schema + `ir.checkProject`), shows errors readably, and lists screens with their targets/profiles
- [ ] Plugin code is split so the bundle/screen-list logic is pure and unit-tested with Vitest (no Figma runtime needed); a sample bundle fixture built from ListingDetail.ir.json is committed in the package
- [ ] README: how to load the plugin locally in Figma desktop, how to build, how to make a bundle
- [ ] `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` pass at the repo root (exclude `dist/` from lint/format if needed via the package, not root config; if root config must change, stop and ask)

## Out of scope
- Creating frames/nodes in Figma (later ticket), the CLI command, importing a Figma library.
- Changing the IR schema; list gaps under "Open questions".

## When done
Commit on your branch (if the sandbox blocks git, leave changes uncommitted and say so), write .agents/handoff/DES-36.md, report with `hc send`, and stop.
