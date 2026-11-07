# IR (v0.2)

The JSON the compiler emits and every other tool reads (preview, diff, MCP, Figma export, language server). AGENTS.md rule 4: consumers read this, never `.dac` text.

- `schema.ts`: Zod schemas and types. `ProjectShape` is the structural schema.
- `check.ts`: `Project` = `ProjectShape` plus referential checks (names resolve, ids unique, props complete). Validate with `Project.parse`.
- `../../schema/ir.schema.json`: JSON Schema generated from `ProjectShape` by `pnpm --filter @dac/compiler ir:schema`. Committed; a test fails when it is stale. It cannot express the referential checks.
- Example: `fixtures/listing/ir/ListingDetail.ir.json`.

## Fully resolved

A consumer never resolves a name, applies inheritance or merges defaults. Concretely:

- **Elements** carry `kind` (`primitive`, `native`, `composed`), `type` (component or primitive name) and `variant`.
- **Props** on a component instance hold the effective value of _every_ declared prop: component default, then variant, then instance (`from` says which, `span` points at the line that set it). Optional props left unset are `{ "kind": "none" }`. Primitives list only the properties written in the source; anything absent takes the spec section 5 default.
- **Prop references** (`text: label` in a component body) are substituted. The substituted property takes the `from` and `span` of the value it resolved to.
- **Composed instances** have exactly one child: their body root, expanded with full ids. Slot children appear where the body's `children` marker was, with ids from where they were written (spec 8). **Native instances** have their slot children as `children`.
- **Component references** used as values (`empty: EmptyState.noAttributes`) carry the expanded `element`, id `<owner id>#<prop name>`.
- **Values** are typed: `string`, `number`, `ratio`, `size`, `bool`, `none`, `token` (`category` + `name`), `enum` (`type` + `value`, for keywords such as `fill` and DS enums such as `Tone`), `asset` (`icon` or `image`), `component`, `list`.
- **Ids** are full strings per spec 8 (`ListingDetail:attributes/AttributeRow[2]/Row[1]`).
- **Components** are listed with `extends` already applied: inherited props and variants are copied in (`inheritedFrom` names the base), the root is the effective tree. The root is a template (`localId`, `prop` values, a `slot` marker), kept for the DS view in MCP and for building Figma library components. Screens never point into it.
- **Screens**: a screen variant (`ListingDetail.empty`) is its own screen with `variantOf: { base, form }`, its own resolved `elements` (base plus overrides applied, or the replacement tree), and the inherited `targets` and `states`. Ids keep the base's prefix.
- **States** list override groups by full element id. Applying a state = replacing the listed props and interactions on those elements. `default` is never listed.

## Nothing can express logic

Decision 0002. Every object is closed (`additionalProperties: false`). There is no value kind for expressions, variables or bindings, no condition or loop field, and actions are only `go` (`push`, `sheet`, `modal`), `back` and `state`.

## Source locations

Every element, property, interaction, state, override and declaration has a `span`: `file` (relative to the project root), `start` and `end`, each with `line` and `column` (1-based) and `offset` (0-based). Columns and offsets count UTF-16 code units, like JS strings and LSP. `end` is exclusive. Element spans cover the element line through its last child.
