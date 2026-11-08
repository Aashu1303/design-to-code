# IR (v0.2)

The JSON the compiler emits and every other tool reads (preview, diff, MCP, Figma export, language server). AGENTS.md rule 4: consumers read this, never `.dac` text.

- `schema.ts`: Zod schemas and types. `ProjectShape` is the structural schema.
- `check.ts`: `Project` = `ProjectShape` plus referential checks (below). Validate with `Project.parse`.
- `apply.ts`: `applyState(screen, name)` returns the screen's resolved tree in that state.
- `json-schema.ts`, `generate.ts`: dev tooling, not exported from `index.ts`. `pnpm --filter @dac/compiler ir:schema` writes `../../schema/ir.schema.json` from `ProjectShape`. Committed; a test fails when it is stale. It cannot express the referential checks or span ordering.
- Example: `fixtures/listing/ir/ListingDetail.ir.json`.

## Fully resolved

A consumer never resolves a name, applies inheritance or merges defaults. Concretely:

- **Elements** carry `kind` (`primitive`, `native`, `composed`), `type` (component or primitive name) and `variant`.
- **Props** on a component instance hold the effective value of _every_ declared prop: component default, then variant, then instance (`from` says which, `span` points at the line that set it). Optional props left unset are `{ "kind": "none" }`. Primitives list only the properties written in the source; anything absent takes the spec section 5 default.
- `check.ts` permits a declared `children: Slot` prop because instances carry every declared prop. The prop remains in the instance `props` map as `{ "kind": "none" }` (or its declared default); projected slot elements are represented separately in the element `children` tree. Consumers should read slot elements from `children`, not infer them from the prop value.
- **Prop references** (`text: label` in a component body) are substituted. The substituted property takes the `from` and `span` of the value it resolved to.
- **Composed instances** have exactly one child: their body root, expanded with full ids. Slot children appear where the body's `children` marker was, with ids from where they were written (spec 8). **Native instances** have their slot children as `children`.
- **Component references** used as values (`empty: EmptyState.noAttributes`) carry the expanded `element`, id `<owner id>#<prop name>`, plus `[n]` (1-based) per list level when the reference sits in a list (`#items[2]`). Provisional until spec 8 says otherwise.
- **Values** are typed: `string`, `number`, `ratio`, `size`, `bool`, `none`, `token` (`category` + `name`), `enum` (`type` + `value`, for keywords such as `fill` and DS enums such as `Tone`), `asset` (`icon` or `image`), `component`, `list`.
- **Ids** are full strings per spec 8 (`ListingDetail:attributes/AttributeRow[2]/Row[1]`).
- **Components** are listed with `extends` already applied: inherited props and variants are copied in (`inheritedFrom` names the base), the root is the effective tree. The root is a template (`localId`, `prop` values, a `slot` marker), kept for the DS view in MCP and for building Figma library components. Screens never point into it.
- **Screens**: a screen variant (`ListingDetail.empty`) is its own screen with `variantOf: { base, form }`, its own resolved `elements` (base plus overrides applied, or the replacement tree), and the inherited `targets` and `states`. Ids keep the base's prefix.
- **States** have two parts. `overrides` are the source groups as written: each targets a screen pin (`Screen:name`, spec 3.3/8), never an automatic path or a component-body element. `effects` are the resolved result, one per group in the same order: `{ target, element }`, where `element` is the target's whole subtree with the override applied and re-substituted into any expanded component body. Applying a state = replacing each target subtree with its effect element, in order (`applyState`). Consumers never look at component templates. `default` is never listed.

## What `Project.parse` guarantees, and what it trusts

Checked: closed shapes; span ordering; unique profile, component, screen, state, prop and variant names; element `kind`/`type`/`variant` resolve; instances list every declared prop and no unknown ones (primitive prop sets from spec 5); `List`/`Space` have no interactions; `go` screens and `state` names exist; ids unique and screen-prefixed in the base tree and in every state's effective tree; component-reference elements match their reference and id; state sources target existing screen pins with accepted props; effects target the same pins in order, are the target element, and carry each overridden value and interaction; `extends` one level; native has no root; slot marker exactly once; template prop references name declared props; screen variant bases exist.

Trusted from the compiler (DES-14), not checked: value types match prop types (`title: Text` holding a bool passes); typed slot contents; ids follow spec 8 paths (any well-formed unique id passes); template-local id uniqueness and child legality; inherited props, variants and native identity under `extends`; inherited targets and states on screen variants; effect descendants are correctly re-substituted during lowering but are not independently re-derived by `checkProject`; spans exist in the source file.

## Nothing can express logic

Decision 0002. Every object is closed (`additionalProperties: false`). There is no value kind for expressions, variables or bindings, no condition or loop field, and actions are only `go` (`push`, `sheet`, `modal`), `back` and `state`.

## Source locations

Every element, property, interaction, state, override and declaration has a `span`: `file` (relative to the project root), `start` and `end`, each with `line` and `column` (1-based) and `offset` (0-based). Columns and offsets count UTF-16 code units, like JS strings and LSP. `end` is exclusive. Element spans cover the element line through its last child.
