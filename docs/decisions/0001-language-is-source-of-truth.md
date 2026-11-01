# 0001: The language is the source of truth; Figma is an output

- Status: accepted
- Date: 2026-10-31
- Decided by: Aashutosh

## Decision

Designers and AI author screens in the language. The compiler produces a live preview and Figma frames built from the team's library. Figma edits do not sync back in the MVP.

## Why

An extractor (Figma → text) keeps Figma as the source and makes people maintain two things. Making the text primary lets AI work on small files, gives git history for free, and lets the master design be regenerated instead of maintained.

## Consequences

- We need a live preview so designers rarely read raw text.
- Figma export must use real library instances, or designers won't trust it.
- No canvas of our own. Ideation that wants a canvas can still happen in Figma.
