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

### Codex cross-review (2026-11-08)

Reviewed `main...HEAD` at `d807537` against the brief, AGENTS.md, spec v0.2 sections 3–8/11 and decisions 0002/0005. **Request changes** for items 1–3. Implementation files were not edited.

1. **Blocking — composed-instance state overrides are not fully resolved.** `schema.ts:289–305`, README “States”: pin a `HostCard` and override `name` in a state. The IR changes the instance prop but has no resolved patch/replacement for the nested `Text.title.text`, which retains the old substituted value. The documented apply operation only replaces properties/interactions on the target. Consumers would have to substitute again from component templates, violating the fully resolved contract. Emit resolved state effects (including affected descendants/component-valued props) or resolved state trees. Keep source override groups separately if useful. Add a composed-instance state test; native-only `save` does not exercise this.

2. **Blocking — source override targets violate spec 8.** `check.ts:355–378` accepts any expanded id. Mutation probes accepted both automatic `ListingDetail:NavBar[1]` and body-authored `ListingDetail:attributes/AttributeRow[1]/Row[1]/Label[1]` as state targets. Spec 3.3/8 permits only explicit ids authored in the screen, including screen-authored slot children. Restrict source targets to screen pins (`Screen:lower` in this representation), or carry explicit provenance. Distinguish source groups from any internal resolved effects needed for item 1.

3. **Blocking — state component-reference values bypass resolution checks.** `check.ts:355–378` validates only override property names and interactions, never traversing override `Value`s as `checkElement` does at lines 267–275. A probe overriding `attributes.empty` with an expanded reference whose `component` and `element.type` are both `Missing` passes `Project.safeParse`. Nested unknown variants, incomplete instances, bad actions and foreign-prefix ids likewise escape checks. Validate references in the screen/state context and ids within each effective state tree, allowing replacement of an existing subtree without treating it as a simultaneous duplicate.

4. **Non-blocking — clarify trusted compiler invariants versus checker guarantees.** Probes also accepted a NavBar typed slot requiring Button while containing IconButton; a boolean for `title: Text`; `IconButton extends Button` without inherited props; and a Space with unrelated automatic id `ListingDetail:Row[99]/Text[8]`. Template-local id uniqueness, template child legality, inherited native identity/types, and screen target/state inheritance are also unchecked. These primarily belong to DES-14, but README/handoff must not suggest `Project.parse` proves full inheritance or spec-path consistency. Document trusted invariants or add focused guards.

5. **Non-blocking — nested template prop references need follow-up.** `schema.ts:112–115`: template lists recurse through LiteralValue, which excludes PropRef. A component with `photo: Image` cannot represent `images: [photo]` as `{kind:'list', items:[{kind:'prop',name:'photo'}]}` (confirmed rejected). Section 4.1 permits LOWER/prop-reference values in lists. Make template lists recurse through TemplateValue and recurse in checkPropRef, or settle this interpretation before DES-14. Whole-list substitution already works.

6. **Non-blocking — spans need ordering validation.** Every required declaration/element has a span, and all 220 fixture spans have source-consistent UTF-16 offsets. Span nevertheless accepts an end before its start (confirmed by probe), yielding invalid editor selections. Constrain ordering; source existence/bounds may remain compiler responsibilities.

7. **Non-blocking — compiler dev dependencies are appropriate; avoid runtime tooling imports.** @types/node belongs here because compiler generator/tests import node:fs. Prettier belongs here because json-schema.ts imports its API directly; root prettier serves workspace formatting. Root already resolves 3.9.10, so the new range creates no duplicate version. tsx is justified for the generator; zod is runtime. However, `src/ir/index.ts:3` re-exports generation helpers, eagerly importing dev-only prettier for IR consumers. Remove that export or expose tooling separately before production-only installations import this barrel.

8. **Non-blocking — lockfile churn is serialization, not unrelated upgrades.** Compared both YAML documents semantically. The package-manager document is unchanged. No existing workspace package version/integrity is changed or removed. Additions are zod, tsx, @types/node, undici-types, esbuild and its 26 platform packages. Three renamed Vite/Vitest snapshots reflect newly satisfied optional peers. Root importer only changes the Vitest peer suffix; compiler adds the four declared dependencies. The 627 additions/834 deletions are mostly pnpm serialization plus expected dependency additions. Acceptable generated output, though avoiding cosmetic rewrites would improve reviewability.

### Views on the five open questions

- **Q1 — Non-blocking:** `<owner>#<prop>` is a reasonable provisional namespace, disjoint from source pins, but needs an agreed spec clarification before claiming exact spec-8 compliance. Include list indices/nested value paths: multiple component references within a list prop otherwise share an id. The fixture faithfully uses this disclosed extension.
- **Q2 — Non-blocking for DES-12; resolve before composed-slot lowering:** the body-root/slot-child collision is real. Duplicate rejection detects it but does not make the valid source representable with unique spec ids. Prefer an explicit reserved body namespace via the normal RFC/spec process over silently renumbering screen-authored children. Add the Card/Stack collision regression once decided.
- **Q3 — Non-blocking:** agree with typed token/enum separation. Fixture TextStyle values match ds/tokens/type.json; Tone/Leading/Scroll enum values fit the fixture. The deferred DS registry should own resolution/validation.
- **Q4 — Non-blocking:** Sizing/Align/Justify/Overflow/Scroll are reasonable internal names. Document mappings and fixed values, keeping future DS enum names unambiguous. Naming internal IR types alone does not change the language.
- **Q5 — Non-blocking:** retain the applied screen-variant tree and base/form provenance. Semantic diff can compare resolved trees; raw variant groups are unnecessary without a concrete consumer. Preserve effective property spans. This differs from unresolved state effects in item 1.

### Verification and coverage

- pnpm test passed (22 compiler tests, including byte-for-byte JSON Schema staleness verification); pnpm lint, pnpm typecheck and pnpm format:check passed. Node 26.12.0 / pnpm 12.16.1; Node is below pinned 26.13.0 with no observed failure.
- JSON Schema matches current generation from ProjectShape; absence of cross-reference checks there is documented. Closed shapes/actions/triggers provide no expression, binding, condition, loop or visibility mechanism. Props/slots remain static composition allowed by decisions 0002/0005.
- All project/profile/component/screen/variant/native/slot/value/navigation forms have shapes. Resolved composed-state effects are the material coverage gap; nested template-list substitution needs follow-up.
- Compared ListingDetail and ContactSheet trees, defaults, composed substitutions, variants, ten component declarations, three profiles and saved-state heart-filled/state-default overrides against fixtures/listing. No content discrepancy found. Optional badge correctly remains unused, without conditional rendering. Omitting unrelated ListingList/ListingDetail.empty is appropriate for this focused example. Example path/pin ids follow spec 8 except the disclosed #empty extension. All 220 spans were checked against source line/column/offset in UTF-16.

## Review resolution

Agent: claude   Commit: e47adea

1. **Fixed (blocking).** `State` now has `effects: { target, element }[]` beside the source `overrides`, one per group in the same order. `element` is the target's whole subtree with the override applied and re-substituted through any expanded component body. `applyState(screen, name)` (`apply.ts`, exported) replaces each target subtree in order. New test pins the ListingDetail `HostCard` as `host`, renames it in a state and checks the nested `Text.title` in `applyState` output. The fixture's `saved` state carries its effect.
2. **Fixed (blocking).** `Override.target` and `Effect.target` must be screen pins (`Screen:name`), so automatic paths and component-body ids are rejected by shape. Tests cover `ListingDetail:NavBar[1]` and the body-authored `Label`. Sources and effects stay separate. The checker requires effect targets to match the override targets in order, the effect element to be the target (same id/type/variant), and every override value and interaction to be in the effect.
3. **Fixed (blocking).** Override props go through the same `checkRefs` as elements, and every effect element through `checkElement` in the screen/state context. Each state's effective tree (`applyEffects`) is re-checked for unique, prefixed ids, so replacing a subtree isn't a duplicate. Test: override `attributes.empty` with a `Missing` reference is rejected.
4. **Done.** README has "What `Project.parse` guarantees, and what it trusts", listing each probe class from the review as trusted from DES-14.
5. **Fixed.** `TemplateValue` lists recurse through `TemplateValue`, and `checkPropRef` recurses into them. Test included.
6. **Fixed.** `Span` refines `end >= start` (offset, and line/column). It's a Zod refinement, so not in the JSON Schema; README says so.
7. **Fixed.** `index.ts` no longer re-exports `json-schema.ts`. Generation stays dev tooling.
8. No action.
- **Q1 fixed.** Reference element ids are `<owner>#<prop>` plus `[n]` per list level (`#items[2]`); the id regex allows it, and the checker requires the exact id. Tests cover both forms. Still provisional pending a spec 8 note.
- **Q2 left for the lead** (spec fix), as instructed.

Not checked, trusted (in README): that effect descendants are correctly re-substituted. The checker verifies the target's own props/interactions only.

Verify: `pnpm test` (compiler 30 tests), `pnpm lint`, `pnpm typecheck`, `pnpm format:check` all pass; `pnpm --filter @dac/compiler ir:schema` leaves no diff.
