<div align="center">

# Design-as-Code (`dac`)

**A version-controlled master design language for product teams and AI.**

Write screens using strictly your team's design system. Compile to an interactive browser preview, real Figma library frames with prototype flows, semantic Git diffs, and an AI-ready MCP server.

[![Spec](https://img.shields.io/badge/spec-v0.3.0-blue.svg)](docs/spec.md)
[![Errors](https://img.shields.io/badge/diagnostics-DAC001--DAC062-informational.svg)](docs/errors.md)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6.svg)](tsconfig.json)
[![pnpm](https://img.shields.io/badge/pnpm-12.16.1-F69220.svg)](package.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

[Quick Start](#-quick-start) · [How It Works](#-how-it-works) · [Language Guide](#-language-overview) · [CLI Reference](#-cli-reference) · [AI & MCP](#-ai-integration-mcp) · [Figma Export](#-figma-export) · [Editor Support](#-editor-support)

</div>

---

## Why Design-as-Code?

1. **Master designs never go stale.** Master designs live as plain-text `.dac` files in Git right next to product code—evolving through branches, pull requests, and reviewed commits rather than drifting in isolated canvases.
2. **AI works on design cheaply and safely.** Instead of pulling megabytes of noisy canvas JSON, AI agents query a compact screen declaration (~450 tokens) via MCP. Every AI edit is compiled and validated before touching disk—making it impossible to hallucinate components, props, or raw values outside your design system.
3. **True semantic design history.** `dac diff` and `dac log` compare compiled Intermediate Representations (IR) by stable element IDs, summarizing changes as design intent (`+ added HostCard after List[attributes]`, `~ AttributeRow[Bedrooms].value: "2" → "3"`) instead of raw line diffs or timestamped snapshots.
4. **Figma is a first-class compile target, not a bottleneck.** Your published Figma library remains the visual source of truth. `dac` maps `native` components to real Figma library keys, slots, variants, variables, and prototype reactions—exporting whole flows in seconds.

---

## Core Design Principles

- **No logic in the language, ever.** No loops, conditionals, variables, expressions, or data binding. Interactions only transition between screens and named states (`go`, `back`, `state`, `as sheet|modal`).
- **Nothing outside the design system compiles.** Every element in a screen must be a declared Design System component or one of four layout primitives (`Stack`, `Row`, `List`, `Space`). Raw hex colors, arbitrary pixel spacings, and unknown props fail with actionable line-level diagnostics.
- **Readable by humans, surgical for AI.** 2-space indentation, named properties only, one fact per line, and properties before children. Every property change is a clean single-line diff.
- **The JSON IR is the contract.** The compiler lowers `.dac` source and W3C Design Tokens into a single validated JSON Intermediate Representation. The preview app, diff engine, Figma exporter, LSP, and MCP server consume only the IR—never raw source text.

---

## How It Works

```mermaid
flowchart TB
    subgraph Source["Project Repository (Git)"]
        DS["ds/<br/>Tokens (W3C DTCG)<br/>Components (.dac)<br/>Registries (enums, assets)<br/>Figma Mapping (figma.json)"]
        SCREENS["screens/<br/>Screens & Variants (.dac)<br/>Named States & Flows"]
    end

    subgraph Compiler["@dac/compiler"]
        LEX["Indentation Lexer &<br/>Recoverable Parser"]
        VAL["Cross-File Validator,<br/>Token & Registry Resolver"]
        IR[["Resolved JSON IR +<br/>Symbol Index + Diagnostics"]]
        LEX --> VAL --> IR
    end

    DS --> Compiler
    SCREENS --> Compiler

    IR --> PREVIEW["<b>Live Preview</b><br/>React + Vite HMR<br/>Interactive Prototype<br/>Visual Git Diff View"]
    IR --> FIGMA["<b>Figma Plugin</b><br/>Library Instances & Slots<br/>Bound Variables<br/>Prototype Flow Links"]
    IR --> DIFF["<b>Semantic History</b><br/>dac diff & dac log<br/>Element-ID Tracking"]
    IR --> MCP["<b>MCP Server</b><br/>Read Context & History<br/>Validated Atomic Writes"]
    IR --> LSP["<b>Language Server</b><br/>VS Code, Cursor, Zed, Neovim<br/>Hover, Autocomplete, Rename"]
```

### The Compilation Pipeline

1. **Lexing & Recoverable Parsing (`packages/compiler/src/lexer.ts`, `parser.ts`)**
   A hand-written indentation-aware lexer emits `INDENT`/`DEDENT` tokens (strictly 2 spaces per level) and feeds a linear-time recursive-descent parser. Even half-typed files produce a partial AST and exact UTF-16 source spans so editor tooling stays responsive while typing.
2. **Token & Registry Resolution (`packages/compiler/src/tokens/`, `registries/`)**
   Loads W3C Design Tokens (`*.tokens.json` and `*.dark.json` theme overrides), resolving aliases, `$type` inheritance, and category scoping (`spacing`, `color`, `radius`, `typography`). Validates optional `ds/enums.json` and `ds/assets.json` registries, plus `ds/figma.json` library mappings.
3. **Lowering & Validation (`packages/compiler/src/lower/`)**
   Resolves cross-file symbols, checks `use <ds>@<version>` pins, expands composed components and `Slot` children, validates `native` component `parts` and variant overrides, assigns deterministic path-based and pinned element IDs, and lowers screen `state` blocks and screen variants (`screen X.v extends X`).
4. **Diagnostic Reporting (`docs/errors.md`)**
   Any violation emits structured diagnostics (`DAC001`–`DAC062`, warnings `DAC100`) with source frames, hints, and edit-distance `"Did you mean ...?"` suggestions that power LSP quick fixes.

---

## Language Overview

A `.dac` project has two directories: `ds/` (your design system) and `screens/` (your product flows).

### 1. Defining the Design System (`ds/`)

Components can be **`native`** (backed directly by a published Figma library component) or **composed** from layout primitives and other DS components:

```yaml
use acme-ds@3.2

# Native component backed by a Figma library component with actionable parts
component AppBottomBar native
  props
    selected: TabId
  parts
    pantry
    bills
    balances

# Native container with a typed child Slot
component NavBar native
  props
    title: Text
    leading: Leading = none
    children: Slot<IconButton>

# Composed component built from primitives and DS tokens
component AttributeRow
  props
    icon: Icon
    label: Text
    value: Text
    badge: Text = none
  Row
    justify: between
    padding: xs
    Label
      icon: icon
      text: label
      tone: secondary
    Text.body
      text: value
```

Device targets are declared as **profiles** (with built-in defaults for `ios/iphone-15`, `android/compact`, and `web/desktop`):

```yaml
profile ios/iphone-15
  platform: ios
  viewport: 393x852
  density: 3
  safeArea
    top: 59
    bottom: 34
```

### 2. Authoring Screens & Flows (`screens/`)

Screens assemble DS components inside layout primitives (`Stack`, `Row`, `List`, `Space`), wire prototype navigation (`on tap`, `on longpress`), and define named states (`state <name>`):

```yaml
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

    ImagePager
      images: [photo-1, photo-2, photo-3]
      ratio: 16:9
      scroll: horizontal
      snap: true

    Text.title
      text: "₹28,000 / month"

    List
      id: attributes
      gap: md
      divider: true
      overflow: scroll
      empty: EmptyState.noAttributes
      AttributeRow
        icon: bed
        label: "Bedrooms"
        value: "2"
      AttributeRow
        icon: area
        label: "Area"
        value: "950 sq ft"
        badge: "New"

    HostCard
      name: "Meera Rao"
      since: "Host since 2021"

    Button.primary
      label: "Contact owner"
      width: fill
      on tap: go ContactSheet as sheet

  state saved
    save
      icon: heart-filled
      on tap: state default
```

Need to explore an alternative layout or empty state? Branch a **screen variant** in a few lines:

```yaml
use acme-ds@3.2

screen ListingDetail.empty extends ListingDetail
  attributes
    children: none
```

---

## Quick Start

### Prerequisites

- **Node.js** `26.13.x` (see [`.nvmrc`](.nvmrc))
- **pnpm** `12.16.1` (pinned in [`package.json`](package.json))

### Install & Try the Sample Project

The repository includes a complete multi-platform sample project in [`fixtures/listing`](fixtures/listing) (`ios/iphone-15`, `android/compact`, `web/desktop`).

```sh
# 1. Install dependencies
pnpm install

# 2. Typecheck and validate the sample project
pnpm exec dac check fixtures/listing

# 3. Format .dac files canonically
pnpm exec dac fmt fixtures/listing

# 4. Launch the live interactive preview with hot reload
pnpm exec dac preview fixtures/listing

# 5. Inspect semantic design diffs and screen history over Git
pnpm exec dac diff fixtures/listing
pnpm exec dac log ListingDetail fixtures/listing

# 6. Export a validated Figma bundle and forecast fidelity report
pnpm exec dac export figma fixtures/listing -o listing.bundle.json
```

---

## CLI Reference

Run commands from the repository root via `pnpm exec dac <command>` (or `dac <command>` when installed globally):

| Command                                      | Description                                                                                                                              |
| :------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------- |
| `dac check [path] [--json]`                  | Compiles `ds/` and `screens/`, reporting errors (`DAC001`–`DAC062`) and warnings (`DAC100`). Exits `0` on clean/warnings, `1` on errors. |
| `dac fmt [--check] <paths...>`               | Formats `.dac` files in place (`id` first, `on` actions last, 2-space indent, preserved comments). `--check` exits `1` if unformatted.   |
| `dac preview [--port n] [path]`              | Starts the Vite-powered live preview server, recompiling on save in ~50ms over WebSockets.                                               |
| `dac diff [revA [revB]] [path] [--json]`     | Computes a semantic design diff between Git revisions or the working tree without checking out files.                                    |
| `dac log <Screen> [path] [-n N] [--json]`    | Lists Git commits whose compiled IR semantically altered `<Screen>` (including upstream DS changes that affect it).                      |
| `dac export figma [path] [-o file] [--json]` | Compiles the project into a Figma plugin bundle (`figma.bundle.json`) and prints a library-instance **forecast fidelity report**.        |

See [`packages/cli/README.md`](packages/cli/README.md) for JSON output schemas and exit code contracts.

---

## Live Preview & Visual Diff

Running `dac preview <project>` opens an interactive workbench in your browser:

- **Instant Hot Reload:** Saving any `.dac` or token `.json` file pushes the updated IR over HMR in ~50–140ms while preserving your current screen, state, device, and theme in the URL hash. Broken saves display a diagnostic overlay while keeping the last valid render intact.
- **Clickable Prototype:** Test `on tap` and `on longpress` flows (`go <Screen>`, `as sheet`, `as modal`, `back`, `state <name>`, and interactive component `parts`) with full browser back/forward history.
- **Multi-Device & Theme Switcher:** View screens inside iPhone, Android, or Desktop Web chrome—or switch to **All Devices** to compare responsive layouts side by side in Light or Dark mode.
- **Visual Git History & Diff:** Browse commit history per screen and inspect **Before / After** frames side by side with color-coded highlights for added, removed, changed, and moved elements.

---

## AI Integration (MCP)

`@dac/mcp` provides a stdio [Model Context Protocol](https://modelcontextprotocol.io) server that gives AI coding assistants (Claude Code, Claude Desktop, Cursor) surgical read/write access to your design project.

### Connect to Claude Code

```sh
claude mcp add dac -- pnpm --dir /path/to/design-to-code exec dac-mcp /path/to/your/project
```

### Connect to Claude Desktop (`claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "dac": {
      "command": "node",
      "args": [
        "/path/to/design-to-code/packages/mcp/bin/dac-mcp.mjs",
        "/path/to/your/project"
      ]
    }
  }
}
```

### Available MCP Tools

| Tool              | Kind  | What it does                                                                                                                                         |
| :---------------- | :---- | :--------------------------------------------------------------------------------------------------------------------------------------------------- |
| `list_components` | Read  | Lists every DS component (`native`/`composed`), its variants, and a one-line props summary.                                                          |
| `get_component`   | Read  | Returns full prop types, defaults, variants, slots, parts, and Figma mapping metadata for one component.                                             |
| `list_screens`    | Read  | Lists all screens, their target profiles, named states, and variants.                                                                                |
| `get_screen`      | Read  | Returns the formatted source of a single screen **plus only the components it uses** (~450 tokens).                                                  |
| `list_tokens`     | Read  | Lists resolved W3C design tokens by category with `{ light, dark }` values.                                                                          |
| `get_history`     | Read  | Returns semantic Git commit history for a specific screen or variant.                                                                                |
| `validate`        | Check | Dry-runs the compiler on proposed `.dac` or `.json` content and returns structured diagnostics without writing.                                      |
| `update_screen`   | Write | Creates or replaces a `.dac` file—**atomically compiled and formatted first**. Rejects and leaves disk untouched on any compile error.               |
| `apply_edit`      | Write | Replaces an exact block in an existing `.dac` file, guarded by full-project compilation, formatting, and optional `expectedHash` concurrency checks. |

See [`packages/mcp/README.md`](packages/mcp/README.md) for details.

---

## Figma Export

The Figma exporter turns your compiled IR into real Figma auto-layout frames built from your team's published component library.

1. **Build the plugin:**
   ```sh
   pnpm --filter @dac/figma-plugin build
   ```
2. **Import into Figma Desktop:**
   Open Figma → **Plugins → Development → Import plugin from manifest…** → select `packages/figma-plugin/dist/plugin/manifest.json`.
3. **Export your project bundle:**
   ```sh
   pnpm exec dac export figma fixtures/listing -o listing.bundle.json
   ```
4. **Build screens or whole flows:**
   Load `listing.bundle.json` in the plugin and choose **Build selected screens** or **Export whole flow with prototype links**.

### Key Capabilities

- **Real Library Instances & Slots:** Imports published components and component sets by key from `ds/figma.json`, applies variant combinations, text/boolean/instance-swap properties, nested exposed instance overrides (`path`), and populates native Figma `SLOT` layers (`children`).
- **Variable Binding:** Binds spacing, radius, dimension, and color tokens directly to local Figma Variables (`spacing/md`, `color/background`) with automatic IR light-value fallbacks.
- **Whole-Flow Prototype Links & In-Place Re-export:** Arranges every screen, variant, and state in breadth-first navigation order per profile, wiring `ON_CLICK` / `ON_PRESS` reactions (`NAVIGATE`, `OVERLAY`, `BACK`, including nested component `parts`). Re-exporting hashes each frame's dependencies and updates only changed frames in place.
- **Fidelity Reports:** Both the CLI (`forecast`) and plugin (`actual`) report library-instance share against the **90% target**, breaking down unmapped blocking elements vs. non-blocking property gaps by `file:line`.

See [`packages/figma-plugin/README.md`](packages/figma-plugin/README.md) for library mapping instructions.

---

## Editor Support

Write `.dac` files with sub-100ms live diagnostics, hover documentation, context-aware Design System autocomplete, inline colour swatches, go-to-definition, cross-file rename, quick fixes, and format-on-save:

- **VS Code & Cursor (`packages/vscode`):**
  ```sh
  pnpm --filter @dac/vscode package
  cursor --install-extension packages/vscode/dac-vscode-0.1.0.vsix
  ```
  Bundles `dac-lsp` and JSON schemas for `ds/figma.json`, `ds/enums.json`, and `ds/assets.json`. See [`packages/vscode/README.md`](packages/vscode/README.md).
- **Zed (`packages/zed` & `packages/tree-sitter-dac`):**
  Includes a custom Tree-sitter grammar with an indentation scanner and WASM extension. In Zed, run **Extensions → Install Dev Extension** and select `packages/zed`. See [`packages/zed/README.md`](packages/zed/README.md).
- **Neovim & Other Editors (`packages/lsp`):**
  Point any LSP client at `pnpm exec dac-lsp --stdio`. See [`packages/lsp/README.md`](packages/lsp/README.md) for ready-to-use Neovim 0.11+ configuration.

---

## Monorepo Architecture

```text
design-to-code/
├── apps/
│   └── preview/              # @dac/preview — React + Vite live preview, prototype runner & visual diff UI
├── packages/
│   ├── compiler/             # @dac/compiler — Lexer, parser, token/registry loader, lowerer, formatter, diff, IR
│   ├── cli/                  # @dac/cli — `dac` command-line interface (check, fmt, preview, diff, log, export)
│   ├── figma-plugin/         # @dac/figma-plugin — Figma desktop plugin & bundle builder
│   ├── history/              # @dac/history — Git object-store revision loader & tree-cached semantic history
│   ├── lsp/                  # @dac/lsp — Language Server Protocol implementation (`dac-lsp`)
│   ├── mcp/                  # @dac/mcp — Model Context Protocol server for AI agents (`dac-mcp`)
│   ├── vscode/               # @dac/vscode — VS Code & Cursor extension bundling LSP + JSON schemas
│   ├── zed/                  # Design-as-Code extension for Zed (Rust / WASM)
│   ├── tree-sitter-dac/      # Tree-sitter grammar and C indentation scanner for .dac
│   └── evals/                # @dac/evals — Automated benchmark suite for evaluating AI edits via MCP
├── fixtures/
│   └── listing/              # Canonical multi-platform real-estate listing sample & compiler test fixtures
└── docs/
    ├── plan.md               # Product thesis, requirements, and phased roadmap
    ├── spec.md               # Formal language specification (v0.3.0)
    ├── errors.md             # Diagnostic catalog (DAC001–DAC062, DAC100)
    ├── decisions/            # Architecture Decision Records (ADRs 0001–0007)
    ├── releasing.md          # Independent component release workflows
    └── handoff.md            # Live engineering log and current project state
```

---

## Development & Testing

```sh
pnpm test          # Run Vitest suite across all workspace packages
pnpm lint          # Run ESLint with zero warnings allowed
pnpm typecheck     # Run TypeScript project-references build check (tsc -b)
pnpm format:check  # Verify Prettier formatting across the repo
pnpm format        # Format repository files with Prettier
```

### Component Releases

Each distributable (`vscode`, `figma-plugin`, `zed`, `cli`) has an independent version stream and release pipeline:

- [VS Code / Cursor extension](https://github.com/Aashu1303/design-to-code/releases?q=vscode-v) (`vscode-v*`)
- [Figma plugin](https://github.com/Aashu1303/design-to-code/releases?q=figma-plugin-v) (`figma-plugin-v*`)
- [Zed extension](https://github.com/Aashu1303/design-to-code/releases?q=zed-v) (`zed-v*`)
- [CLI, LSP & MCP tarball](https://github.com/Aashu1303/design-to-code/releases?q=cli-v) (`cli-v*`)

See [`docs/releasing.md`](docs/releasing.md) for packaging and release instructions.

---

## Documentation

- [**Product & Build Plan**](docs/plan.md) — Problem statement, thesis, MVP scope, and phase breakdown.
- [**Language Specification (v0.3.0)**](docs/spec.md) — Complete lexical, grammatical, and semantic rules.
- [**Error Message Catalog**](docs/errors.md) — Every compiler diagnostic code (`DAC001`–`DAC062`, `DAC100`) with examples and hints.
- [**Architecture Decisions**](docs/decisions/) — Why the language is the source of truth, why logic is banned, and how native parts and multi-agent workflows operate.
- [**Agent Workflow (`AGENTS.md`)**](AGENTS.md) — Conventions and multi-agent coordination rules used to build this repository.
