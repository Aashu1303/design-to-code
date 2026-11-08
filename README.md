# design-to-code (`dac`)

A version-controlled **master design** for your product, written in a small, readable language that only references your team's Figma design system. Designers and AI explore, branch and evolve it like code; git gives it history and review; Figma and a live browser preview show it.

```
use acme-ds@3.2

screen ListingDetail
  targets: [ios/iphone-15, android/compact, web/desktop]

  Stack
    gap: md
    padding: md
    width: fill

    NavBar
      title: "Listing"
      leading: back
      IconButton
        id: save
        icon: heart
        on tap: state saved

    Text.title
      text: "₹28,000 / month"

    Button.primary
      label: "Contact owner"
      width: fill
      on tap: go ContactSheet as sheet

  state saved
    save
      icon: heart-filled
```

## Why

- **The design stays current.** The master design lives in git next to the product and changes through reviewed commits.
- **Real history.** `dac diff` and `dac log` describe changes as design changes ("Added AttributeRow[Pets] in List[attributes]"), not pixel or text diffs.
- **AI can work on it safely.** An MCP server gives AI exact, small context and only saves edits that compile, so it can't invent components outside the design system.
- **Figma stays the visual source.** Library components are referenced, never redrawn; export builds frames from your real Figma components.

## Principles

- **No logic, ever:** no loops, conditionals, variables or data binding. Interactions only move between screens and states (`go`, `back`, `state`, `as sheet|modal`).
- **Nothing outside the design system compiles.** Every element is a DS component or a layout primitive (`Stack`, `Row`, `List`, `Space`).
- **Named properties, 2-space indentation, properties before children.**
- **The compiled JSON (IR) is the contract** that the preview, diff, AI tools and Figma export read.

## Quick start

Requires the Node version in `.nvmrc` and the pnpm version pinned in `package.json`.

```sh
pnpm install

pnpm exec dac check fixtures/listing            # compile and report errors (--json for tools)
pnpm exec dac fmt fixtures/listing              # canonical formatting (--check for CI)
pnpm exec dac preview fixtures/listing          # live preview with hot reload
pnpm exec dac diff [rev [rev]] fixtures/listing # design changes between git revisions
pnpm exec dac log ListingDetail fixtures/listing
pnpm exec dac export figma fixtures/listing -o listing.bundle.json
```

A project is a folder with `ds/` (tokens, components, profiles, Figma mapping) and `screens/`. `fixtures/listing/` is a complete sample.

## What's in the box

| Part | What it does | Where |
| --- | --- | --- |
| Language + compiler | Lexer, recoverable parser, compiler to a fully resolved IR, 52 catalog error codes with hints, stable element ids, symbol index | `packages/compiler`, `docs/spec.md`, `docs/errors.md` |
| Design system | W3C design tokens (light + dark), `native` components mapped to Figma via `ds/figma.json`, device profiles | `fixtures/listing/ds` |
| CLI | `dac check`, `fmt`, `preview`, `diff`, `log`, `export figma` | `packages/cli` |
| Live preview | React + Vite; hot reload, clickable prototype (go/back/sheet/modal/states), state picker, device frames, all devices side by side, light/dark | `apps/preview` |
| Figma plugin | Loads an exported bundle and builds auto layout frames from real library instances, bound to Figma variables | `packages/figma-plugin` |
| AI (MCP server) | Read tools (components, screens, tokens, history) and write tools that validate before saving | `packages/mcp` |
| History | Semantic diff engine over git | `packages/compiler/src/diff`, `packages/history` |
| Editor support | Language server (errors as you type, go to definition, rename, formatting) and a VS Code / Cursor extension | `packages/lsp`, `packages/vscode` |

## Use it with AI

```sh
claude mcp add dac -- pnpm --dir /path/to/design-to-code exec dac-mcp /path/to/your/project
```

Then ask, for example: "Create a variant of ListingDetail with the host card above the photos." Every write is compiled and formatted first; anything that doesn't compile is rejected with the error codes. See `packages/mcp/README.md`.

## Editor

- **VS Code / Cursor:** `pnpm --filter @dac/vscode package`, then install the `.vsix` (see `packages/vscode/README.md`).
- **Zed:** Extensions → Install Dev Extension → `packages/zed` (see `packages/zed/README.md`).
- **Neovim and other editors:** run `pnpm exec dac-lsp --stdio` as a language server (see `packages/lsp/README.md`).

## Figma

1. `pnpm --filter @dac/figma-plugin build`
2. In Figma desktop: Plugins → Development → Import plugin from manifest → `packages/figma-plugin/dist/plugin/manifest.json`
3. `pnpm exec dac export figma <project> -o bundle.json`, then load the bundle in the plugin.

Exports use your library components by the keys in `ds/figma.json`; anything unmapped becomes a marked placeholder. See `packages/figma-plugin/README.md`.

## Status

The language is v0.x and will change from public feedback (changes ship with `dac fmt` migrations). Working today: compiler, CLI, preview, language server, VS Code extension, MCP tools, semantic history, Figma export with library instances. In progress or planned: importing a design system from a Figma library, Figma images for components in the preview, whole-flow export with prototype links, and an AI edit eval set. See `docs/handoff.md` and the Linear project.

## Docs

- `docs/plan.md`: product and build plan
- `docs/spec.md`: language specification
- `docs/errors.md`: error catalog
- `docs/decisions/`: settled decisions
- `docs/handoff.md`: current state and next work
- `AGENTS.md`: how humans and agents work on this repo

## Development

```sh
pnpm test
pnpm lint
pnpm typecheck
pnpm format:check
```

## Install

Download the component you need from its release stream:

- [VS Code / Cursor extension](https://github.com/Aashu1303/design-to-code/releases?q=vscode-v): install the VSIX.
- [Figma plugin](https://github.com/Aashu1303/design-to-code/releases?q=figma-plugin-v): unzip and import the manifest in Figma desktop.
- [Zed extension](https://github.com/Aashu1303/design-to-code/releases?q=zed-v): extract and Install Dev Extension.
- [CLI, language server and MCP server](https://github.com/Aashu1303/design-to-code/releases?q=cli-v): `npm i -g ./dac-cli-<version>.tgz` (Node 26.13.x).

See [releasing](docs/releasing.md) for builds and an optional public release repository.
