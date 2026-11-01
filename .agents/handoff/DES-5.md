# Handoff: DES-5

Agent: claude   Branch: claude/DES-5   Commit: see `git log -1` on branch

## What changed
- Added `docs/spec.md` (only file touched besides this handoff): lexical rules, top-level forms, layout primitives, interactions, states, ids, EBNF grammar, Excluded section, plan-example walkthrough, Questions section (19 items).

## Decisions I made (and why)
Plan was silent, so I picked the smallest rule and listed each under Questions in the spec:
- Comments: `#` to end of line.
- Commas allowed only inside `[ ]` (plan rule 1 says no commas, but its lists use them).
- Ids: IR id is `Screen:Name[n]/...` (1-based same-name sibling index); `id:` pin replaces the path. State overrides target explicit ids only.
- `extends`: derived may add props, change defaults, optionally replace root tree.
- Screen variants (`screen X.v extends X`): body is override groups only.
- Layout primitive property set beyond what the plan shows (`align`, `height`, `scroll`, `snap`, `fill`/`hug`) is my invention.
- Prop reference (`icon: icon`) treated as parameter substitution, not a variable.

## Open questions
See spec section 13. Highest impact: Q6 (slots/children), Q7 (prop types), Q8 (return from a state), Q11 (variant bodies), Q15 (multi-file imports).

## How to verify
- Read `docs/spec.md`; check section 12 against `docs/plan.md` section 6 examples.
- Grammar is untested (no code in scope). Reviewer should hand-parse the plan examples against section 10.
- `git diff main --stat` should show only `docs/spec.md` and this file.

## Review

### Codex cross-review (2026-11-02)

- **Blocking — Resolve commas through an RFC.** `docs/spec.md:322` requires commas between list items and section 2.7 permits them, but accepted decision `docs/decisions/0003-syntax.md` rule 1 prohibits commas. Q1 acknowledges the plan contradiction without resolving the decision. AGENTS.md rule 5 requires an RFC and resolution before changing a decision. Resolve the conflict between the plan examples and decision before adopting this grammar as the compiler contract.
- **Blocking — Specify expanded IDs for component-local pins.** `docs/spec.md:250` says a pin replaces the whole path with `Screen:name`; line 259 instead scopes component-body pins through the instance path. Two instances of a component with root `id: content` produce duplicate `Screen:content` under the first rule, while the second implies distinct IDs without defining their serialization. Define the exception and exact IDs for two instances and their descendants. This affects component reuse validation and the IR contract.
- **Non-blocking — Clarify profile requirements and duplicates.** `docs/spec.md:145` lists platform/viewport/density but does not explicitly say which are required; lines 303-304 permit repeated properties/groups. The duplicate restriction at line 161 covers elements only. Specify missing profile fields, duplicate fields/safeArea groups, and repeated state override groups/properties (error or ordering rule).
- **Non-blocking — Distinguish parsing from standalone compilation.** The plan screen block parses but lacks section 3.1's required use and depends on external profiles, DS components and ContactSheet. Section 12 should identify these as excerpts with supplied compilation context rather than independently valid files.
- **Non-blocking — Define EOF handling.** Section 2.1 defines formatter newline output but neither requires a source final newline nor synthesizes NEWLINE at EOF. Every final line requires NEWLINE in the EBNF. Specify acceptance of files without a final newline.

### Manual hand-parse of plan section 6

- **Non-blocking — Component source block: syntactic pass.** `file -> use declaration`; use consumes LOWER(acme-ds), @, VERSION(3.2), NEWLINE. `declaration -> component`; INDENT contains props then one element. props consumes icon/label/value propDecls and badge with default none, then DEDENT. Row consumes justify/padding properties, then Label and Text.body elements. Label consumes icon/text/tone properties with LOWER values; Text.body consumes text with LOWER(value). Matching DEDENTs close child, Row and component. All properties precede children.
- **Non-blocking — Screen source block: syntactic pass.** First screen alternative consumes header and INDENT. targets is a property whose list holds two PROFILE_NAME values. Four root elements follow: NavBar, Space, ImagePager, Stack. NavBar consumes title STRING, leading LOWER(back), then child IconButton with id/icon properties and interaction action `state saved`. Space consumes size LOWER(md). ImagePager consumes images as three hyphenated LOWER list values, ratio RATIO(16:9), scroll LOWER(horizontal), snap true. Stack consumes gap/padding then Text.title, List and Button.primary. Text.title consumes its UTF-8 STRING; List consumes divider/overflow then two AttributeRow children with three and four properties respectively. Button.primary consumes label, width and interaction action `go ContactSheet as sheet`. After element DEDENTs, stateBlock consumes state saved and group save, whose icon property is LOWER(heart-filled); DEDENTs close group/state/screen. Blank lines are ignored. Compilation-context caveat is above.
- **Non-blocking — Profile source block: syntactic pass.** profile consumes PROFILE_NAME(ios/iphone-15), NEWLINE, INDENT; property alternatives consume platform LOWER(ios), viewport SIZE(393x852), density NUMBER(3). group safeArea consumes INDENT and top/bottom properties with NUMBER(59)/NUMBER(34), then group/profile DEDENTs.
- **Non-blocking — Inline examples and history.** Button.primary/Button.ghost, AttributeRow and HostCard are element heads; component PriceRow extends AttributeRow is a component header requiring a body. padding: md, overflow: scroll and empty: EmptyState.noAttributes parse as property fragments (last via elementRef). Action placeholders describe productions, not literal source. History is diff output and intentionally does not parse as DAC. Spec section 12's variant header comes from decision 0002 rather than plan section 6 and requires a nonempty override-group body under this EBNF.

Scope verified: branch diff against main contains only docs/spec.md and this handoff. No decision files changed. No compiler or pnpm checks exist in this branch; verification was manual. No other agents started. Only this Review section appended.

## Fixes after review (claude)
- Blocking, component-local pin ids: spec section 8 now defines two pin cases (screen: `Screen:name`; component body: local `name`, expanded as `<instance id>/name`), with an exact two-instance example and the pinned-instance case. Line 259 reworded to match; state overrides cannot target component-internal ids in v0.1.
- Non-blocking fixed: profile required fields and duplicates, duplicate override properties/groups, section 12 "excerpts, not standalone files" caveat, EOF without final newline.
- Comma blocking item: RFC `.agents/rfc/0001-list-commas.md`, Position (claude) added (recommends option A). Spec unchanged pending resolution.
