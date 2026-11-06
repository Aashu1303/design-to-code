# Design-as-Code: Product & Build Plan

Source of truth for this plan is the Claude doc: https://claude.ai/artifact/Fg6py33s1YxLr9xLDy2YG7 (exported 2026-11-01). If you change direction, update both.

## 1. Problem

- **Master designs go stale.** Teams ship faster than anyone updates Figma, so the "source of truth" drifts from production within weeks.
- **AI can't work with design cheaply.** To make one change, an agent has to pull whole Figma files, the full design system and every component, most of which is irrelevant noise.
- **Design has no real history.** Figma version history is timestamped snapshots, not meaningful changes with intent ("added error state to login").
- **Design→code mapping is manual.** Components in Figma and components in code are linked by convention, not by a system.

## 2. Thesis

A small, readable design language becomes the source of truth for product design. Designers and AI write screens in it using only the team's design system, and it compiles to a live preview, Figma frames and, later, code.

1. **AI-native**: a whole screen is a short text file, so an agent gets full context cheaply.
2. **Design-system-enforced**: every element is a DS component or a layout primitive; anything else fails to compile.
3. **Versioned like code**: plain text in git, so history, branches, review and diffs come for free.
4. **No logic**: components, variants, states and navigation only. It's a design language, not a UI framework.

Long-term: shipped code feeds back into the master design through reviewable auto-PRs, so it never goes stale.

## 3. Requirements

Three requirements shape every decision: the language is the source of truth, screens target device profiles, and the design system is the backbone.

### R1. The language is the source of truth; Figma is an output

- Designers and AI author screens in the language, and a live preview renders every change instantly.
- Most designers won't type syntax. They prompt AI and work through the preview; the text is there to review and fix by hand.
- Figma is a compile target. Teams that want to annotate, present or tweak visually get real Figma frames built from their own library.
- Edits made in Figma don't sync back in the MVP.

### R2. Device targets are platform profiles

- A profile holds viewport size, safe areas, pixel density and platform conventions (iOS, Android, web).
- Built-in defaults ship first. Later, anyone can publish and install profile packages, like npm.
- Screens declare layout constraints and a list of targets, not fixed sizes, so one screen covers many devices without copies.

### R3. The design system is the backbone

- Three layers: tokens (W3C Design Tokens format) → components (props, variants, slots) → patterns.
- The DS is versioned. Screens pin a version (`acme-ds@3.2`), and a DS bump lists exactly which screens are affected.
- Import comes before authoring: pull an existing Figma library first, Storybook later. Teams won't redefine their DS from scratch.
- Screens hold only references and overrides, never copies of DS data.

## 4. MVP

The MVP lets a designer, working with AI, build one real flow (about 5 screens) in the language from their own design system, preview it live on 3 devices, export it to Figma, and see a readable history of every change. It takes about 15 weeks part-time (phases 0–5).

### Scope

| Area | In the MVP | Later |
| --- | --- | --- |
| Language | Parser, validator and formatter for the spec in section 6 | `extends` beyond one level, editors beyond VS Code |
| Design system | Tokens + ~15 components written in the language; bootstrap import from a Figma library | Storybook import, multiple brands, DS upgrade tool |
| Screens | One real flow, ~5 screens, with states and navigation | Whole apps |
| Device profiles | 3 built-in: iPhone, compact Android, desktop web | Published profile packages |
| Preview | Web app: live render, device switcher, clickable prototype | Comments, sharing |
| History | git + semantic diff and a visual before/after view | Branch/merge UI, conflict resolution |
| AI | MCP server: read the DS, read and write screens, validate | Generating whole flows from a brief |
| Figma | One-way export to frames using the team's library | Figma → language sync |
| Code | None | DS → code mapping, code → master auto-PR |

### Deliverables

One TypeScript monorepo (`dac` is a placeholder name):

- `packages/compiler`: parser, validator and formatter; outputs a JSON IR
- `packages/cli`: `dac check`, `dac fmt`, `dac diff`, `dac import-ds`, `dac export figma`
- `apps/preview`: React renderer, device switcher, clickable prototype, diff view
- `packages/figma-plugin`: builds frames from the IR with the team's library
- `packages/mcp`: MCP server so Claude or Cursor can read and edit screens
- `packages/lsp`: language server for any editor: diagnostics, go-to-definition and references across files, rename, hover, autocomplete, semantic highlighting, formatting (DES-42)
- `packages/vscode`: thin VS Code client for the language server

### The demo that defines done

1. A designer asks Claude to "add a host card under the attributes" on the listing screen.
2. Claude edits the file through the MCP server using the right DS component, and the compiler accepts it.
3. The preview updates on all 3 profiles, and tapping "Contact owner" opens the contact sheet.
4. `dac diff` shows one readable change, and the export lands in Figma as frames built from the team's library.

### Success targets

- A designer new to the language reads a screen file and correctly describes the screen.
- AI edits compile and match the request in at least 4 of 5 runs.
- At least 90% of exported Figma elements are real library instances.
- Any non-DS component or raw value is rejected with a clear, line-level error.

### Not in the MVP

Figma → language sync, code generation, code → master auto-PR, merge and conflict resolution, and a freeform canvas. Loops, conditionals and data binding are out permanently, not just for the MVP.

## 5. Architecture

```
 designers / AI (via MCP) ──▶ .dac files in git (ds/ + screens/)
                                        │
                      Compiler: parse → validate against DS → JSON IR
                                        │
        ┌───────────────┬───────────────┼───────────────┬───────────────┐
     Preview       Figma export     Diff engine      MCP server     Code gen (later)
```

- **Source**: plain text in git. `ds/` holds tokens, components and profiles; `screens/` holds screens and flows.
- **Compiler**: parses the indentation syntax, resolves every element against the DS, checks prop types and tokens, and emits a JSON IR. Every other tool reads the IR, never the text.
- **Preview**: renders the IR on chosen profiles, with working navigation and states.
- **Figma export**: a plugin turns the IR into frames using the team's published library.
- **Diff engine**: compares the IR across git commits by stable element ids and prints typed changes.
- **MCP server**: lets AI read the DS, read and write screens, and validate before saving.

## 6. Language design

The language describes what a screen is made of and where it leads, never how anything is computed. It is object-oriented (components, instances, variants, shallow inheritance) with no logic.

### Syntax rules

1. Nesting by indentation (2 spaces). No braces, commas or semicolons.
2. `Capitalized` = an element: a DS component or a layout primitive (`Stack`, `Row`, `List`, `Space`). `lowercase: value` = a property.
3. Properties come first under an element, then its children.
4. Variants use a dot: `Button.primary`.
5. Strings are quoted, tokens are bare (`padding: md`), lists use brackets.
6. Every property is named; there are no positional arguments.
7. Interactions are properties: `on tap: <action>`. Actions are `go <Screen>`, `go <Screen> as sheet` or `as modal`, `back`, and `state <name>`.
8. A `state` block overrides elements by `id`, and nothing else.

### Object model

| Concept | In the language | Example |
| --- | --- | --- |
| Class | `component` with typed `props` and defaults | `component AttributeRow` |
| Object | An instance with property values | `AttributeRow` with `label: "Area"` |
| Polymorphism | Variants | `Button.primary`, `Button.ghost` |
| Inheritance | `extends`, one level only | `component PriceRow extends AttributeRow` |
| Composition | Components nested in components | `HostCard` inside a `Stack` |

### Allowed and excluded

- **Allowed**: tap and long-press actions, navigation between screens, sheets and modals, back, scroll direction and snapping, and named states.
- **Excluded permanently**: loops, conditionals, variables, expressions and data binding. Repeated rows are explicit instances. Variable content is described with layout rules (`overflow: scroll`, `empty: EmptyState.noAttributes`) and named states.

### Component definition

```
use acme-ds@3.2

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

### Screen

```
screen ListingDetail
  targets: [ios/iphone-15, android/compact]

  NavBar
    title: "Listing"
    leading: back
    IconButton
      id: save
      icon: heart
      on tap: state saved

  Space
    size: md

  ImagePager
    images: [photo-1, photo-2, photo-3]
    ratio: 16:9
    scroll: horizontal
    snap: true

  Stack
    gap: sm
    padding: md
    Text.title
      text: "₹28,000 / month"
    List
      divider: true
      overflow: scroll
      AttributeRow
        icon: bed
        label: "Bedrooms"
        value: "2"
      AttributeRow
        icon: sofa
        label: "Furnishing"
        value: "Semi"
        badge: "New"
    Button.primary
      label: "Contact owner"
      width: fill
      on tap: go ContactSheet as sheet

  state saved
    save
      icon: heart-filled
```

### Device profile

```
profile ios/iphone-15
  platform: ios
  viewport: 393x852
  density: 3
  safeArea
    top: 59
    bottom: 34
```

### History

Files live in git. `dac diff` compares compiled IR, so changes read as design changes, not text edits:

```
ListingDetail
  + HostCard after List
  ~ AttributeRow[Bedrooms].value: "2" → "3"
  ~ Button.primary.label: "Contact" → "Contact owner"
```

Elements get stable ids from their position in the tree; an explicit `id:` pins one that moves.

## 7. Phases

Assumes part-time work (~10–12 hrs/week) alongside the internship and coursework. Each phase ends with something demoable.

| Phase | Weeks | Goal | Done when |
| --- | --- | --- | --- |
| 0. Validate + spec | 2 | Language spec v0.1; test it on paper with designers and devs | 3 designers read a sample screen and describe it correctly |
| 1. Compiler core | 3 | Parser, validator, formatter → JSON IR | Spec examples parse; invalid files get line-level errors |
| 2. Design system | 2 | DS files (tokens, components, variants, profiles); import from a Figma library | One real DS (~15 components) compiles; unknown components are rejected |
| 3. Live preview | 3 | Renderer, device switcher, states, clickable navigation | The listing flow runs as a prototype on 3 profiles |
| 4. AI + history | 3 | MCP server; semantic and visual diff over git | The demo's Claude edit and diff steps work |
| 5. Figma export | 2 | Plugin builds frames from the IR with library instances | The flow opens in Figma with at least 90% library instances |
| 6. DS ↔ code | 4 | Map DS components to code components; generate screen code | One screen compiles to JSX or Compose with correct imports |
| 7. Code → master | 6 | Detect UI changes in a repo, propose language updates for approval | One shipped change becomes an approved master update |

Phases 0–5 (~15 weeks) are the MVP (section 4). Phases 6–7 depend on what the MVP shows.

## 8. Tech stack

- **Language**: TypeScript throughout.
- **Parser**: hand-written indentation-aware lexer and recursive-descent parser (the grammar is small); a Tree-sitter grammar later for editor highlighting.
- **IR schema**: Zod, exported to JSON Schema.
- **Tokens**: W3C Design Tokens format for import and export.
- **Preview**: React + Vite, rendering the IR as flexbox layouts.
- **Editor**: VS Code extension using a language server for errors and autocomplete of DS components and props.
- **Figma export**: Figma Plugin API (the REST API can't create nodes).
- **AI interface**: MCP TypeScript SDK.
- **Storage**: git.

## 9. How we'll know it works

- **Readability**: share of designers who describe a screen correctly from its file alone.
- **AI reliability**: share of AI edits that compile and match the request.
- **DS compliance**: non-DS elements that reach the preview. Target: zero.
- **Figma fidelity**: share of exported elements that are real library instances.
- **Pull**: does a team at work keep using it after the MVP demo?

## 10. Risks

- **Designers won't write code.** Mitigation: AI makes most edits, the preview and prompts are the main interface, and the syntax is optimised for reading, not typing.
- **Drifting into a UI framework.** Every request for loops or data binding pulls toward SwiftUI or Compose. Mitigation: the no-logic rule in section 6 is permanent.
- **Figma moves into this space.** Figma has Code Connect, an MCP server and AI generation. Mitigation: own the text source of truth, DS enforcement and semantic history; Figma is a target, not a dependency.
- **Figma export fidelity.** Auto layout, overrides and library instances are fiddly. Mitigation: layout primitives that map 1:1 to auto layout; flag anything that can't export.
- **Stable ids.** Diffs break if element identity shifts. Mitigation: path-based ids with explicit `id:` pins; test on real edit histories.
- **Scope creep.** The full vision is a platform. Mitigation: hold to the phase gates in section 7.

## 11. Open questions

- Who is the first user: designers, frontend devs, or AI agents?
- Can the company's design system and one real flow be used for the MVP?
- Open-source the language spec? That could help it become a standard.
- Names for the project, the language, the file extension and the CLI (`dac` is a placeholder).
- Should Figma edits ever sync back, or is Figma permanently output-only?

## 12. Next 2 weeks

1. Write language spec v0.1: the section 6 rules, a grammar and the error messages.
2. Hand-write a small DS (~10 components) and the listing flow (3–5 screens) in it.
3. Show those files to 3 designers and 2 frontend devs: can they read them, and what would they change?
4. Set up the TypeScript monorepo and a first parser that turns the listing screen into JSON IR.
5. Work from the [Design-as-Code MVP project in Linear](https://linear.app/design-to-code/project/design-as-code-mvp-07aa4e344260): one milestone per phase, tickets DES-5 to DES-40.
