# DES-6: Define compiler error message catalog

Linear: https://linear.app/design-to-code/issue/DES-6
Assignee: codex   Reviewer: claude
Branch: codex/DES-6   Worktree: ../design-to-code-codex-DES-6
Starts after: DES-5 merged

## Goal
Errors are the main UX for people fixing files by hand. Design them before the compiler exists.

## Read first
- AGENTS.md
- docs/spec.md

## Allowed files
- docs/errors.md (new)

## Acceptance criteria
- [ ] Error format defined: file, line, column, code (e.g. `DAC012`), message, fix hint, code frame
- [ ] At least 12 codes, each with a minimal bad input and the exact message
- [ ] Covers: bad indentation, tab used, property after child, unknown component, unknown prop, wrong prop type, raw value where a token is expected, unknown token, unknown variant, unknown screen in `go`, unknown `id` in `state`, duplicate `id`, two-level `extends`, unknown target profile
- [ ] Every message says what's wrong and how to fix it in one sentence, in plain words a designer understands
- [ ] Errors vs warnings distinguished

## Out of scope
- Implementing anything.

## When done
Write .agents/handoff/DES-6.md and stop.
