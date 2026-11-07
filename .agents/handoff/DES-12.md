# Handoff: DES-12

Agent: claude   Branch: claude/DES-12   Commit: aee0b7b

## What changed

- `packages/compiler/src/ir/schema.ts`: Zod schemas (zod 4.6.7) for the v0.2 IR. `ProjectShape` = `{ version: "0.2", ds, profiles, components, screens }`. Every object is strict.
- `packages/compiler/src/ir/check.ts`: `Project` = `ProjectShape.superRefine(checkProject)`. Covers unique names, element type/kind/variant resolve, every declared prop present on instances and no unknown props (primitive prop sets from spec 5), `go` targets and `state` names exist, override targets exist, ids unique and share the screen prefix, targets name profiles, `extends` one level, native has no root, slot marker exactly once, prop refs name declared props, variant base exists.
- `packages/compiler/src/ir/json-schema.ts` + `generate.ts`: `pnpm --filter @dac/compiler ir:schema` writes `packages/compiler/schema/ir.schema.json` (Zod's built-in `toJSONSchema`, draft 2020-12, formatted with prettier). `json-schema.test.ts` fails if the committed file is stale.
- `packages/compiler/src/ir/index.ts`: barrel. **Not exported from `src/index.ts`** (DES-11 owns it); lead wires `export * from './ir/index.js'` at merge.
- `packages/compiler/src/ir/README.md`: what "fully resolved" means, no-logic guarantees, span conventions.
- `fixtures/listing/ir/ListingDetail.ir.json`: ListingDetail (with `saved` state) + ContactSheet (its `go` target, needed for referential checks) + all 10 components + 3 profiles. Structure hand-authored; spans computed by a throwaway helper from line numbers and verified by slicing the source (220 spans, all exact).
- `schema.test.ts`: fixture validates; rejects bad version, missing/invalid spans, bad ids, unknown keys, logic-shaped fields/values/actions, and each referential rule; screen variant cases.
- Deps on `@dac/compiler`: `zod`; dev: `tsx` (runs the generator, since Node can't resolve `.js` → `.ts` imports and I couldn't touch tsconfig), `prettier` (format generated schema in-test), `@types/node`.

## Decisions I made (and why)

1. **Two element shapes.** Screen `Element` (full `id`, resolved `Value`s, no prop refs) vs component `TemplateElement` (`localId`, may hold `{kind:"prop"}` and a `{kind:"slot"}` marker). Component definitions stay templates for MCP's DS view and Figma library build; screens are fully expanded so consumers never substitute.
2. **Composed instance = one child (its expanded body root).** Native instance children = slot children. `kind` (`primitive|native|composed`) on every element so consumers don't need lookups to tell them apart.
3. **Props carry `{ value, from, span }`**, `from` ∈ `default|variant|instance|override`. Instances list every declared prop (unset optional = `none`). Primitives list only written props (spec 5 defaults are fixed, not DS-resolved). Substituted prop refs inherit `from`/`span` of the resolved value (so editor jumps to where to edit it).
4. **Interactions are an array** `{trigger, action, span}` (not a `tap`/`longpress` map) so each has a span. `go` has `presentation: push|sheet|modal`.
5. **`enum` value kind** (`{type, value}`) added beyond the brief's list: `fill`, `between`, `horizontal`, `back`, `secondary` are neither tokens nor assets. Built-in enum type names I picked: `Align`, `Justify`, `Sizing` (fill/hug), `Overflow`, `Scroll`.
6. **Slot lives on the component** (`slot: {accepts, span} | null`), not in `props`.
7. **Components listed post-`extends`**: inherited props/variants copied with `inheritedFrom`; `extends` kept for provenance.
8. **Screen variants** are separate screens with `variantOf: {base, form}`; states carry `inheritedFrom`.
9. **Spans**: file relative to project root; 1-based line/column, 0-based offset, UTF-16 units (JS/LSP), end exclusive.
10. **Arrays, not name-keyed maps**, for profiles/components/screens/props/variants: keeps DS definition order (formatter sorts by it, spec 4) and uniqueness is checked in `check.ts`.

## Open questions

1. **Id of an expanded component-ref value** (`empty: EmptyState.noAttributes`): spec 8 is silent. I used `<owner id>#<prop>` (`ListingDetail:attributes#empty/Stack[1]`); `#` can't appear in identifiers, so no collision. Needs a spec note or an alternative.
2. **Slot-child vs body-root id collision (spec 8)**: in a composed component with a slot, the body root and slot children both extend the instance id with `Name[n]`, numbered separately. `Card` (root `Stack`) with a `Stack` slot child gives two `Home:Card[1]/Stack[1]`. No fixture hits it; the checker will report it as a duplicate id. Spec needs a rule.
3. **Token vs enum for DS types** depends on DS format (phase 2). In the fixture `TextStyle` → token `type.*`; `Tone`, `Leading`, `Scroll` → enums. Revisit when the DS format lands.
4. **Built-in enum type names** (`Sizing`, `Align`, `Justify`, `Overflow`, `Scroll`) aren't in the spec. Fine to rename before DES-14.
5. **Override-form screen variants** keep only the applied result (`from: "override"` on changed props), not the raw override list. Add `variantOverrides` if the diff engine wants them.

## How to verify

```
pnpm install
pnpm test        # compiler: 22 tests in src/ir
pnpm lint && pnpm typecheck && pnpm format:check
pnpm --filter @dac/compiler ir:schema && git diff --exit-code packages/compiler/schema
```

Note: local Node is 26.12.0 vs `.nvmrc` 26.13.0; everything passed regardless.

## Review
