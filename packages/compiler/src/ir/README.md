# IR (v0.3)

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

## Resolved design tokens (DES-17)

Compiler output includes `tokens`, a table sorted by canonical dotted path. Each entry is
`{ path: "spacing.md", type: "dimension", values: { light: { value: 16, unit: "px" }, dark: { value: 16, unit: "px" } } }`.
Values are resolved DTCG JSON, including aliases inside composite typography values. Consumers use
`values.light` by default and may select `values.dark`; they need no token-file access.

Token references retain `{ kind: "token", category: "spacing", name: "md" }`.
Their table key is `${category}.${name}`. Nested tokens use the remaining path as `name`
(e.g. `category: "spacing", name: "scale.md"`). Bare `.dac` names select a unique leaf within
the required category; ambiguous leaves produce DAC008. `ir.Project` validates table values,
unique paths, and reference membership. The token table was additive in IR 0.2; compiler output always includes it, including an empty table. IR 0.3 retains the optional token table while changing the version for parts.

Token files are JSON files under a `tokens/` directory supplied to `compile(files)`.
Ordinary `*.json` files define the default light theme; `*.dark.json` files override canonical
paths for dark. Every dark path must exist in light and retain its type. A dark override that omits
its own token/group `$type` inherits the resolved light type. Unchanged tokens inherit light definitions. Aliases are resolved afresh against each theme, so light aliases automatically
follow dark overrides. Duplicate paths within a theme, missing aliases, cycles, unsupported types,
and malformed values report DAC051 at the token declaration (JSON syntax errors at the failure
position when available). Files outside `tokens/` are ignored by the loader.

Supported DTCG types are color, dimension, typography, number, fontFamily, and fontWeight.
Type precedence follows DTCG: explicit token type, referenced token type for a whole-value alias,
then nearest enclosing group type. Dimensions retain px/rem units. The top-level group name is
the design-language token category: `color.red` belongs to `color`, while `ds.color.red` belongs
to `ds` and cannot supply a Color property. Nested groups organize names within that category.
This compiler's explicit property mapping selects categories:

| Property type         | Token category | DTCG type  | Other accepted names |
| --------------------- | -------------- | ---------- | -------------------- |
| Spacing               | spacing        | dimension  | —                    |
| Sizing (width/height) | size           | dimension  | fill, hug            |
| Color / Colour        | color          | color      | —                    |
| TextStyle             | type           | typography | —                    |
| Radius                | radius         | dimension  | —                    |

Token values use DTCG 2025.10 object forms; legacy dimension/color strings such as `"16px"`
and `"#fff"` are rejected. A leading UTF-8 BOM is accepted without shifting source ranges.

Number props accept raw numbers. Bool, Ratio, Text, assets, enums, and layout keywords are not
indexed as token uses. Prop references in component templates take precedence over tokens.
Token symbols use canonical paths with source-local ranges: declarations cover only the JSON
key; `.dac` uses cover only the bare leaf, so source text need not equal the canonical symbol name.

The preview still reads token files until its follow-up switches to this table. Figma variable import
is DES-22; this ticket only regenerates the sample bundle with the resolved table.

Version 0.3 adds interaction `part?: string` and component `parts?: string[]` (omitted means no parts, preserving existing component fixture shapes). Native extensions inherit parts. Interaction identity is `(element id, trigger, part)`, and bare/part actions cannot share a trigger. Version 0.2 inputs must migrate their version field; older readers reject 0.3 explicitly.
