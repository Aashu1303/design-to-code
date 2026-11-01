# Compiler error catalog v0.1

Status: DES-6 proposal for the draft [language spec](spec.md); no compiler implementation is included. These codes cover the required initial cases, not every possible language error. Spec questions remain for DES-9; this catalog does not resolve them or change decisions.

## Diagnostic format

A diagnostic has `file`, `line`, `column`, `code`, `severity`, `message`, `hint`, and `frame`. The file is relative to the compilation root when possible; line and column are 1-based. Columns count Unicode code points in the original line, not bytes or rendered width. CRLF counts as one line break. A frame shows the offending source line and a caret span under the offending text; indentation errors underline the leading whitespace. Spans are at least one character wide, including at end of line. For display only, a tab is shown as `→` occupying one column; locations still refer to the original text.

Plain-text rendering (the examples below show exact messages and hints):

```text
{file}:{line}:{column}: {severity} {code}: {message}
  {line} | {source line}
       | {spaces to column}^{remaining span}
  Hint: {hint}
```

The message is one sentence stating the problem and a repair in plain words; the hint gives the concrete edit. Component names, property names, token names, and valid choices are filled from the active design system and compilation. Suggested replacements must exist and have the required type; if there is no clear replacement, ask the author to choose a declared name rather than inventing one. Lists of choices use declaration order. Diagnostic codes stay attached to their meaning when wording improves.

Follow spec §11: lex → parse → resolve the design system → resolve declarations and inheritance → check elements, variants, properties, types, tokens and required props → check ids → check actions and states → emit IR. Report the first failure within a phase in source order and avoid follow-on errors caused by that failure. For token-only properties, a raw literal uses DAC007; an unrecognised token name uses DAC008; other incompatible value kinds use DAC006. An unknown component uses DAC004 before checking its variant or properties. For duplicate ids, point at the second occurrence and include the first location in the hint.

## Errors and warnings

All DAC001–DAC014 diagnostics below have severity `error`: compilation fails and emits no usable IR. A warning has severity `warning`, explains a non-blocking concern, and permits IR output when there are no errors. No warning codes are assigned in this initial catalog: the draft spec defines no warning conditions. Unknown design-system names, raw spacing values, and invalid references must never be downgraded to warnings. Blank lines, trailing spaces, and a missing final newline are accepted by the spec and do not trigger these errors.

## Example context

Each bad input is an independent excerpt from `example.dac`; line numbers start at 1 in that excerpt. Shared setup is external context, not hidden lines prepended to the excerpt:

- The file has resolved `use acme-ds@3.2` before checking these excerpts.
- The compilation contains profile `ios/iphone-15`, with valid platform, viewport and density; it contains no `ios/iphone-16` profile.
- For these examples only, the resolved design system provides `Button` with optional variants `primary` and `secondary`, required text property `label`, no `lable` property, and no `Buton` component. Its spacing tokens are `xs`, `sm`, `md`; no `roomy` token exists. These are diagnostic test assumptions, not a definition of the sample DS owned by DES-7.
- Layout primitives have the properties in spec §5. `Text` is a supported component prop type. There are no declarations beyond the shared setup and the excerpt, so `Checkout` is absent.

Each excerpt isolates its named failure with this context. Literal tab input in DAC002 is supplied by the escape notation explained there. Future failing fixtures should include the shared setup explicitly and adjust locations accordingly.

## Catalog

### DAC001 — Bad indentation

Rule: spec §2.2. Severity: `error`.

Bad input:

```dac
screen Home
   targets: [ios/iphone-15]
```

Exact diagnostic:

```text
example.dac:2:1: error DAC001: This line starts with 3 spaces; use 2 spaces for each level of nesting.
  2 |    targets: [ios/iphone-15]
    | ^~~
  Hint: Remove one leading space from this line.
```

### DAC002 — Tab used

Rule: spec §2.1. Severity: `error`.

Bad input:

```dac
screen Home
→targets: [ios/iphone-15]
```

Here `→` represents one literal U+0009 tab; replace that marker with a tab for the bad input (`screen Home\n\ttargets: [ios/iphone-15]` in escaped notation).

Exact diagnostic:

```text
example.dac:2:1: error DAC002: This line contains a tab outside text or a comment; replace the tab with spaces and use 2 spaces per level.
  2 | →targets: [ios/iphone-15]
    | ^
  Hint: Replace the leading tab with two spaces.
```

### DAC003 — Property after child

Rule: spec §4. Severity: `error`.

Bad input:

```dac
screen Home
  targets: [ios/iphone-15]
  Stack
    Space
      size: sm
    gap: md
```

Exact diagnostic:

```text
example.dac:6:5: error DAC003: The gap property comes after a child in Stack; move it above the first child.
  6 |     gap: md
    |     ^~~
  Hint: Move gap: md above Space, keeping its four leading spaces.
```

### DAC004 — Unknown component

Rule: spec §4. Severity: `error`.

Bad input:

```dac
screen Home
  targets: [ios/iphone-15]
  Buton
```

Exact diagnostic:

```text
example.dac:3:3: error DAC004: Buton is not a component in this design system or file set; use Button or declare a component named Buton.
  3 |   Buton
    |   ^~~~~
  Hint: Replace Buton with Button.
```

### DAC005 — Unknown property

Rule: spec §4. Severity: `error`.

Bad input:

```dac
screen Home
  targets: [ios/iphone-15]
  Button
    lable: "Save"
```

Exact diagnostic:

```text
example.dac:4:5: error DAC005: Button has no property named lable; use label instead.
  4 |     lable: "Save"
    |     ^~~~~
  Hint: Rename lable to label.
```

### DAC006 — Wrong property type

Rule: spec §4.1. Severity: `error`.

Bad input:

```dac
screen Home
  targets: [ios/iphone-15]
  Button
    label: true
```

Exact diagnostic:

```text
example.dac:4:12: error DAC006: Button.label needs text, but true is a true-or-false value; put the label in double quotes.
  4 |     label: true
    |            ^~~~
  Hint: Replace true with "Save".
```

### DAC007 — Raw value where a token is expected

Rule: spec §3.4, §5. Severity: `error`.

Bad input:

```dac
screen Home
  targets: [ios/iphone-15]
  Stack
    gap: 16
```

Exact diagnostic:

```text
example.dac:4:10: error DAC007: Stack.gap needs a spacing token, but 16 is a raw number; use a named spacing token such as md.
  4 |     gap: 16
    |          ^~
  Hint: Replace 16 with md.
```

### DAC008 — Unknown token

Rule: spec §4.1, §5. Severity: `error`.

Bad input:

```dac
screen Home
  targets: [ios/iphone-15]
  Stack
    gap: roomy
```

Exact diagnostic:

```text
example.dac:4:10: error DAC008: roomy is not a spacing token in acme-ds@3.2; choose xs, sm, or md for Stack.gap.
  4 |     gap: roomy
    |          ^~~~~
  Hint: Replace roomy with md.
```

### DAC009 — Unknown variant

Rule: spec §4. Severity: `error`.

Bad input:

```dac
screen Home
  targets: [ios/iphone-15]
  Button.loud
    label: "Save"
```

Exact diagnostic:

```text
example.dac:3:10: error DAC009: Button has no variant named loud; choose primary or secondary, or remove .loud.
  3 |   Button.loud
    |          ^~~~
  Hint: Replace Button.loud with Button.primary.
```

### DAC010 — Unknown screen in go

Rule: spec §6. Severity: `error`.

Bad input:

```dac
screen Home
  targets: [ios/iphone-15]
  Stack
    on tap: go Checkout
```

Exact diagnostic:

```text
example.dac:4:16: error DAC010: Checkout is not a screen in this compilation; declare screen Checkout or choose an existing screen for go.
  4 |     on tap: go Checkout
    |                ^~~~~~~~
  Hint: Add a screen Checkout declaration with its targets, or change Checkout to Home.
```

### DAC011 — Unknown id in state

Rule: spec §3.3, §8. Severity: `error`.

Bad input:

```dac
screen Home
  targets: [ios/iphone-15]
  Stack
    id: content
  state saved
    missing
      gap: md
```

Exact diagnostic:

```text
example.dac:6:5: error DAC011: State saved cannot find an explicit id named missing on screen Home; use content or add id: missing to an element on Home.
  6 |     missing
    |     ^~~~~~~
  Hint: Replace the override group name missing with content.
```

### DAC012 — Duplicate id

Rule: spec §8. Severity: `error`.

Bad input:

```dac
screen Home
  targets: [ios/iphone-15]
  Stack
    id: content
  Row
    id: content
```

Exact diagnostic:

```text
example.dac:6:9: error DAC012: The id content is already used on screen Home; give this element a different id or remove its id property.
  6 |     id: content
    |         ^~~~~~~
  Hint: Rename the second content to footer; the first is at example.dac:4:9.
```

### DAC013 — Two-level extends

Rule: spec §3.2. Severity: `error`.

Bad input:

```dac
component BaseCard
  Stack
component Card extends BaseCard
  props
    label: Text = "Card"
component FeaturedCard extends Card
  props
    badge: Text = "Featured"
```

Exact diagnostic:

```text
example.dac:6:32: error DAC013: FeaturedCard extends Card, which already extends BaseCard; extend BaseCard directly so inheritance stays one level deep.
  6 | component FeaturedCard extends Card
    |                                ^~~~
  Hint: Replace Card after extends with BaseCard and declare any Card defaults needed by FeaturedCard.
```

### DAC014 — Unknown target profile

Rule: spec §3.3–3.4. Severity: `error`.

Bad input:

```dac
screen Home
  targets: [ios/iphone-16]
```

Exact diagnostic:

```text
example.dac:2:13: error DAC014: ios/iphone-16 is not a target profile in this compilation; use ios/iphone-15 or declare profile ios/iphone-16.
  2 |   targets: [ios/iphone-16]
    |             ^~~~~~~~~~~~~
  Hint: Replace ios/iphone-16 with ios/iphone-15.
```

## Scope notes for fixture authors

- DAC001 also covers jumping more than one nesting level, an unmatched dedent, and a missing required indented body; describe the actual indentation and the required enclosing level in the one-sentence message rather than calling every case an odd space count.
- DAC002 applies outside strings and comments only; tabs inside either are accepted by spec §2.1.
- DAC003 also applies to screen properties written after screen elements; name the containing screen and move the property before its first element.
- DAC005 and DAC006 apply to user component props and override properties as well as DS properties, using the resolved declaration's names and types.
- DAC011 also applies to screen-variant override groups; name the variant and its base screen, and offer explicit screen-level ids only, never generated paths or pins inside component bodies.
- DAC012 checks screen pins within one screen and component-body pins within one component body; for a body collision, name that component instead of a screen, and do not flag separate instances' expanded ids as duplicates.
- DAC013's example is component inheritance; a screen variant of a variant is also invalid under spec §3.3 and should explain that its base must be a base screen. It is not permission to add another level of inheritance.
