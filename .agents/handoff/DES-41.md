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

Reviewer: claude. Scope: `docs/errors.md` vs `.agents/tasks/DES-41.md`, `AGENTS.md`, `docs/spec.md` v0.2 (2.6–2.7, 3.2–3.3, 4, 8, 10, 11, 13), decisions 0003 and 0005. Read-only review. **Verdict: approve, no blocking findings.**

Checked and OK:
- Every brief case has a code: comma (DAC015); variant duplicate / named like a prop / undeclared prop (DAC016–018); native root / native+extends / missing root (DAC019–021); slot children on no-slot component, typed-slot mismatch, `children:` property, marker missing / repeated / without slot, wrong slot name, multiple slots (DAC022–029); mixed screen-variant body, inherited state id missing, name/base mismatch (DAC030–032); variant-of-variant split out as DAC033, DAC013 narrowed to component inheritance only.
- Frames: scripted check of all 34 (DAC001–033, DAC100). Source line matches the excerpt, gutter width is `len(line)+3`, caret column equals header column, and the underlined text is the intended token in every case (e.g. DAC015 `,`, DAC020 `native`, DAC033 `Home.empty`).
- Excerpts are valid apart from the intended failure under the stated context (checked grammar, reserved words, body order, required props, token/type assumptions).
- Messages are each one sentence with a semicolon-joined repair; codes are distinct and none contradicts spec v0.2. DAC001–DAC014 keep their meaning.
- DES-6 findings addressed: template gutter now matches examples (2); DAC002/004/011 reworded, "explicit id" gone (3); DAC010 no longer suggests `go Home` from Home (6); warning range DAC1xx reserved and DAC100 assigned with an example (5).
- Status line and title updated to v0.2. Only `docs/errors.md` and this handoff changed.

Findings:
1. **non-blocking** — DAC010 hint "Add screen Checkout ... before using it here" implies declaration order matters; spec §3 says declarations are in any order and §13 item 15 says names resolve across files. Suggest "Add a screen named Checkout with targets: [ios/iphone-15] in any file of the project."
2. **non-blocking** — A `children` marker outside a non-native component body (in a screen, under an instance, or in a `native` component) has no code. Spec §3.2.4 says the marker appears "nowhere else". Add a scope note that DAC027 covers these (message naming the screen/instance), or a separate code.
3. **non-blocking** — DAC100's message states the problem but not a repair, contrary to the catalog's own rule (line 20). The hint also reads as two overlapping options. Suggest message "Prop md has the same name as the spacing token md, so md inside Spaced means the prop; rename the prop if you meant the token." and hint "Rename the prop to spacing and change gap: md to gap: spacing."
4. **non-blocking** — Remaining jargon a designer may not follow: "derived" (DAC021), "root tree" (DAC025), "replacement tree" / "body form" (DAC030, DAC031), "Slot content cannot be assigned ... on an instance" (DAC024), "bare" (DAC100). Suggestions: DAC021 "Tag is not native and does not extend another component, so it needs one top element; add it after its props."; DAC024 "Panel's children go underneath it as elements, not in a children: property; write IconButton on its own line."; DAC030 "Home.empty both changes elements by id and lists new elements; use only one of the two."
5. **non-blocking** — DAC031 message says "restore that id", but the replacement tree never had it. Use "add id: content to an element in Home.empty".
6. **non-blocking** — Scope note for DAC005/DAC006 says they apply to "override properties"; a variant line also overrides a default, so DAC005 vs DAC018 is ambiguous for fixture authors. State that variant lines use DAC018 for unknown props (and DAC006 for wrong types), and DAC005 covers state/screen-variant override groups.
7. **non-blocking** — DAC017 message does not say why the name is refused. Suggest "A variant cannot use the same name as a prop, and Tag has a prop named label; rename this variant."
8. **non-blocking** — DAC033 fires at parse time for any dotted base, but the message asserts `Home.empty` is a variant even if it does not exist. Fine for now; consider "extends must name a base screen, not Home.empty" so it stays true.
9. **non-blocking** — Curly apostrophes (`’`) in DAC019 and DAC020 hints (and one scope note). All other exact strings are ASCII; fixtures will compare exact text. Use `'`.
10. **non-blocking** — Example context does not state that `Toolbar` and `Panel` have no required props; DAC023/DAC024 rely on it. One clause fixes it.
11. **non-blocking** — Status line says "Open spec questions remain with DES-9"; DES-9 has landed and the remaining items are spec §13 "Still open". Point there instead.
12. **non-blocking** — No code for `native` declared outside DS source (spec §3.2.3) or for `screen X extends Y` without a dot. Not in the brief; note for a later catalog pass.

## Review resolution

Addressed Claude findings 1–11: removed the declaration-order implication from DAC010; extended DAC027 scope to markers outside non-native component definitions; clarified the DAC100 repair and hint; simplified DAC021/DAC024/DAC025/DAC030/DAC031 wording; changed DAC031 to ask for a new id; separated DAC005/DAC018 scope and retained DAC006 for type errors; explained the DAC017 name collision; made DAC033 wording independent of dotted-base resolution; replaced curly apostrophes; stated Toolbar/Panel required-prop assumptions; linked remaining spec questions to §13 Still open. Finding 12 remains deferred by the lead.

All 34 frames rechecked against excerpt source, line/column, gutter and span bounds; passed. `git diff --check` passed. Changes are wording and scope notes only; the previously passing repository checks were not rerun. No agents started.
