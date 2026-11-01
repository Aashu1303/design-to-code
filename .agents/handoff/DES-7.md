# Handoff: DES-7

Agent: claude   Branch: claude/DES-7   Commit: see `git log -1` on branch

## What changed
- `fixtures/listing/ds/tokens/{color,type,spacing,radius}.json`: W3C Design Tokens.
- `fixtures/listing/ds/components/*.dac`: NavBar, Button, IconButton, Text, Label, ImagePager, AttributeRow, HostCard, EmptyState, Sheet.
- `fixtures/listing/ds/profiles/*.dac`: ios/iphone-15, android/compact, web/desktop.
- `fixtures/listing/screens/*.dac`: ListingList, ListingDetail (+ `saved` state), ListingDetail.empty, ContactSheet.
- `fixtures/listing/NOTES.md`: 17 proposed spec changes.
- Nav: ListingList → ListingDetail → ContactSheet (sheet) → back; list row 3 → `ListingDetail.empty`.

## Decisions I made
- Files are parse-valid per spec section 10, not all validator-valid. Variants, native/leaf components and child slots cannot be declared in v0.1 (NOTES 1-3), so leaf components are props-only and variants are a `# variants:` comment.
- `ListingDetail.empty` only overrides `attributes.divider`; removing children is inexpressible (NOTES 8).
- Profile files named `ios-iphone-15.dac` etc. since `/` is not a filename char.

## Review response
- Tokens converted to DTCG 2025.10. NOTES relabelled (gap/observation/proposal), gaps 18-19 added, validity caveat widened.
- Lead accepted the spec-level blockers (variants, native components, slots, empty variant) as pending fixtures, resolved in DES-9. No fixture syntax invented for them; `ListingDetail.empty` stays a placeholder and does not demonstrate an empty screen.

## Open questions
See NOTES.md; blocking: 1, 2, 3, 8.

## How to verify
- Hand-parse each `.dac` against `docs/spec.md` section 10 (no parser exists).
- `git diff main --stat` shows only `fixtures/listing/**` and this file.
- Tokens are valid JSON.

## Review

Codex cross-review, 2026-11-02, against `main...claude/DES-7`, the brief and AGENTS.md. Changes stay within the brief plus its required handoff. No source/spec/decision edits made by the reviewer.

- **blocking — Token format does not meet the W3C Design Tokens acceptance criterion.** All four files parse as JSON, but `ds/tokens/spacing.json:4-8` and `radius.json:4-7` use string dimensions, `type.json:6,9,12` uses string font sizes and omits required `letterSpacing`, and `color.json:4-10` uses hex strings instead of color objects. NOTES.md:3 silently selects a 2021 draft; the brief/plan do not pin that draft. Use the stable DTCG 2025.10 format (dimension objects, complete typography values, color objects), or obtain an explicit project decision pinning an older format. References: [format sections 8.2 and 9.8](https://www.designtokens.org/tr/2025.10/format/), [color format](https://www.designtokens.org/tr/2025.10/color/).
- **blocking — The DS is parse-valid but not spec-valid, as NOTES 1-6 partly acknowledge.** Seven props-only components violate section 3.2's required root; variant comments declare no variants; NavBar/Sheet have no declared child acceptance; Button/IconButton have no declared action acceptance; prop types have no definitions. Consequently the “every file follows docs/spec.md exactly” and working component-variant criteria are not met. These are real spec limitations, not reasons to invent fixture syntax. Resolve through DES-9 or explicitly accept these as pending fixtures before treating DES-7 as complete. NOTES.md:5 also understates the validation gaps by limiting them to 1-3; action/type gaps 4-6 matter too.
- **blocking — The empty attributes acceptance criterion remains unimplemented.** `screens/ListingDetail.empty.dac:4-5` only disables dividers; it inherits all three AttributeRow children and cannot activate the empty fallback. NOTES 8 correctly identifies the limitation. Resolve variant tree editing in DES-9, or explicitly defer this criterion; do not describe this as a demonstrated empty screen.
- **blocking — Missing gap: empty component references cannot satisfy required props.** `ds/components/EmptyState.dac:6-7` requires `title` and `body`, while `ListingDetail.dac:32` and `ListingList.dac:12` use prop-less `EmptyState.noAttributes` / `.noListings` references. Section 4.1 explicitly gives component references no props. Even after declaring variants, they need defaults for both fields (including realistic empty-state copy), or the spec must define how fallback props are supplied. Log this separately from variant declaration syntax; current NOTES misses it.
- **non-blocking — NOTES mixes genuine gaps with settled rules and observations.** Items 1-9 identify real limitations/ambiguities (7's unused badge is real; its proposed remedy needs separate review). Items 11/14 expose file-discovery conventions still open under Q15. Item 10 is a pattern preference: section 5 already allows actions on Stack/Row children of List; no new permission is needed. Items 12, 15, 17 describe explicitly supported syntax, 13 describes the deliberate no-binding constraint, and 16 proposes canonicalization rather than fixing an ambiguity in accepted values. Label these accordingly rather than claiming 17 proposed spec changes.
- **non-blocking — NOTES 7's proposed implicit omission needs decision review.** Suppressing an element according to a prop value introduces conditional rendering semantics. Calling it “pure absence” does not establish compliance with decision 0002. Carry this question into the RFC/human decision process before adopting it; the current fixtures themselves introduce no logic.
- **non-blocking — Missing gap: token/DS loading and resolution are unspecified.** The fixture tree supplies grouped token paths (`spacing.md`, `color.secondary`, `type.body`) but uses bare names (`md`, `secondary`) and a DS pin (`acme-ds@3.2`) without a package manifest or mapping rule. Sections 3.1/4.1 defer resolution to DS types and Q15 leaves discovery open. Log how this directory registers that name/version and how typed bare values select token groups; file naming notes alone do not cover it.

Verification: hand-parsed all 17 `.dac` files (10 components, 3 profiles, 4 screens) against section 10 and lexical rules: two-space nesting, props before children, valid names/literals/lists, component props/root ordering, profile groups, screen variant groups and final state blocks all parse. Navigation targets exist; `save`/`attributes` groups address explicit screen ids; targets reference the three supplied profiles. List → detail → ContactSheet as sheet → back is wired; saved state sets heart-filled. All four token files passed Python `json.loads`; `git diff --check main...claude/DES-7` passed. No compiler exists to validate these semantics. No test/lint/typecheck run: this review changes documentation only and the branch adds data fixtures, not executable code.
