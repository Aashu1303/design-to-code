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

## Open questions
See NOTES.md; blocking: 1, 2, 3, 8.

## How to verify
- Hand-parse each `.dac` against `docs/spec.md` section 10 (no parser exists).
- `git diff main --stat` shows only `fixtures/listing/**` and this file.
- Tokens are valid JSON.

## Review
