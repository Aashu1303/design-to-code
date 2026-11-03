# Handoff: DES-41

Agent: codex   Branch: codex/DES-41   Commit: the commit containing this handoff (`git log -1 --oneline`)

## What changed

Updated `docs/errors.md` to spec v0.2. Added DAC015–DAC033 for commas, component variants, native declarations, slots and projection markers, replacement screen trees, missing inherited state ids, screen/base name mismatch, and screen variant inheritance. DAC013 now covers component inheritance only. Added DAC100 for prop/token shadowing and reserved DAC1xx for warnings.

Fixed the rendering-template gutter, simplified DAC002/DAC004/DAC011 and id wording, removed the self-navigation hint in DAC010, and documented the extra DS assumptions. Existing DAC001–DAC014 meanings remain intact. No implementation, fixtures, spec, decisions, or lead-owned handoff files changed; no agents started.

## Decisions made

- Used a separate code per requested failure, including separate missing/repeated/unexpected projection-marker errors.
- DAC029 takes precedence over secondary slot-name/marker errors when a component declares multiple slots, to isolate the primary failure.
- DAC031 points to the inherited state's id in its original source and identifies the replacement variant in the message.
- DAC033 reports the attempted dotted screen base at parse time, consistent with the grammar accepting only a base name after extends.
- Native declaration examples are DS source; native capability is not granted to ordinary project files.

## Open questions

- No new language-semantics questions. Typed-slot subtype acceptance remains as documented in spec v0.2: exact component and its variants only.
- Claude cross-review is pending for the lead to arrange; this worker did not start another agent.
- Available Node is v26.12.0, while `.nvmrc` pins v26.13.0. All checks passed on the available version; exact pinned-version confirmation remains for lead/CI.

## How to verify

- Compare the catalog with `.agents/tasks/DES-41.md`, spec sections 2.6–2.7, 3.2–3.3, 10–11 and 13, and decisions 0003/0005.
- A temporary script checked all 34 diagnostic frames against their excerpt source, header line/column and gutter alignment; passed. No verification script was added to the repository.
- `pnpm test`: passed (six scaffold tests).
- `pnpm lint`: passed.
- `pnpm typecheck`: passed.
- `pnpm format:check`: passed (repository command excludes Markdown).
- `git diff --check`: passed.
- Dependencies installed with the frozen lockfile after the sandbox DNS failure; no tracked dependency files changed.

## Review

Pending Claude cross-review.
