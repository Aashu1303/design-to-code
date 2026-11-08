# DES-45 handoff

Author: Codex · Branch: `codex/DES-45` · Date: 2026-11-08

## Changes

- `95a199a`: report composed↔native conversions once as `component-changed` DS records; text says “AttributeRow is now a library component” / “…is now composed”. Suppress template expansion churn and same-type instance swaps; suppress property records whose displayed values are equal while still traversing component-reference elements.
- `d34f105`: regression coverage for both conversion directions, preserved authored slot edits/removals, and nested component-reference edits; document behavior and history filtering.
- JSON contract stays version 1. Existing kinds and payload shapes remain unchanged; conversion records retain full semantic before/after declarations.
- Regression fixture copies all DAC declarations and DTCG tokens from DES-43 (`b350c25`) and its parent, joining DAC files under one use declaration. It reproduces three conversions, repeated instances, and `EmptyState.noAttributes` reference noise. Existing fixtures additionally assert no parenthesized arrow has identical sides.

## Verification

Compiler tests passed after each implementation step (326 then 328 tests). Final verification uses Node **26.13.0** from `.nvmrc` and pnpm **12.16.1**. The shell initially had Node 26.12.0; downloaded the pinned runtime into `/private/tmp/des45-npm-cache` and reran all required gates with it on PATH.

- `pnpm test`: passed, 563 tests across 29 files, including 328 compiler tests.
- `pnpm lint`: passed.
- `pnpm typecheck`: passed.
- `pnpm format:check`: passed.
- `git diff HEAD~2 --check`: passed before handoff commit.

Requested command, `pnpm exec dac log ListingDetail fixtures/listing -n 5`:

```text
828fe8a 2026-11-02 Aashutosh Agrawal  DES-9: address Codex review of spec v0.2
    parent does not compile; no design diff
```

The DES-43 conversion now produces zero screen lines (previously 22); no `AttributeRow → AttributeRow` or `EmptyState.noAttributes → EmptyState.noAttributes` remains. `@dac/history` filters to records with `screen === ListingDetail`, so the DS-only conversion commit is omitted. Changing that filter is outside the allowed files. This satisfies at most one screen-log line per converted component; the DS changes are visible in the project diff.

`pnpm exec dac diff b350c25^ b350c25 fixtures/listing`:

```text
Design system: AttributeRow is now a library component
Design system: EmptyState is now a library component
Design system: HostCard is now a library component
```

## Decisions and open questions

- Treat expanded component bodies as implementation detail during a native/composed conversion. Compare authored slot children directly under their owner on both sides so slot edits/removals survive the conversion.
- A conversion is one DS text line even when its declaration also changes; the JSON record preserves the full change for consumers.
- Lead may consider a separate history ticket to include relevant DS changes in screen histories. No changes made to history, CLI, shared handoff, or decisions.

## Review

Pending Claude cross-review by the lead. No agents or subagents started. Lead owns cross-review, merge, `docs/handoff.md`, and Linear updates.
