# Compiler error catalog v0.3

Status: DES-41 catalog for [language spec v0.2](spec.md), plus DAC038-DAC050 from the DES-14 compiler (v0.3). Each code has a failing fixture in `fixtures/errors/`. These codes cover the initial cases and later additions, not every possible language error. Open spec questions remain in [spec §13, Still open](spec.md#still-open); this catalog does not resolve them or change decisions.

## Diagnostic format

A diagnostic has `file`, `line`, `column`, `code`, `severity`, `message`, `hint`, and `frame`. The file is relative to the compilation root when possible; line and column are 1-based. Columns count Unicode code points in the original line, not bytes or rendered width. The displayed `line:column` uses code points; the machine-readable `range` (shared with the IR and the language server) counts columns and offsets in UTF-16 units. CRLF counts as one line break. A frame shows the offending source line and a caret span under the offending text; indentation errors underline the leading whitespace. Spans are at least one character wide, including at end of line. For display only, a tab is shown as `→` occupying one column; locations still refer to the original text.

Plain-text rendering (the examples below show exact messages and hints):

```text
{file}:{line}:{column}: {severity} {code}: {message}
  {line} | {source line}
{gutter}| {spaces to column}^{remaining span}
  Hint: {hint}
```

For each frame, `{gutter}` is `len(str(line)) + 3` spaces, matching the width before `|` on the source line; `{spaces to column}` is `column - 1` spaces. A span of N characters renders as `^` followed by N − 1 tildes.

The message is one sentence stating the problem and a repair in plain words; the hint gives the concrete edit. Component names, property names, token names, and valid choices are filled from the active design system and compilation. Suggested replacements must exist and have the required type; if there is no clear replacement, ask the author to choose a declared name rather than inventing one. Lists of choices use declaration order. Diagnostic codes stay attached to their meaning when wording improves.

Follow spec §11: lex → parse → resolve the design system → resolve declarations and inheritance → check elements, variants, properties, types, tokens and required props → check ids → check actions and states → emit IR. Report the first failure within a phase in source order and avoid follow-on errors caused by that failure. For token-only properties, a raw literal uses DAC007; an unrecognised token name uses DAC008; other incompatible value kinds use DAC006. An unknown component uses DAC004 and skips variant and property validation on that instance. Independent child elements and action targets are still checked. For duplicate ids, point at the second occurrence and include the first location in the hint.

## Errors and warnings

All DAC001–DAC052 diagnostics below have severity `error`: compilation fails and emits no usable IR. A warning has severity `warning`, explains a non-blocking concern, and permits IR output when there are no errors. DAC001–DAC099 are reserved for errors; DAC100–DAC199 (DAC1xx) are reserved for warnings. DAC100 is the first warning, for a prop name that shadows a token (spec §3.2 and §13 item 4). Unknown design-system names, raw spacing values, and invalid references must never be downgraded to warnings. Blank lines, trailing spaces, and a missing final newline are accepted by the spec and do not trigger these errors.

## Example context

Each bad input is an independent excerpt from `example.dac`; line numbers start at 1 in that excerpt. Shared setup is external context, not hidden lines prepended to the excerpt:

- The file has resolved `use acme-ds@3.2` before checking these excerpts.
- The compilation contains profile `ios/iphone-15`, with valid platform, viewport and density; it contains no `ios/iphone-16` profile.
- For these examples only, the resolved design system provides `Button` with optional variants `primary` and `secondary`, required text property `label`, no `lable` property, and no `Buton` component. Its spacing tokens are `xs`, `sm`, `md`; no `roomy` token exists. These are diagnostic test assumptions, not a definition of the sample DS owned by DES-7.
- Layout primitives have the properties in spec §5. `Text` is a supported component prop type. There are no declarations beyond the shared setup and the excerpt, so `Checkout` is absent.
- `Button` is native and has no slot. `IconButton` is a native component with no required props and optional variant `quiet`. `Toolbar` is native with `children: Slot<IconButton>`; `Panel` has `children: Slot` projected once in a `Stack`. Toolbar and Panel have no required props. These names are supplied by the resolved DS, not redeclared by the excerpts.
- Component-declaration excerpts are DS source, so `native` declarations are permitted. Their names do not already exist in the shared DS. `Spacing` is its spacing-token type; `md` is a token as well as a permitted prop name. A `Spacing` prop may supply `Stack.gap`.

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

Jumping more than one level:

```dac
screen A
    Stack
```

Exact diagnostic:

```text
example.dac:2:1: error DAC001: This line starts with 4 spaces; use 2 spaces to indent one level deeper.
  2 |     Stack
    | ^~~~
  Hint: Use 2 leading spaces on this line.
```

Dedenting to a non-enclosing level:

```dac
screen A
  Stack
    Text
 Row
```

Exact diagnostic:

```text
example.dac:4:1: error DAC001: This line starts with 1 space; dedent to the enclosing level of 0 spaces.
  4 |  Row
    | ^
  Hint: Use 0 leading spaces on this line.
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
example.dac:2:1: error DAC002: This line contains a tab outside a quoted string or comment; replace the tab with spaces and use 2 spaces per level.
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

When one in-scope name is uniquely closest (case-insensitive match or Damerau-Levenshtein distance at most 2), the hint is “Did you mean `X`?”. Ties keep the generic hint. Diagnostic `suggestion` data carries the replacement and exact source range for the LSP “Replace with `X`” quick fix.


Rule: spec §4. Severity: `error`.

Bad input:

```dac
screen Home
  targets: [ios/iphone-15]
  Buton
```

Exact diagnostic:

```text
example.dac:3:3: error DAC004: Buton is not a component in this design system or your files; use Button or declare a component named Buton.
  3 |   Buton
    |   ^~~~~
  Hint: Replace Buton with Button.
```

### DAC005 — Unknown property

When one in-scope name is uniquely closest (case-insensitive match or Damerau-Levenshtein distance at most 2), the hint is “Did you mean `X`?”. Ties keep the generic hint. Diagnostic `suggestion` data carries the replacement and exact source range for the LSP “Replace with `X`” quick fix.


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

Also covers built-in value kinds, list shape and item types, component-reference types, and enum value kinds in defaults, variants, instances and overrides. Enum membership and asset registries are DS-format phase 2 work.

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

When one in-scope name is uniquely closest (case-insensitive match or Damerau-Levenshtein distance at most 2), the hint is “Did you mean `X`?”. Ties keep the generic hint. Diagnostic `suggestion` data carries the replacement and exact source range for the LSP “Replace with `X`” quick fix.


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

When one in-scope name is uniquely closest (case-insensitive match or Damerau-Levenshtein distance at most 2), the hint is “Did you mean `X`?”. Ties keep the generic hint. Diagnostic `suggestion` data carries the replacement and exact source range for the LSP “Replace with `X`” quick fix.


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

When one in-scope name is uniquely closest (case-insensitive match or Damerau-Levenshtein distance at most 2), the hint is “Did you mean `X`?”. Ties keep the generic hint. Diagnostic `suggestion` data carries the replacement and exact source range for the LSP “Replace with `X`” quick fix.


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
  Hint: Add a screen named Checkout with targets: [ios/iphone-15] in any file of the project.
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
example.dac:6:5: error DAC011: State saved cannot find an element with id: missing on screen Home; use content or add id: missing to an element on Home.
  6 |     missing
    |     ^~~~~~~
  Hint: Replace missing under state saved with content.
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

### DAC013 — Component inheritance more than one level deep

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

The built-in profiles `ios/iphone-15`, `android/compact` and `web/desktop` are always available without a declaration. A project `profile` with one of those names replaces the built-in (explicit wins); two project declarations of the same profile are DAC038.

### DAC015 — Comma outside a list

Rule: spec §2.6–2.7. Severity: `error`.

Bad input:

```dac
screen Home
  targets: [ios/iphone-15]
  Stack
    gap: md, padding: sm
```

Exact diagnostic:

```text
example.dac:4:12: error DAC015: A comma is only allowed inside [ ]; put each property on its own line.
  4 |     gap: md, padding: sm
    |            ^
  Hint: Remove the comma and move padding: sm to a new line with four leading spaces.
```

### DAC016 — Duplicate variant name

Rule: spec §3.2.2. Severity: `error`.

Bad input:

```dac
component Tag
  props
    label: Text
  variant short
    label: "Tag"
  variant short
    label: "New"
  Stack
```

Exact diagnostic:

```text
example.dac:6:11: error DAC016: Tag already has a variant named short; give this variant a different name.
  6 |   variant short
    |           ^~~~~
  Hint: Rename the second short to newTag; the first is at example.dac:4:11.
```

### DAC017 — Variant name matches a prop

Rule: spec §3.2.2. Severity: `error`.

Bad input:

```dac
component Tag
  props
    label: Text
  variant label
    label: "Tag"
  Stack
```

Exact diagnostic:

```text
example.dac:4:11: error DAC017: A variant cannot use the same name as a prop, and Tag has a prop named label; rename this variant.
  4 |   variant label
    |           ^~~~~
  Hint: Rename variant label to variant short.
```

### DAC018 — Variant overrides an undeclared prop

Rule: spec §3.2.2. Severity: `error`.

Bad input:

```dac
component Tag
  props
    label: Text
  variant short
    caption: "Tag"
  Stack
```

Exact diagnostic:

```text
example.dac:5:5: error DAC018: Tag has no prop named caption; a variant can only set declared props.
  5 |     caption: "Tag"
    |     ^~~~~~~
  Hint: Replace caption with label.
```

### DAC019 — Root element on a native component

Rule: spec §3.2–3.2.3. Severity: `error`.

Bad input:

```dac
component NativeTag native
  Stack
```

Exact diagnostic:

```text
example.dac:2:3: error DAC019: NativeTag is native and cannot have a root element; remove Stack.
  2 |   Stack
    |   ^~~~~
  Hint: Remove Stack and declare the native component's props or variants instead.
```

### DAC020 — Native combined with extends

Rule: spec §3.2. Severity: `error`.

Bad input:

```dac
component NativeTag native extends Button
  props
    label: Text = "Tag"
```

Exact diagnostic:

```text
example.dac:1:21: error DAC020: A component header cannot combine native and extends; choose one form.
  1 | component NativeTag native extends Button
    |                     ^~~~~~
  Hint: Remove native to inherit Button's native identity and defaults.
```

### DAC021 — Missing component root

Rule: spec §3.2. Severity: `error`.

Bad input:

```dac
component Tag
  props
    label: Text
```

Exact diagnostic:

```text
example.dac:1:11: error DAC021: Tag is not native and does not extend another component, so it needs one top element; add it after its props.
  1 | component Tag
    |           ^~~
  Hint: Add Stack with two leading spaces after the props block.
```

### DAC022 — Children on a component without a slot

Rule: spec §3.2.5. Severity: `error`.

Bad input:

```dac
screen Home
  targets: [ios/iphone-15]
  Button
    label: "Save"
    IconButton
```

Exact diagnostic:

```text
example.dac:5:5: error DAC022: Button has no children slot; place IconButton outside this instance.
  5 |     IconButton
    |     ^~~~~~~~~~
  Hint: Move IconButton to the screen level with two leading spaces.
```

### DAC023 — Child does not match a typed slot

Rule: spec §3.2.5. Severity: `error`.

Bad input:

```dac
screen Home
  targets: [ios/iphone-15]
  Toolbar
    Button
      label: "Save"
```

Exact diagnostic:

```text
example.dac:4:5: error DAC023: Toolbar.children accepts only IconButton and its variants; replace this Button.
  4 |     Button
    |     ^~~~~~
  Hint: Replace the Button subtree with IconButton or IconButton.quiet.
```

### DAC024 — Children written as an instance property

Rule: spec §3.2.5. Severity: `error`.

Bad input:

```dac
screen Home
  targets: [ios/iphone-15]
  Panel
    children: IconButton
```

Exact diagnostic:

```text
example.dac:4:5: error DAC024: Panel's children go underneath it as elements, not in a children: property; write IconButton on its own line.
  4 |     children: IconButton
    |     ^~~~~~~~
  Hint: Replace children: IconButton with IconButton at the same indentation.
```

### DAC025 — Missing children marker

Rule: spec §3.2.5. Severity: `error`.

Bad input:

```dac
component Box
  props
    children: Slot
  Stack
```

Exact diagnostic:

```text
example.dac:4:3: error DAC025: Box declares a slot but has no children marker; add children under Stack.
  4 |   Stack
    |   ^~~~~
  Hint: Add children under Stack with four leading spaces.
```

### DAC026 — Repeated children marker

Rule: spec §3.2.5. Severity: `error`.

Bad input:

```dac
component Box
  props
    children: Slot
  Stack
    children
    children
```

Exact diagnostic:

```text
example.dac:6:5: error DAC026: Box has more than one children marker; keep exactly one placement for its slot.
  6 |     children
    |     ^~~~~~~~
  Hint: Remove the second children line; the first is at example.dac:5:5.
```

### DAC027 — Children marker without a slot

Rule: spec §3.2.5. Severity: `error`.

Bad input:

```dac
component Box
  Stack
    children
```

Exact diagnostic:

```text
example.dac:3:5: error DAC027: Box has a children marker but no slot prop; declare children: Slot or remove the marker.
  3 |     children
    |     ^~~~~~~~
  Hint: Add a props block before Stack containing children: Slot.
```

### DAC028 — Slot prop has the wrong name

Rule: spec §3.2.5. Severity: `error`.

Bad input:

```dac
component Box
  props
    content: Slot
  Stack
    children
```

Exact diagnostic:

```text
example.dac:3:5: error DAC028: A slot prop must be named children; rename content.
  3 |     content: Slot
    |     ^~~~~~~
  Hint: Replace content: Slot with children: Slot.
```

### DAC029 — More than one slot prop

Rule: spec §3.2.5. Severity: `error`.

Bad input:

```dac
component Box
  props
    children: Slot
    extra: Slot
  Stack
    children
```

Exact diagnostic:

```text
example.dac:4:5: error DAC029: Box declares more than one slot prop; keep only children: Slot.
  4 |     extra: Slot
    |     ^~~~~
  Hint: Remove extra: Slot and pass all children through the existing slot.
```

### DAC030 — Mixed screen variant body

Rule: spec §3.3. Severity: `error`.

Bad input:

```dac
screen Home
  targets: [ios/iphone-15]
  Stack
    id: content
screen Home.empty extends Home
  content
    gap: sm
  Row
```

Exact diagnostic:

```text
example.dac:8:3: error DAC030: Home.empty both changes elements by id and lists new elements; use only one of the two.
  8 |   Row
    |   ^~~
  Hint: Remove Row to keep the content override, or replace all overrides with an element tree.
```

### DAC031 — Inherited state id missing from replacement tree

Rule: spec §3.3. Severity: `error`.

Bad input:

```dac
screen Home
  targets: [ios/iphone-15]
  Stack
    id: content
  state saved
    content
      gap: sm
screen Home.empty extends Home
  Row
```

Exact diagnostic:

```text
example.dac:6:5: error DAC031: State saved inherited by Home.empty needs id: content, which its new elements lack; add id: content to an element in Home.empty.
  6 |     content
    |     ^~~~~~~
  Hint: Add id: content under the Row in Home.empty with four leading spaces.
```

### DAC032 — Screen variant name and base disagree

Rule: spec §3.3. Severity: `error`.

Bad input:

```dac
screen A
  targets: [ios/iphone-15]
screen B
  targets: [ios/iphone-15]
screen A.empty extends B
  Stack
```

Exact diagnostic:

```text
example.dac:5:24: error DAC032: A.empty must extend A to match its name; change its base or its name.
  5 | screen A.empty extends B
    |                        ^
  Hint: Replace B after extends with A.
```

### DAC033 — Screen variant extends another variant

Rule: spec §3.3. Severity: `error`.

Bad input:

```dac
screen Home
  targets: [ios/iphone-15]
screen Home.empty extends Home
  Stack
screen Home.quiet extends Home.empty
  Row
```

Exact diagnostic:

```text
example.dac:5:27: error DAC033: extends must name a base screen, not Home.empty; extend Home instead.
  5 | screen Home.quiet extends Home.empty
    |                           ^~~~~~~~~~
  Hint: Replace Home.empty after extends with Home.
```

### DAC034 — Unterminated string

Rule: spec §2.5. Severity: `error`.

Bad input:

```dac
"oops
```

Exact diagnostic:

```text
example.dac:1:1: error DAC034: This string is not closed; add a closing quote on the same line.
  1 | "oops
    | ^~~~~
  Hint: Add a closing " before the end of this line.
```

### DAC035 — Unsupported string escape

Rule: spec §2.5. Severity: `error`.

Bad input:

```dac
"\t"
```

Exact diagnostic:

```text
example.dac:1:2: error DAC035: This string contains an unsupported escape; use only \" , \\ or \n escapes.
  1 | "\t"
    |  ^~
  Hint: Replace the escape with \" , \\ or \n.
```

### DAC036 — Unexpected character

Rule: spec §2.4–2.6. Severity: `error`.

Bad input:

```dac
?
```

Exact diagnostic:

```text
example.dac:1:1: error DAC036: The character "?" is not allowed here; remove it or put text inside a quoted string.
  1 | ?
    | ^
  Hint: Remove this character or place the text inside double quotes.
```

### DAC037 — Malformed numeric literal

Rule: spec §2.5. Severity: `error`.

Bad input:

```dac
16:
```

Exact diagnostic:

```text
example.dac:1:1: error DAC037: This numeric literal is malformed; use a number, ratio, size or version in the documented format.
  1 | 16:
    | ^~~
  Hint: Use forms such as -2.5, 16:9, 393x852 or @3.2.1 without internal spaces.
```

### DAC100 — Prop name shadows a token

Rule: spec §3.2, §13 item 4. Severity: `warning`.

Emitted when a bare name in a composed component body resolves to a declared
prop and hides a token of the same leaf name in the receiving property's token
category. Point at the prop declaration, once per shadowing prop. Native
components have no body and never emit DAC100; unused names or names matching a
token in a different category do not warn. This keeps the native listing sample
clean. Lead clarification: 2026-11-08 (DES-21).

Executable fixtures: `fixtures/errors/DAC100/composed.dac` emits a warning and
usable IR; `DAC100/native.dac` compiles without warnings. Both use the spacing
`sm` and `md` tokens supplied by the compiler enforcement test.

Input (valid, with a warning):

```dac
component Spaced
  props
    md: Spacing = sm
  Stack
    gap: md
```

Exact diagnostic:

```text
example.dac:3:5: warning DAC100: Prop md has the same name as the spacing token md, so md inside Spaced means the prop; rename the prop if you meant the token.
  3 |     md: Spacing = sm
    |     ^~
  Hint: Rename the prop to spacing and change gap: md to gap: spacing.
```

### DAC038 — Duplicate declaration

Rule: a declaration name must be unique in its declaration scope. Severity: `error`.

Bad input:

```dac
use ds@1.0
component Card
  props
    title: Text
    title: Text
  Stack
```

Exact diagnostic:

```text
DAC038-lower.dac:5:5: error DAC038: Card declares prop title more than once.
  5 |     title: Text
    |     ^~~~~
  Hint: Keep one declaration for this prop.
```

Covers: two `component Card` declarations, two screens named `Home`, two profiles named `ios/phone`, or duplicate state names on one screen. The diagnostic points at the second name and names the first declaration location in its hint. Duplicate component variant names continue to use DAC016.

### DAC039 — Invalid design-system selection

Rule: a file has at most one `use`, and a file declaring a component or screen must select its design system. Severity: `error`.

Bad input:

```dac
use first@1.0
use second@1.0
screen Home
  targets: [ios/p]
```

Exact diagnostic:

```text
DAC039-lower.dac:2:1: error DAC039: A file may declare only one design system.
  2 | use second@1.0
    | ^~~~~~~~~~~~~~
  Hint: Remove the extra use line.
```

Covers: a file with two `use` declarations, or a screen/component file without one. The diagnostic points at the extra `use` or the first declaration requiring a design system.

Also reports conflicting design-system names or pinned versions across files: a compilation has exactly one design-system identity.

### DAC040 — Interaction outside an element

Rule: interactions belong on elements, not on profiles or screen properties. Severity: `error`.

Bad input:

```dac
use ds@1.0
profile web/p
  platform: ios
  viewport: 1x1
  density: 1
  on tap: back
```

Exact diagnostic:

```text
DAC040-lower.dac:6:3: error DAC040: Profiles cannot have interactions.
  6 |   on tap: back
    |   ^~~~~~~~~~~~
  Hint: Remove the interaction from this profile.
```

Covers: an `on tap: go Home` line directly under a profile or screen. The diagnostic points at the interaction.

### DAC041 — Unknown state action target

When one in-scope name is uniquely closest (case-insensitive match or Damerau-Levenshtein distance at most 2), the hint is “Did you mean `X`?”. Ties keep the generic hint. Diagnostic `suggestion` data carries the replacement and exact source range for the LSP “Replace with `X`” quick fix.


Rule: `state name` must name a state declared on the current screen or its base screen; `default` is always valid. Severity: `error`.

Bad input:

```dac
use ds@1.0
screen Home
  targets: [ios/p]
  Stack
    on tap: state missing
```

Exact diagnostic:

```text
DAC041-lower.dac:5:19: error DAC041: Unknown state "missing" on screen Home.
  5 |     on tap: state missing
    |                   ^~~~~~~
  Hint: Use a state declared on this screen or its base, or use default.
```

Covers: `on tap: state missing` when neither the screen nor its base declares `state missing`. The diagnostic points at `missing`.

### DAC042 — Children on Space

Rule: `Space` is a leaf layout primitive. Severity: `error`.

Bad input:

```dac
use ds@1.0
component Text native
  props
    text: Text
screen Home
  targets: [ios/p]
  Space
    Text
      text: "child"
```

Exact diagnostic:

```text
DAC042-lower.dac:8:5: error DAC042: Space cannot contain child elements.
  8 |     Text
    |     ^~~~
  Hint: Remove its children.
```

Covers: a `Space` instance with an indented child element. The diagnostic points at the first child.

### DAC043 — Duplicate override target

Rule: an id appears at most once in a state or screen-variant override block. Severity: `error`.

Bad input:

```dac
use ds@1.0
screen Home
  targets: [ios/p]
  Stack
    id: content
  state saved
    content
      gap: md
    content
      gap: sm
```

Exact diagnostic:

```text
DAC043-lower.dac:9:5: error DAC043: The id content is targeted more than once in this block.
  9 |     content
    |     ^~~~~~~
  Hint: Keep one override group for this id.
```

Covers: two groups targeting `content` in the same block. The diagnostic points at the second group name.

### DAC044 — Id changed in an override

Rule: an override cannot change the target element's explicit id. Severity: `error`.

Bad input:

```dac
use ds@1.0
screen Home
  targets: [ios/p]
  Stack
    id: content
  state saved
    content
      id: other
```

Exact diagnostic:

```text
DAC044-lower.dac:8:7: error DAC044: An id cannot be changed in a state or screen variant.
  8 |       id: other
    |       ^~
  Hint: Remove id from this override group.
```

Covers: an `id:` property inside a state or screen-variant override group. The diagnostic points at the property name.

### DAC045 — Recursive component expansion

Rule: a component body or component-reference value cannot recursively include itself, directly or through another component. Severity: `error`.

Bad input:

```dac
use ds@1.0
component Card
  Stack
    Card
```

Exact diagnostic:

```text
DAC045-lower.dac:4:5: error DAC045: Component Card is recursively included by Card.
  4 |     Card
    |     ^~~~
  Hint: Remove the recursive component use.
```

Covers: `component Card` whose root contains `Card`, or components `A` and `B` whose bodies include each other. The diagnostic points at the recursive use, even if the component is not used by a screen.

### DAC046 — Unknown screen base

Rule: a screen variant must extend a declared base screen. Severity: `error`.

Bad input:

```dac
use ds@1.0
screen Home.empty extends Missing
  Stack
```

Exact diagnostics (DAC032 also reports the invalid base/name pairing):

```text
DAC046-lower.dac:2:27: error DAC046: Unknown base screen "Missing".
  2 | screen Home.empty extends Missing
    |                           ^~~~~~~
  Hint: Use a declared base screen.
```

Covers: `screen Home.empty extends Missing`. The diagnostic points at `Missing`.

### DAC047 — Lowering failed unexpectedly

Rule: compiler implementation failures must be returned as diagnostics instead of escaping `compile()`. Severity: `error`.

This is a final defensive diagnostic. Ordinary source mistakes must be reported with their specific semantic or parser code and must not reach this fallback.

### DAC048 — Duplicate interaction trigger

Rule: an element may declare at most one interaction for a trigger. Severity: `error`.

Bad input:

```dac
use ds@1.0
screen Home
  targets: [ios/p]
  Stack
    on tap: go Home
    on tap: go Home
```

Exact diagnostic:

```text
DAC048-lower.dac:6:8: error DAC048: Stack has more than one tap interaction.
  6 |     on tap: go Home
    |        ^~~
  Hint: Keep one interaction for this trigger.
```

### DAC049 — Missing required profile field

Rule: profiles require `platform`, `viewport`, and `density`. Severity: `error`.

Bad input:

```dac
profile android/missing
  platform: android
```

Exact diagnostic (the second missing field has the same range):

```text
DAC049-lower.dac:1:9: error DAC049: Profile android/missing is missing viewport.
  1 | profile android/missing
    |         ^~~~~~~~~~~~~~~
  Hint: Add viewport with a valid profile value.
```

### DAC050 — Empty screen targets

Rule: a base screen must target at least one declared profile. Severity: `error`.

Bad input:

```dac
screen Home
  targets: []
  Stack
```

Exact diagnostic:

```text
DAC050-lower.dac:3:12: error DAC050: Screen Home must target at least one profile.
  3 |   targets: []
    |            ^~
  Hint: Add one or more declared profiles to targets.
```

### DAC051 — Invalid design token file

Rule: a DTCG JSON file under `tokens/` must have valid JSON, supported token types and values,
unique canonical paths, and resolvable aliases without cycles. Dark overrides must refer to light
paths and preserve their types. Severity: `error`.

Bad input (`fixtures/errors/DAC051-tokens.json`):

```json
{
  "spacing": {
    "$type": "dimension",
    "a": { "$value": "{spacing.b}" },
    "b": { "$value": "{spacing.a}" }
  }
}
```

Exact diagnostic (compiled as `tokens/DAC051-tokens.json`):

```text
tokens/DAC051-tokens.json:5:6: error DAC051: light: Alias cycle from spacing.b to spacing.a.
  5 |     "b": { "$value": "{spacing.a}" }
    |      ^
  Hint: Repair the DTCG token definition or alias.
```

The range covers the offending JSON key; malformed JSON points at its syntax failure.
Failed aliases suppress dependent errors. An unchanged dark definition does not repeat the same
light failure; a dark-file definition or a different dark failure is reported.

### DAC052 — Invalid Figma mapping

Rule: a project may supply one `figma.json` with mapping version `1`, nonempty component
keys, variant property values, and prop names/kinds (`text`, `boolean`, `instance swap`,
`variant`). Mapped names must exist in the resolved DS; every native component needs an
entry when a mapping is supplied. An optional nonempty component `slot` layer name
requires a declared slot prop; omitting it is a warning-free exporter fallback. Remote
placement requires a Figma slot layer; ordinary frames produce marked placeholders
with a reason to make the layer a Figma slot in the library, without detaching instances. Severity: `error`.

Bad input (`fixtures/errors/DAC052-figma.json`, with native Button declared):

```json
{
  "version": "1",
  "components": {
    "Button": {
      "key": "placeholder-button", "variants": {}, "props": {
        "typo": { "name": "Label", "kind": "text" }
      }
    }
  }
}
```

Exact diagnostic (compiled as `ds/figma.json`):

```text
ds/figma.json:6:10: error DAC052: Unknown mapped prop Button.typo.
  6 |         "typo": { "name": "Label", "kind": "text" }
    |          ^~~~
  Hint: Repair the Figma mapping to match the design system.
```

Malformed JSON points at the syntax failure, structural errors at the nearest JSON key,
unknown names at their key, and a missing native entry at the component declaration.
Multiple mapping files are rejected at each file's start. Projects with no mapping remain
valid for non-Figma consumers. See `packages/compiler/src/figma/README.md` for the format.

## Scope notes for fixture authors

- DAC001 also covers jumping more than one nesting level, an unmatched dedent, and a missing required indented body; describe the actual indentation and the required enclosing level in the one-sentence message rather than calling every case an odd space count.
- DAC002 applies outside strings and comments only; tabs inside either are accepted by spec §2.1.
- DAC003 also applies to screen properties written after screen elements; name the containing screen and move the property before its first element.
- DAC005 covers unknown properties on component instances and in state/screen-variant id override groups. Variant default lines use DAC018 for unknown props. DAC006 covers wrong value types in all of these contexts, using the resolved declaration's names and types.
- DAC011 also applies to screen-variant override groups; name the variant and its base screen, and offer only ids written with id: on screen elements, never generated paths or pins inside component bodies.
- DAC012 checks screen pins within one screen and component-body pins within one component body; for a body collision, name that component instead of a screen, and do not flag separate instances' expanded ids as duplicates.
- DAC013 covers component inheritance only; DAC033 covers a screen variant extending another variant.
- DAC019 also covers a root supplied by a component extending a native base. DAC020 is a header syntax error; native identity is inherited without writing native again.
- DAC027 also covers a children marker in a screen, under an instance, or in a native component, even if a slot exists there. Name the containing screen, instance or native component in the message, explain that the marker belongs only inside a non-native component definition with a slot, and hint to remove the marker (write child elements under an instance instead).
- DAC028 covers a lone wrongly named slot; if multiple slot props exist, report DAC029 at the second slot declaration before secondary slot-name or marker failures.
- DAC031 points at the inherited state's missing id in the base source and names the replacement variant in the message; the actual file and location must follow that source, including across files.
- DAC033 diagnoses the attempted variant base at parse time: the grammar allows only a base screen name after extends. Do not silently accept dotted bases or add another inheritance level.
- DAC100 is non-blocking: in its example gap receives the prop default sm, not the token md.

### DAC053 — Unknown enum value

When one in-scope name is uniquely closest (case-insensitive match or Damerau-Levenshtein distance at most 2), the hint is “Did you mean `X`?”. Ties keep the generic hint. Diagnostic `suggestion` data carries the replacement and exact source range for the LSP “Replace with `X`” quick fix.

A DS enum value is absent from its declared list in `ds/enums.json`. Choose a declared value.

### DAC054 — Unknown enum type
With an enum registry present, a DS enum prop type must have an entry. Declare it in `ds/enums.json`.

### DAC055 — Unknown asset

When one in-scope name is uniquely closest (case-insensitive match or Damerau-Levenshtein distance at most 2), the hint is “Did you mean `X`?”. Ties keep the generic hint. Diagnostic `suggestion` data carries the replacement and exact source range for the LSP “Replace with `X`” quick fix.

An Icon/Image value is absent from `ds/assets.json`. Choose a registered icon/image.

### DAC056 — Malformed registry
Registry JSON, names or lists are invalid, duplicate list entries exist, or multiple registries of one kind were supplied. Repair the registry; arrays contain unique names.

### DAC057 — Undeclared part

When one in-scope name is uniquely closest (case-insensitive match or Damerau-Levenshtein distance at most 2), the hint is “Did you mean `X`?”. Ties keep the generic hint. Diagnostic `suggestion` data carries the replacement and exact source range for the LSP “Replace with `X`” quick fix.

An action names a part absent from the native component's declaration. Use a declared part. Fixture: `fixtures/errors/DAC057-parts.json`.
Rule: spec §3.2.4 / §6. Severity: `error`.

### DAC058 — Parts on an unsupported component
A part action targets a primitive, composed component, or native component without parts; or a composed declaration attempts a parts block. Only native components with declared parts support part actions. Fixture: `fixtures/errors/DAC058-parts.json`.
Rule: spec §3.2.4 / §6. Severity: `error`.

### DAC059 — Duplicate part declaration
A parts block repeats a name. Declare each part once. Fixture: `fixtures/errors/DAC059-parts.json`.
Rule: spec §3.2.4 / §6. Severity: `error`.

### DAC060 — Duplicate part action
An element or override repeats `(trigger, part)`. Keep one action per pair. Duplicate bare triggers remain DAC048. Fixture: `fixtures/errors/DAC060-parts.json`.
Rule: spec §3.2.4 / §6. Severity: `error`.

### DAC061 — Bare and part actions mixed
An element combines a bare action and part actions for the same trigger, including after overrides. Choose one addressing style per trigger. Fixture: `fixtures/errors/DAC061-parts.json`.
Rule: spec §3.2.4 / §6. Severity: `error`.

### DAC062 — Extension changes parts
A component extension redeclares a parts block. It must inherit the base parts unchanged. Fixture: `fixtures/errors/DAC062-parts.json`.
Rule: spec §3.2.4 / §6. Severity: `error`.
