# Context: how we got here

A summary of the design conversations (30 Oct – 1 Nov 2026) between Aashutosh and Claude that produced `docs/plan.md`. Read this to understand the reasoning, not just the outcome. Decisions that are settled live in `docs/decisions/`.

## The original idea

Aashutosh wanted a language that translates code into design, mainly so **AI can manipulate design cheaply**. Today an agent changing one thing has to fetch whole Figma files, the full design system and every component. He wanted AI to know only what matters: the master component, the master screen, the history of changes, and the flow being iterated on.

Two more needs came up early:

- **Git for design.** Track every design change with intent, not timestamped snapshots.
- **A master design that updates itself.** At his company, master designs go stale because teams ship faster (especially with AI) than anyone updates Figma. Nothing keeps them current.

## Market check (Oct 2026)

Nobody does the full combination. Pieces exist:

- Abstract offered Git-like branching for Sketch files. Its current status was not verified; don't cite it as competition without checking.
- Anima syncs Storybook components into Figma via CI, but only components, one direction.
- Figma's own team syncs code ↔ design with Claude Code and the Figma MCP, as internal workflow, not a product.
- The W3C Design Tokens spec reached 1.0 in Oct 2025, so tokens are standardised. We build on it.

The gap: tokens-only, one-direction, manual-trigger tools with no semantic history.

## How the direction evolved

1. **First version: extractor.** Figma → structured YAML → semantic diff + AI context pack. Figma stays the canvas.
2. **Aashutosh rejected that**: it makes the tool secondary and forces people to keep Figma in sync too. He wants the language to be the **primary tool** where designers (with AI) build designs and ship them to developers. Figma becomes an **output** we compile to. → `0001-language-is-source-of-truth.md`
3. **Requirements he set:**
   - Designers must find it easy. Answer: don't build a canvas; designers mostly prompt AI and use a live preview, and the text is there to read and fix.
   - The language declares target devices. Answer: device **profiles** (viewport, safe areas, density, platform), built-in first, publishable packages later.
   - It must support a design system that orgs define once and reuse everywhere. Answer: the DS is the backbone; nothing outside it compiles; it's versioned.
4. **Loops: rejected.** Claude's first sample used `each a in listing.attributes`. Aashutosh pushed back: repetition drags in data binding and turns this into Compose/SwiftUI; each row may need its own customisation. Agreed: the real danger is data binding, so **no logic at all**. Repeated rows are explicit instances. → `0002-no-logic.md`
5. **Claude's counter-points, accepted:** (a) variable content still needs describing, so `overflow`, `empty:` and named states (`.empty`, `.loading`, `.saved`) are first-class; (b) repetition cost is handled by keeping instances short via component defaults.
6. **Positional args: rejected.** Claude suggested one-line instances (`AttributeRow bed "Bedrooms" "2"`). Aashutosh: not intuitive when someone has to read and fix it by hand. Agreed: **named properties only**; defaults keep instances short. → `0003-syntax.md`
7. **OOP yes, logic no.** Components = classes, instances = objects, variants = polymorphism, `extends` = inheritance (one level only, to avoid "why is this button blue" archaeology), composition preferred. Only interactions allowed: tap/long-press, navigate, back, sheet/modal, scroll/snap, switch named state.
8. **Idiomatic indentation.** Aashutosh asked for proper indentation. Result: one fact per line, block form for everything, 2-space nesting, properties before children. Longer files, but diffs and AI edits become single-line changes.
9. **Implementation stack.** TypeScript throughout; YAML was the early idea but was dropped once the language became human-authored. Hand-written parser. → `0004-stack.md`

## Team setup

- Linear workspace `design-to-code`, team `DES`, project "Design-as-Code MVP", milestones 0–5, tickets DES-5..DES-40 with blockers set. DES-1..4 are Linear's default onboarding issues; ignore them.
- Aashutosh wants Claude Code and Codex working as a team inside the **Herdr desktop app** (v0.1.x, CLI `hc`). hc gives the live channel between agents; files in this repo are the shared memory. → `0005-multi-agent-workflow.md`

## About Aashutosh

Integrated M.Tech (CSE, Data Science) student at VIT Bhopal, graduating May 2027, interning as a data engineer. Strong in Python, ML, data engineering and Android. Working on this part-time (~10–12 hrs/week). Prefers direct, concise communication and compact code, and values verified correctness over confident claims.
