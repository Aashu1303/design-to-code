# 0003: Indentation syntax, named properties, shallow OOP

- Status: accepted
- Date: 2026-11-01
- Decided by: Aashutosh

## Decision

1. 2-space indentation defines nesting. No braces or semicolons. Commas only as item separators inside `[ ]` list literals; a comma anywhere else is a syntax error. (Amended 2026-11-02, RFC 0001, approved by Aashutosh.)
2. `Capitalized` words are elements (DS components or layout primitives); `lowercase: value` lines are properties.
3. Properties come before children. One property per line, always block form.
4. Every property is named. No positional arguments.
5. Variants use a dot: `Button.primary`.
6. Strings quoted, tokens bare, lists in brackets.
7. Object model (amended by 0005: variants, native components, slots): `component` (class, typed `props` with defaults), instances (objects), variants (polymorphism), `extends` one level only, composition preferred.

## Why

People will read and fix files by hand; positional arguments aren't intuitive. One fact per line makes diffs and AI edits single-line changes. Deep inheritance makes styles hard to trace.

## Rejected

- YAML as the authoring format (fine for machines, worse for humans).
- One-line positional instances (`AttributeRow bed "Bedrooms" "2"`).
- Loops (see 0002).

## Open

A single short property on the same line (`Space md`) may be allowed later, at most one property. Decide via RFC.
