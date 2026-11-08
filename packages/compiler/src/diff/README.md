# Semantic project diff

`diffProjects(before: ir.Project, after: ir.Project): Change[]` compares compiled IR only. It does not mutate either input. Exported from `@dac/compiler` together with `formatDiffText`, `formatDiffJson`, and `elementLabel`.

Changes are grouped by screen name (design system first). Within a screen, target changes come first, element changes follow resolved document traversal order in the after tree (before order for removals), then states follow declaration order. Changes on the same element retain engine emission order. Text prints one line per change with the screen prefix, so contiguous lines form screen groups. Labels prefer text, label, title, then name; pins label otherwise anonymous containers. Whitespace is collapsed and distinguishing strings are capped at 48 characters.

## JSON contract, version 1

`formatDiffJson(changes)` serializes `{ "version": "1", "changes": [...] }`, with a trailing newline. Each change has:

- `kind`: the `ChangeKind` string union in `model.ts`.
- `screen`: resolved screen name, or `null` for DS component/token changes.
- `elementId`: after-side IR element id (before-side id for removals), or `null` for changes to screens, states, DS definitions and tokens. `beforeElementId` is included when a matched element's id changed.
- `inheritedFrom`: base screen name for inherited state changes, when applicable; text marks these as inherited.
- `path`: readable element ancestry with optional `.prop`, state/component name, or canonical token path plus `.light`/`.dark`. This is a display label, not a unique element identifier.
- `before` / `after`: semantic JSON values, omitted when the side does not exist. Changed property values absent on one side are `null`. Source spans, provenance, and element ids are omitted recursively from these payloads. Move payloads contain the original parent ids, readable `parentPath` labels and zero-based sibling `order`. The after payload also carries `parentChanged`, comparing matched parent identity rather than raw path ids.
- `beforeRange` / `afterRange`: original IR spans where available. Property changes point at property declarations; other changes point at element, screen, state or component declarations. Tokens have no source spans in the IR, so neither range is available.

Screen addition/removal produces a single whole-screen change. Component addition/removal/change includes its effective declaration, covering prop types/defaults, variants, inheritance, slot and template changes. State changes include resolved overrides and effects; source relocation alone is ignored. Token changes are separate for each theme: `token-added`, `token-removed`, and `token-changed` (including type changes). Added/removed sides are omitted; text never prints undefined. Navigation changes cover all interactions (go target/presentation, back, state, trigger). Element additions/removals include every materialized descendant; component-reference values are traversed as well as children. Effective prop changes caused by DS defaults appear alongside the DS declaration change. A variant change suppresses effective prop changes derived from defaults/variants (including expanded descendants); explicit instance/override edits remain visible. A component swap suppresses its variant change and properties absent from either component. Absent-to-none changes are suppressed.

## Matching

Screen pins match first by stable id, including component swaps. Unpinned elements match by type, variant and effective props using signature queues, then remaining equal ids, then remaining sibling positions under matched parents. This reconciles path-id renumbering when inserting distinct siblings. Remaining sibling matches permit type swaps that change automatic ids. A longest increasing subsequence of surviving siblings under each matched parent selects the maximum stationary set, reporting the minimum moved set without insertion/removal shift noise. Text gives one-based positions for sibling moves and readable old/new parents for cross-parent moves.

Screen and component renames are not detected: they appear as removals/additions, with any affected navigation changes reported separately.

Without explicit ids, identical elements are inherently ambiguous. Signature ties use traversal order. Simultaneous large edits to content and structure can be interpreted as replacements or moves; pin elements whose identity must survive arbitrary edits. Matching uses map/queue passes, without a quadratic tree edit matrix; cost also includes semantic payload size, ancestry strings and final output sorting. Very deep trees still use recursive traversal.

Not currently reported: profile definitions, DS name/version metadata, or a screen's variant inheritance metadata independent of its resolved design. These are outside DES-31's change categories.

`fixtures/` contains compiled before/after DAC pairs and expected kind lists; snapshots assert complete change objects including values, paths and ranges. Text snapshots cover designer-facing wording. Values render as quoted text, `icon heart`, `token type.title`, hex colors, dimensions and bracketed lists. Add/remove element text names the element and its parent in words. Token fixtures also provide DTCG inputs; the composed-slot fixture exercises nested component-body ids and `children/` ids. A 4,000-row insertion guards against quadratic matching and path-id churn.

## Library conversions (DES-45)

A composed↔native definition switch remains one `component-changed` record in JSON version 1, with the full semantic before/after declaration. Text summarizes it as `Name is now a library component` or `Name is now composed`. Expanded template descendants are covered by that DS change rather than repeated for every instance. Authored slot children, their edits, and instance properties and interactions remain comparable. Component-reference properties with identical displayed values do not emit a redundant property change; their expanded elements are still traversed so nested edits remain visible.

The `library-conversion` fixture copies the DAC declarations and DTCG tokens from either side of DES-43 (`b350c25`), joining declarations into one source file and omitting the generated Figma mapping. It covers the three converted components, repeated instances, and an `EmptyState.noAttributes` component reference. Both conversion directions produce exactly three DS records. All fixture text is checked for equal sides in parenthesized arrows.

`dac log <Screen>` currently filters out DS records in `@dac/history`. A pure library conversion therefore disappears from that screen's log; `dac diff b350c25^ b350c25 fixtures/listing` shows the three DS conversion lines. Changing history's DS inclusion is outside this diff-engine ticket.
