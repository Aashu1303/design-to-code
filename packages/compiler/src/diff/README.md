# Semantic project diff

`diffProjects(before: ir.Project, after: ir.Project): Change[]` compares compiled IR only. It does not mutate either input. Exported from `@dac/compiler` together with `formatDiffText`, `formatDiffJson`, and `elementLabel`.

Changes are sorted by screen (design system first), readable path, then kind. Text prints one line per change with the screen prefix, so contiguous lines form screen groups. Labels prefer text, label, title, then name; pins label otherwise anonymous containers. Whitespace is collapsed and distinguishing strings are capped at 48 characters.

## JSON contract, version 1

`formatDiffJson(changes)` serializes `{ "version": "1", "changes": [...] }`, with a trailing newline. Each change has:

- `kind`: the `ChangeKind` string union in `model.ts`.
- `screen`: resolved screen name, or `null` for DS component/token changes.
- `path`: readable element ancestry with optional `.prop`, state/component name, or canonical token path plus `.light`/`.dark`. This is a display label, not a unique element identifier.
- `before` / `after`: semantic JSON values, omitted when the side does not exist. Changed property values absent on one side are `null`. Source spans, provenance, and element ids are omitted recursively from these payloads. Move payloads contain the original parent ids and zero-based sibling orders.
- `beforeRange` / `afterRange`: original IR spans where available. Property changes point at property declarations; other changes point at element, screen, state or component declarations. Tokens have no source spans in the IR, so neither range is available.

Screen addition/removal produces a single whole-screen change. Component addition/removal/change includes its effective declaration, covering prop types/defaults, variants, inheritance, slot and template changes. State changes include resolved overrides and effects; source relocation alone is ignored. Token changes are separate for each theme, including additions/removals/type changes. Navigation changes cover all interactions (go target/presentation, back, state, trigger). Element additions/removals include every materialized descendant; component-reference values are traversed as well as children. Effective prop changes caused by DS defaults appear alongside the DS declaration change.

## Matching

Screen pins match first by stable id, including component swaps. Unpinned elements match by type, variant and effective props using signature queues, then remaining equal ids, then remaining sibling positions under matched parents. This reconciles path-id renumbering when inserting distinct siblings. Remaining sibling matches permit type swaps that change automatic ids. Relative ranks among surviving siblings under the same matched parent detect order changes without marking insertion/removal shifts as moves. A reorder can report multiple moved siblings.

Without explicit ids, identical elements are inherently ambiguous. Signature ties use traversal order. Simultaneous large edits to content and structure can be interpreted as replacements or moves; pin elements whose identity must survive arbitrary edits. Matching uses map/queue passes, without a quadratic tree edit matrix; cost also includes semantic payload size, ancestry strings and final output sorting. Very deep trees still use recursive traversal.

Not currently reported: profile definitions, DS name/version metadata, or a screen's variant inheritance metadata independent of its resolved design. These are outside DES-31's change categories.

`fixtures/` contains compiled before/after DAC pairs and expected kind lists; snapshots assert complete change objects including values, paths and ranges. Token fixtures also provide DTCG inputs. A 4,000-row insertion guards against quadratic matching and path-id churn.
