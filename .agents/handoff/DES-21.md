# Handoff: DES-18/19/20/21 — design-system enforcement

Agent: Codex. Branch: `codex/DES-21`. Implementation commits: `e1d8639`, `3d52d09`, `7abb7c1`.

## What changed

Added built-in target profiles, DAC100 warnings, consistent cross-file DS selections, typed value/list/component-reference checks, inherited variant lookup, derived variants setting inherited props, and inherited prop substitution in replacement bodies. Unknown override properties now use DAC005; invalid override navigation/state actions use DAC010/DAC041 instead of falling through to DAC047. Existing ListingDetail IR and snapshots remain unchanged.

Added enforcement tests, a DAC006 failing fixture, composed/native DAC100 fixtures, and catalog clarification. Successful DAC100 fixtures are nested because CLI tests treat every top-level error fixture as an expected compilation failure.

## Criteria evidence

Code paths below are relative to `packages/compiler/src/`. Fixtures are under `fixtures/errors/`. “Enforcement” means `lower/enforcement.test.ts`; “lower tests” means `lower/index.test.ts`.

| Criterion | Status | Code location | Fixture / test |
| --- | --- | --- | --- |
| DES-18: typed Text/Icon/Image/token-category/Bool/enum props and defaults | Pass | `lower/tokens.ts`, `lower/index.ts` | Enforcement: typed defaults and wrong-type table |
| Variants with per-variant overrides | Pass | `lower/index.ts`, `lower/materialize.ts` | Enforcement: featured variant; lower variant tests |
| Slots | Pass | `lower/declarations.ts`, `lower/materialize.ts` | Lower tests: composed roots, slot projection and caller ids; DAC022–DAC029 fixtures |
| DS version pinned by use acme-ds@3.2 per screen | Pass | `lower/declarations.ts`, `lower/index.ts` | Enforcement: DS output, cross-file mismatch and input-order independence; DAC039 fixture |
| All sample components compile | Pass | `lower/index.ts` | Unchanged listing compilation test and `ir/schema.test.ts` |
| Defaults applied in IR | Pass | `lower/materialize.ts` | Enforcement: typed defaults including list and component references |
| Wrong prop type reports DAC006 | Pass | `lower/tokens.ts`, `lower/index.ts` | New DAC006-lower fixture; enforcement: defaults/variants/instances/states/screen variants and forwarding |
| Unknown variant reports DAC009 | Pass | `lower/declarations.ts` | DAC009-lower fixture and existing variant tests |
| DAC1xx warnings exist; DAC100 emitted | Pass | `lower/index.ts` | Enforcement: warning permits IR; DAC100/composed.dac and native.dac |
| DES-19: component inherits props, defaults and body | Pass | `lower/materialize.ts` | Lower test: inherits props and inherited root |
| Derived component adds props and overrides defaults | Pass | `lower/materialize.ts` | Enforcement: inherited variants/derived defaults; lower inheritance test |
| Replacement body can refer to inherited props | Pass | `lower/index.ts` | Enforcement: inherited props in replacement bodies |
| Screen X.v extends X | Pass | `lower/index.ts`, `lower/states.ts` | Lower tests: inherited states and screen-variant overrides |
| Two-level extends gives catalog error | Pass | `lower/materialize.ts`, `lower/declarations.ts` | DAC013-lower/DAC033 fixtures; cross-file inheritance-depth test |
| DES-20: profile blocks validated | Pass | `lower/declarations.ts` | DAC049-lower; existing missing-field and profile validation tests |
| Three built-ins usable without declarations | Pass | `builtins/profiles.ts`, `lower/index.ts` | Enforcement: all profile values and explicit declaration precedence |
| Unknown target gives catalog error | Pass | `lower/declarations.ts` | DAC014-lower fixture |
| Profiles in IR | Pass | `lower/index.ts` | Enforcement: three built-in IR profiles; listing snapshot unchanged |
| DES-21: capitalized elements are DS components or primitives | Pass | `lower/declarations.ts` | DAC004-lower fixture; generated-name property test |
| Every prop declared | Pass | `lower/declarations.ts`, `lower/states.ts` | DAC005-lower/DAC018-lower; enforcement: unknown override prop |
| Token-typed props reject raw literals with DAC007 | Pass | `lower/tokens.ts` | DAC007-lower fixture; existing token tests |
| Go targets known screens | Pass | `lower/declarations.ts` | DAC010-lower; enforcement: invalid override go |
| State overrides target existing explicit ids | Pass | `lower/states.ts` | DAC011-lower/DAC031 fixtures and inherited-state replacement tests |
| State actions target declared states | Pass | `lower/declarations.ts` | DAC041-lower; enforcement: invalid override state |
| Each enforcement rule has a failing fixture | Pass | Locations above | DAC004/005/006/007/009/010/011/014 fixtures |
| Sample passes clean | Pass | `lower/index.ts` | Existing listing test unchanged; native DAC100 fixture has no warnings |
| Zero non-DS elements reach IR for random names | Pass | `lower/declarations.ts` | Enforcement: 250 seeded names at root and nested, 500 compilations; all DAC004/no project |

The language spells Boolean `Bool` and uses concrete token categories such as `Spacing`, not a literal `Token` type. Enum member/asset registry validation is DS-format phase 2 work (spec §3.2.1); this change enforces their value kinds without inventing registries.

## Decisions and reasons

- Lead clarification via hc on 2026-11-08: warn only when a composed body prop reference hides a token in the receiving property's category. Native declarations have no body and never warn. Catalog updated; sample stays clean.
- IR has one project-level DS identity. Conflicting file selections now fail DAC039 instead of silently choosing the first file's name/version. No schema change.
- Built-ins are injected only when referenced and not explicitly declared, with synthetic `dac:profiles/...` spans. Existing sample output stays unchanged.
- No agents spawned. No edits to apps, evals, Figma plugin, decisions, global handoff, Linear or main.

## Verification

- Compiler: 12 files / 359 tests pass after final implementation.
- Final `pnpm lint`, `pnpm typecheck`, `pnpm format:check`: pass.
- Full `pnpm test`: functional tests pass, but the existing CLI `log over 50 commits is fast` test failed twice (6.34s and 6.02s versus a 3s threshold), including a rerun without concurrent lint/typecheck/format. Did not change this out-of-scope performance test or claim full green. Earlier full suite passed before the final override-action fix; final compiler tests pass with that fix. Lead notified via hc.
- Runtime: installed Node 26.12.0, pinned pnpm 12.16.1. Requested Node 26.13.0 is not installed; lead accepted recording the mismatch.
- Logs from final checks are `/tmp/des21-verified-{test,lint,typecheck,format}.log`; targeted compiler log `/tmp/des21-tests.log`.

## Open questions

Lead should recheck the CLI timing test under normal host load, perform Claude cross-review, and update global handoff/Linear at merge. No worker changes to those lead-owned destinations.

## Review

Pending Claude cross-review by the lead.

### Claude review (2026-11-08, reviewer worker)

Verdict: **approve, no blocking findings.**

Verified: `pnpm lint`, `typecheck`, `format:check` pass. `pnpm --filter` compiler suite: 12 files / 359 tests pass. Full `pnpm test`: only the known CLI `log over 50 commits` timing test fails (6.7s vs 3s). `dac check fixtures/listing`: 0 errors, 0 warnings in 23 files; no `fixtures/listing` or IR file in the diff, so IR unchanged.

Scratch probes (deleted, not committed), all compile via `compile()`:
- 1500 compilations over 500 random mixed-case names (1-7 chars, not the `Unknown` prefix used by the committed test) at root, nested in Stack, and nested twice: 0 reach the IR; all DAC004.
- Undeclared prop on native component: DAC005. Raw `16` and `"16"` for a `Spacing` prop, and raw `gap: 16` on Stack: DAC007. Unknown token name: DAC008. Wrong type (string for `Number`): DAC006. Unknown variant `B.zzz`: DAC009. Go to unknown screen: DAC010. Unknown state: DAC041.
- Two-level extends: DAC013. One-level extends with added prop and default: clean.
- `android/compact` only, no declaration: IR, no diagnostics. `ios/iphone-99`: DAC014.
- DAC100: composed body with `md: Spacing = sm` plus `gap: md` warns, IR still produced, one warning when `md` is used twice; native component with same prop: silent; non-token prop name: silent.

Each evidence-table row I checked matches code and a fixture/test that fails with the stated code (DAC004/005/006/007/009/010/011/014/041 fixtures).

#### Blocking
None.

#### Non-blocking
1. A project profile with the same name as a built-in silently replaces it (`ios/iphone-15` redefined as 100x200 compiles clean). Not DAC038, not a warning. Consistent with the catalog note, but neither spec §5 nor a decision states it. Suggest the lead either records "explicit wins" in spec/decision 0006 or makes it a DAC038. Duplicate declarations of the same profile across two project files still hit DAC038.
2. Catalog format: the DAC100 entry is full format. The DAC039 (cross-file DS mismatch) and DAC006 (extended kinds) behaviour changes are only a trailing "DES-21 enforcement notes" paragraph at the end of `docs/errors.md`; the DAC039 and DAC006 entries themselves (rule line, bad input, exact diagnostic) were not updated, and DAC014 does not mention built-ins. Cross-file DAC039 has a test but no fixture (fixtures are single-file).
3. `DAC100/composed.dac` and `native.dac` rely on spacing tokens supplied by `enforcement.test.ts`, so they are not self-checking under `dac check` and no generic fixture runner covers the `DAC100/` directory. Fine for now.
4. The committed random-name property test only generates `Unknown<base36>` names; it would not catch a leak for a name like `Text2` or lower-case-after-first variants. My broader probe found none, so this is test strength only.
5. Handoff says Node 26.12.0 vs requested 26.13.0 mismatch; same machine ran my checks on 26.12.0.
