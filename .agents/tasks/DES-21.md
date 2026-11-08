# DES-18/19/20/21: Design-system rules: audit and close the gaps

Linear: DES-18 (component definitions), DES-19 (one-level extends), DES-20 (device profiles, 3 built-ins), DES-21 (DS enforcement)
Assignee: codex   Reviewer: claude
Branch: codex/DES-21   Worktree: ../design-to-code-codex-DES-21

## Goal
Much of these four tickets was built inside DES-14 (lowering), DES-17 (tokens) and DES-43 (native components). Audit each acceptance criterion against the code, close what is missing, and leave a table proving each one. The core promise: nothing outside the design system compiles.

## Criteria to prove (one row each in the handoff: status, code location, fixture/test)
- DES-18: typed props (Text, Icon, Image, Token, Boolean, enum) with defaults; variants with per-variant overrides; slots; DS version from `use acme-ds@3.2` pinned per screen; all sample components compile; defaults applied in IR; wrong prop type (DAC006) and unknown variant (DAC009) are catalog errors; DAC1xx warnings exist (DAC100 prop shadows token) and are emitted
- DES-19: `component X extends Y` inherits props, defaults and body, can add props and override defaults; `screen X.v extends X`; two-level extends gives the catalog error
- DES-20: profile blocks validated; built-ins `ios/iphone-15`, `android/compact`, `web/desktop` ship with the compiler (usable without declaring them); unknown target is a catalog error; profiles in the IR
- DES-21: every capitalised element is a DS component or primitive; every prop declared; token-typed props accept only tokens (DAC007); `go` targets known; `state` targets existing ids; each rule has a failing fixture; sample passes clean; zero non-DS elements reach the IR (a property test over random element names)

## Allowed files
- packages/compiler/src/** (lower, tokens, figma as needed; new `builtins` for profiles), packages/compiler/schema/ir.schema.json (regenerate if the schema changes)
- fixtures/errors/**, fixtures/listing/** only if a built-in profile makes a sample profile file redundant (keep the sample working either way)
- docs/errors.md (new or corrected entries in full catalog format)
- regenerated snapshots / ListingDetail.ir.json / figma sample bundle if output changes
- .agents/handoff/DES-21.md

Do not edit packages/evals/**, packages/figma-plugin/src/** or apps/** (other agents run in parallel).

## When done
Compiler tests per step; full `pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm format:check` at the end. Commit after each step, write .agents/handoff/DES-21.md with the criteria table, report with `hc send`, and stop.
