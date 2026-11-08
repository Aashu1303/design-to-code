# Design-as-Code language spec v0.3.0

Status: **v0.3.0** (DES-52, 2026-11-09), adding native component parts (decision 0007) to frozen v0.2 (DES-9, 2026-11-07), with v0.2.3 DS registries, v0.2.1 id fixes and v0.2.2 built-in profiles (section 13, items 20-21). This is the compiler's target. The language stays v0.x and unstable: it will be revised from feedback after public release, not from pre-build readability sessions (human decision, 2026-11-07). Source: `docs/plan.md` sections 3 and 6, `docs/decisions/` 0002, 0003 (amended by RFC 0001 and 0005), 0005, 0007, and the DES-5/6/7 reviews. Where the plan was silent, this spec picks the smallest workable rule and lists it under [Decisions and open items](#13-decisions-and-open-items). Nothing here changes a decision.

Changes from v0.1: comma rule (RFC 0001); `variant`, `native` and `Slot` (decision 0005); screen variants may replace the tree; `state default` as a return action; type vocabulary; multi-file resolution; Q1-Q19 answered in section 13.

File extension, CLI name and language name are placeholders (`.dac`, `dac`).

## 1. Overview

A `.dac` file is UTF-8 text holding one or more top-level declarations: `component`, `screen`, `profile`. Nesting is by indentation. A file is processed in two stages:

1. **Parse** (syntax): lexer + recursive-descent parser. Sections 2-9 and the grammar in section 10.
2. **Validate** (semantics): resolve every name against the design system, check types, tokens, ids and states. Rules marked *(validator)* below. Error messages are DES-6.

The compiler output is a JSON IR. Consumers read the IR, never the text.

## 2. Lexical rules

### 2.1 Source text

- UTF-8. A leading BOM is ignored. `\n` and `\r\n` are both line ends; `\r\n` is normalised to `\n`. The formatter emits `\n` and ends the file with exactly one newline.
- A **tab character outside a string or comment is an error**, anywhere in a line.
- Trailing spaces are ignored (formatter removes them).
- A final line without a terminating newline is accepted: the lexer synthesizes `NEWLINE` at end of file, then the `DEDENT`s needed to close open blocks.

### 2.2 Indentation

- One level = exactly 2 spaces. Leading space count must be even; an odd count is an error.
- A line may be indented at most one level deeper than the previous significant line. Deeper is an error.
- Any number of levels may be dedented at once, but the result must match an enclosing level.
- A line that opens a block (see grammar) must be followed by at least one line one level deeper, except `element`, whose body is optional.
- Blank lines and comment-only lines are ignored for indentation and may appear anywhere between lines.
- The lexer emits `NEWLINE`, `INDENT`, `DEDENT` tokens from this; the grammar uses them.

### 2.3 Comments

`#` starts a comment that runs to the end of the line. It may be a whole line or trail a line. `#` inside a string is text. There are no block comments.

### 2.4 Identifiers

| Token | Pattern | Examples |
| --- | --- | --- |
| `UPPER` | `[A-Z][A-Za-z0-9]*` | `Button`, `AttributeRow`, `ListingDetail` |
| `LOWER` | `[a-z][A-Za-z0-9]*( - [A-Za-z0-9]+ )*` (single hyphens between runs) | `padding`, `safeArea`, `photo-1`, `heart-filled`, `acme-ds` |
| `PROFILE_NAME` | `LOWER "/" LOWER`, no spaces | `ios/iphone-15`, `android/compact` |

- `UPPER` is an element, component, screen or type name. `LOWER` is a property, prop, token, id, variant, state or icon name. `UPPER` never contains hyphens.
- `parts` is contextual: a block keyword only directly inside a component.
- Reserved words (cannot be `LOWER` anywhere): `use component screen profile extends props variant native children state on go as none true false`. Other keywords (`tap`, `longpress`, `sheet`, `modal`, `back`) are contextual: reserved only in their grammar position, so `leading: back` and `icon: icon` are fine.

### 2.5 Literals

| Token | Pattern | Examples |
| --- | --- | --- |
| `STRING` | `"` ... `"` on one line. Escapes: `\"` `\\` `\n`. Any other escape is an error. No raw newline inside. | `"₹28,000 / month"` |
| `NUMBER` | `-?[0-9]+(\.[0-9]+)?` | `3`, `59`, `0.5` |
| `RATIO` | `[0-9]+ ":" [0-9]+`, no spaces | `16:9` |
| `SIZE` | `[0-9]+ "x" [0-9]+`, no spaces | `393x852` |
| `VERSION` | `[0-9]+ "." [0-9]+ ( "." [0-9]+ )?`, only directly after `@` | `3.2`, `3.2.1` |
| booleans | `true`, `false` | |
| none | `none` (absent optional value) | |

Longest match wins and a literal beginning with a digit is never an identifier. `RATIO` and `SIZE` are only recognised with no whitespace inside; `ratio: 16:9` is a property colon, a space, then a `RATIO`.

### 2.6 Punctuation

`:` property separator (parser accepts one or more spaces after it; formatter emits exactly one). `.` variant/part separator. `=` default value in `props`. `@` design-system version. `[ ] ,` lists and list types. `< >` only in a slot type (`Slot<IconButton>`). No other punctuation exists; in particular no braces, semicolons, operators or parentheses.

### 2.7 Lists

`[a, b, c]` on one line. Commas appear only inside brackets. Items may be any value. Empty list `[]` is allowed. Multi-line lists are not allowed (one fact per line).

## 3. Top-level forms

A file is: optional `use` lines, then declarations in any order. Names are unique per kind across the compilation (two components named `Card` is an error *(validator)*).

### 3.1 `use`

```
use acme-ds@3.2
```

Pins the design system and its version for the file. At least one `use` per file that contains screens or components *(validator)*. All elements in the file resolve against that DS. Multiple `use` lines in one file are an error (one DS per file).

### 3.2 `component`

```
component AttributeRow
  props
    icon: Icon
    label: Text
    value: Text
    badge: Text = none
  Row
    ...
```

- Header: `component Name`, `component Name extends Base`, or `component Name native`. `native` and `extends` cannot be combined in the header.
- Body, in order: optional `props` block, zero or more `variant` blocks, then at most one root element.
- A component that is neither `native` nor `extends` must have a root element *(validator)*. A `native` component must not have one *(validator)*.
- `props`: one declaration per line, `name: Type` or `name: Type = default`. `Type` is a type name (section 3.2.1). A prop with no default is **required**. A default is a literal, a token name, or `none`. `= none` makes the prop optional. Inside the component body a bare `LOWER` equal to a declared prop name is always that prop, so a prop name may equal a DS token name (a token is then unreachable by bare name inside that component; the validator reports it as a warning).
- Inside the body, a property value that is a bare `LOWER` equal to a declared prop name **is a reference to that prop** (`icon: icon`, `text: label`). It is parameter substitution, not a variable: it has no scope other than the component, cannot be assigned, and cannot be combined with anything.
- **`extends`** (one level only: the base must not itself extend anything). The derived component inherits all props, variants and the root element tree. Its `props` block may add new props, and may redeclare an inherited prop with the same type to change its default. If it supplies a root element, that tree replaces the inherited one entirely. A derived component of a `native` base stays native: it may only add or redeclare props and add variants, and must not supply a root.

#### 3.2.1 Prop types

`Type` is `UPPER`, optionally followed by `[]` (a list of that type) or `<UPPER>` (only for `Slot`).

- **Built-in types:** `Text` (STRING), `Number` (NUMBER), `Bool` (true/false), `Ratio` (RATIO), `Icon` and `Image` (LOWER names from the DS asset set), `Slot`.
- **DS types:** any other `UPPER` that is not a component resolves to a type declared by the design system: a token category (spacing, colour, ...), or an enum (`Tone`, `Scroll`, ...). Enum and token-category declarations belong to the DS format (phase 2), not to the `.dac` language.
- **Name clash:** built-in type names win in type position. `label: Text` always means the built-in text type, even though a component `Text` exists (`Text.title` in element position). A component cannot be used as a prop type under a built-in type's name.
- **Component types:** any other component name means "an instance of that component or its variants", written as a component reference (section 4.1).
- Lists: `Image[]` accepts `[photo-1, photo-2]`.

#### 3.2.2 Variants

```
component EmptyState
  props
    title: Text
    body: Text
  variant noListings
    title: "No listings yet"
    body: "Check back soon."
  Stack
    ...
```

- `variant name` (`LOWER`, unique within the component, not a name of a prop) followed by an indented block of `prop: value` lines. Each line overrides the default of an existing prop with a value of the right type.
- A variant cannot add props, replace the root, or itself have variants. Variants of variants and duplicate variant names are errors *(validator)*.
- `Name.variant` in an element or a component reference means "this component with the variant's defaults". **Precedence:** component defaults, then variant defaults, then properties written on the instance.
- A bare component reference (no properties, section 4.1) is valid only if the component plus the variant's defaults satisfy every required prop *(validator)*.
- A variant is a fixed set of values selected by name in the source. It is not a condition.

#### 3.2.3 Native components

`component Name native` declares props, variants and optional parts only. The renderer, preview and Figma export supply the visual (a platform control or a registered Figma component). A consumer that does not know a native component must fail with a clear error, never drop it. `native` is a DS capability: files outside a design system cannot declare it *(validator)*.

#### 3.2.4 Parts

A native component may declare one `parts` block after its props and variants. Each line is a unique `LOWER` identifier naming an actionable region of the library component. Parts are static addresses, independent of prop values. Composed components and primitives cannot declare parts. Native extensions inherit the base parts unchanged and cannot redeclare the block (decision 0007).

```dac
component Tabs native
  parts
    pantry
    bills
```

In `figma.json`, a component may map parts with `"parts": { "pantry": { "path": ["item/Pantry"] } }`. Paths are exact component-relative child-name segments, uniquely resolved at every segment after variant and prop overrides. Unknown part keys are DAC052. Missing mappings are valid until an action uses them; export reports an interaction gap for missing, ambiguous, hidden or unsupported targets. It never moves the action to the instance root or detaches the instance. Re-export removes obsolete DAC-owned reactions and preserves unowned reactions on untargeted layers.

#### 3.2.5 Slots

A component can accept children by declaring one slot prop named `children`:

```
component NavBar native
  props
    title: Text
    leading: Leading = none
    children: Slot<IconButton>

component Card
  props
    children: Slot
  Stack
    padding: md
    children
```

- `children: Slot` accepts any elements. `children: Slot<IconButton>` accepts only `IconButton` and its variants *(validator)*. At most one slot prop per component, and it must be named `children`. A slot prop has no default and is optional: an empty slot is an empty sequence.
- Children written under an instance fill the slot in written order. An instance of a component with no slot, or with a `children:` property, or children not matching the slot type, is an error *(validator)*.
- In a non-native component body, a line containing only `children` marks where the slot content goes. It must appear exactly once when the component declares a slot, and nowhere else *(validator)*. It is a placement marker, not an element or property.
- Slot children keep the ids of where they are written (section 8).

### 3.3 `screen`

```
screen ListingDetail
  targets: [ios/iphone-15, android/compact]

  NavBar
    ...

  state saved
    save
      icon: heart-filled
```

Body order is fixed: screen properties, then elements, then `state` blocks.

- **Screen properties.** `targets: [ProfileName, ...]` is required and must list at least one profile *(validator)*. No other screen properties exist.
- **Elements.** Zero or more root-level elements, laid out top to bottom in the order written (screen root behaves like a `Stack` with no gap or padding).
- **`state <name>` blocks.** Named states of this screen. Body: one or more *override groups* (below). `<name>` is `LOWER`, unique within the screen. The implicit state `default` is the screen as written; `state default` may not be declared as a block, but `state default` is valid as an action (section 6).
- **Override group.** A `LOWER` line naming an element `id`, followed by an indented list of properties:

  ```
  state saved
    save
      icon: heart-filled
  ```

  A group sets (replaces) the listed properties on the element with that explicit `id`. It cannot add or remove elements, change an element's component or variant, or reorder anything. Referencing an id that does not exist on the screen is an error *(validator)*. Only elements with an explicit `id:` can be targeted.
- **Screen variants.** `screen ListingDetail.empty extends ListingDetail` declares a named variant of another screen. Its name is the base name, a dot, a `LOWER` variant name, and it must extend exactly that base *(validator)*. It inherits the base's `targets` and `state` blocks. Its body is **either** override groups (same shape as a `state` block body, no header) that adjust the base's elements, **or** a complete replacement element tree; never a mix. A replacement tree replaces the base's elements entirely, and the inherited states are validated against it: a state group naming an id that the replacement tree lacks is an error *(validator)*. Variants and states differ in intent: a state is a mode of one screen reached with `state <name>`; a variant is a separate, navigable screen reached with `go ListingDetail.empty`. Variants of variants are an error. There is no way to hide or omit an element (decision 0005).

### 3.4 `profile`

```
profile ios/iphone-15
  platform: ios
  viewport: 393x852
  density: 3
  safeArea
    top: 59
    bottom: 34
```

- `profile <PROFILE_NAME>`; the name must be unique.
- Built-in profiles `ios/iphone-15`, `android/compact` and `web/desktop` ship with the compiler and need no declaration. Declaring a profile with a built-in name replaces the built-in for that project (v0.2.2, lead default).
- Properties: `platform` (`ios`, `android`, `web`), `viewport` (`SIZE`, in points/CSS px), `density` (`NUMBER`, > 0). Optional group `safeArea` with any of `top`, `bottom`, `leading`, `trailing` (non-negative `NUMBER`s, default 0). `platform`, `viewport` and `density` are all required; `safeArea` is optional. Repeating a property or the `safeArea` group, or repeating a side inside it, is an error *(validator)*.
- Profiles are the only place raw numbers are the normal currency. In screens and components, raw numeric values for sizes and spacing are rejected; use tokens *(validator)*.

## 4. Elements

An element line is `Name` or `Name.variant`. `Name` resolves to a layout primitive (section 5), a DS component, or a component declared in the file set *(validator)*. `variant` must be a variant that component declares. Then:

```
Button.primary
  label: "Contact owner"
  width: fill
  on tap: go ContactSheet as sheet
```

- Properties first, one per line, each `name: value`. Then child elements. A property after a child element is a syntax error.
- Every property is named. Order of properties is not significant; the formatter sorts them: `id` first, then `on …` interactions last, otherwise definition order in the DS.
- A property name may appear at most once per element *(validator)*. The same holds for each override group (one property name once per group), and for a group id once per `state` block or screen variant body.
- Children are only allowed where the component or primitive accepts them *(validator)*: layout primitives (except `Space`), and components that declare a slot (section 3.2.4).
- Instances of a user `component` set its `props` as properties. Required props must be set; unknown props are errors.
- Every element accepts `id` (section 8). Every element except `Space` accepts `width` and `height` (section 5), and every element except `List` and `Space` accepts `on tap` / `on longpress` (section 6). A component cannot redeclare these universal properties as props *(validator)*. Any other property exists only if the component declares it as a prop.

### 4.1 Values

| Value form | Meaning |
| --- | --- |
| `STRING` | literal text |
| `NUMBER`, `RATIO`, `SIZE` | numeric literals; each prop type in the DS says which it accepts |
| `true` / `false` | booleans |
| `none` | no value for an optional prop |
| `LOWER` | a token (`md`, `secondary`), a keyword value (`fill`, `between`, `horizontal`), an icon or image name (`heart`, `photo-1`), or, inside a component, a prop reference |
| `UPPER` or `UPPER.variant` | a component reference, e.g. `empty: EmptyState.noAttributes`. It names a component to render; it has no props of its own here, so required props must be satisfied by the variant's defaults (section 3.2.2) |
| `PROFILE_NAME` | only valid in `targets` |
| `[ … ]` | list of values |

What a `LOWER` resolves to is decided by the property's declared type in the DS, not by the parser *(validator)*.

## 5. Layout primitives

The primitives are always available and are not part of any DS. They map 1:1 to Figma auto layout. All spacing values are tokens.

| Primitive | Meaning | Properties |
| --- | --- | --- |
| `Stack` | children top to bottom | `gap`, `padding`, `align`, `justify`, `width`, `height`, `scroll`, `snap`, `id`, actions |
| `Row` | children left to right | same as `Stack` |
| `List` | a vertical run of repeated-looking rows | `divider`, `overflow`, `empty`, `gap`, `padding`, `width`, `height`, `scroll`, `snap`, `id` |
| `Space` | fixed empty space | `size`, `id` |

Property values:

- `gap`, `padding`, `size`: a spacing token (`xs`, `sm`, `md`, ...; names come from the DS).
- `align` (cross axis): `start`, `center`, `end`, `stretch`. `justify` (main axis): `start`, `center`, `end`, `between`.
- `width`, `height`: `fill`, `hug`, or a size token. Default `hug`.
- `scroll`: `none` (default), `horizontal`, `vertical`. `snap`: `true` or `false` (default); only meaningful with `scroll`.
- `List`: `divider: true|false`. `overflow: scroll|clip`. `empty:` a component reference such as `EmptyState.noAttributes`, shown by the preview when the list has no children. `List` children are any elements. Lists are not iterated: each row is an explicit element.
- `Space` has no children and accepts only `size` (required) and `id`.
- `Stack`, `Row` and `List` accept any number of children. `Stack` and `Row` accept `on tap` / `on longpress`; `List` and `Space` do not.

DS components are not required to accept these properties; each declares its own (`ImagePager` declares `images`, `ratio`, `scroll`, `snap`).

## 6. Interactions and actions

An interaction is a property whose name is `on` + trigger + optional part:

```
on tap: go ContactSheet as sheet
on longpress: state saved
```

Triggers: `tap`, `longpress`. At most one action per `(trigger, part)` on an element; an omitted part addresses the whole element. A part must be declared by the native component. Bare and part actions cannot share a trigger on one element, including after state overrides. Unknown parts, partless targets, duplicate declarations/actions, mixed bare/part actions and extensions changing parts are errors (DAC057–DAC062).

```dac
Tabs
  on tap pantry: go Pantry
  on tap bills: go Bills
```

`go` always pushes, including from a tab part. Props such as `selected: bills` imply no action. The placeholder preview shows a keyboard-accessible labelled button for each part with an action.

| Action | Meaning |
| --- | --- |
| `go Screen` | navigate to screen `Screen` (or `Screen.variant`), pushing it on the stack |
| `go Screen as sheet` | present `Screen` as a bottom sheet |
| `go Screen as modal` | present `Screen` as a modal |
| `back` | pop the current screen, or dismiss the current sheet/modal |
| `state name` | switch the current screen to the named state of that screen |
| `state default` | switch the current screen back to the screen as written |

- `Screen` must exist; `name` must be `default` or declared on the screen the element belongs to (or on the base screen, for a variant) *(validator)*.
- Actions are only navigation. They carry no arguments, run no code and have no results.
- The value `back` is also valid as a plain value where the DS says so (e.g. `leading: back` on `NavBar`, meaning a standard back control that performs the `back` action). That is a DS convention, not a second syntax.
- Elements inside a component body can have actions; `go` targets are checked in the context of the screen using the component.
- The set of triggers and actions is closed. New ones need an RFC.

## 7. States

- A screen's visible content = its written elements, with the override groups of the active state applied on top.
- The screen starts in `default`.
- `state name` sets the active state to `name`. `state default` returns to the screen as written. There is no toggle: a state that wants to be left sets `on tap: state default` on the element that returns, as an override like any other property.
- Interaction overrides replace by `(trigger, part)`, preserving other parts and triggers. Validate the resulting action set.
- States do not nest, combine or carry data. Exactly one state is active.
- A state may reference only ids that exist on the screen; it may set any property the target element accepts, including `on tap`.

## 8. Element ids

Every element gets an id so the diff engine and Figma export can follow it as the tree changes.

**Path-based by default.** The id of an element is the path of segments from its screen (or component body) root. A segment is `Name[n]`: the component or primitive name without the variant, and `n`, the 1-based position among siblings with the same `Name`. The screen id prefix is the screen name followed by `:`.

```
ListingDetail:NavBar[1]
ListingDetail:Stack[1]/List[1]/AttributeRow[2]
```

Elements inside a component instance extend the instance id with the component body's own path: `ListingDetail:Stack[1]/List[1]/AttributeRow[2]/Row[1]/Label[1]`.

**Explicit pin.** `id: name` (a `LOWER`) gives an element a fixed id segment `name` in place of its path segments. Pins survive moving the element; paths do not. Two cases, by where the pin is written:

- **Pin in a screen** (unique within the screen): the id is `Screen:name`, restarting the path. Descendants extend it: `ListingDetail:save/Icon[1]`.
- **Pin in a component body** (unique within that body): the *local* id is `name`, relative to the body root. In the IR it is always expanded by prefixing the id of the enclosing instance plus `/`. A pinned element's own segment is `name` (no index); descendants extend it with ordinary `Name[n]` segments. A pin on the body root means the instance id is followed directly by `name`.

Example, a component whose root is pinned, used twice:

```
component Card
  Stack
    id: content
    Text
      text: "x"
```
```
screen Home
  Card
  Card
```

IR ids (the component's `Stack` is pinned `content`; its `Text` is the first `Text` under it):

```
Home:Card[1]                      (instance)
Home:Card[1]/content              (pinned root of body)
Home:Card[1]/content/Text[1]
Home:Card[2]
Home:Card[2]/content
Home:Card[2]/content/Text[1]
```

If the instance is itself pinned in the screen (`id: first`), its ids are `Home:first`, `Home:first/content`, `Home:first/content/Text[1]`. Nested component instances expand recursively the same way. A body-local pin never collides with a screen pin or another instance's pin, because the instance prefix differs.

```
IconButton
  id: save
  icon: heart
```

- `id` is a normal property in the source and is the only property that cannot be overridden by a state.
- Ids are unique per screen *(validator)*. A pin in a component body is unique within that body only and is made globally unique by the instance prefix (above).
- Screen variants and states use their base screen's ids and prefix. A replacement-tree variant uses the same prefix and numbers its own elements from its tree.
- Children written under a component instance (slot children) get ids from where they are written, not from the projection point inside the component body. They extend the instance id with the reserved segment `children`, then their own `Name[n]` (`Home:NavBar[1]/children/IconButton[1]`), so they never collide with the component body's own elements (`Home:Card[1]/Stack[1]` is the body root; `Home:Card[1]/children/Stack[1]` is a slot child). `children` is a reserved word, so no pin can equal it. A pinned slot child restarts the path as usual (`Home:save`).
- Override groups reference **explicit ids written in the screen** (section 3.3). That includes elements the screen writes as slot children of a component instance (`save` inside `NavBar`). Elements authored inside a component definition, including body-local pins, cannot be targeted.
- The IR stores the id string in full. The diff display form (`AttributeRow[Bedrooms]`) is the diff engine's job, not the language's (section 13, item 9).

## 9. Excluded

Permanent (`docs/decisions/0002-no-logic.md`). The following do not exist in the language and will not be added:

- **Loops** (`for`, `each`, `repeat`, ranges). Repeated rows are explicit instances, kept short by component defaults.
- **Conditionals** (`if`, `else`, `when`, ternaries, `switch`, visibility flags such as `hidden`, and omitting an element because a prop is `none`; decision 0005).
- **Variables**, assignment, constants. (A component prop reference is parameter substitution, section 3.2, not a variable.)
- **Expressions**: arithmetic, string concatenation, comparison, function calls, string interpolation.
- **Data binding**: no `listing.attributes`, no external data source, no model objects.
- **Raw output outside the design system**: no raw HTML/CSS, no inline styles, no unnamed colours/sizes, no non-DS elements. Anything that is not a DS component or a layout primitive fails to compile.

Variable content is described only through layout rules (`overflow: scroll`, `empty: EmptyState.noAttributes`), named states and screen variants. Interactions only move between screens and states (`go`, `go … as sheet|modal`, `back`, `state`). A request that needs any of the above is out of scope, however reasonable it sounds.

## 10. Grammar (EBNF)

Notation: `=` defines, `,` concatenates, `|` alternates, `{ }` zero or more, `[ ]` optional, `( )` groups, `"…"` terminals. `NEWLINE`, `INDENT`, `DEDENT` come from the lexer (2.2). Blank lines and comments never reach the parser. Names in `UPPER`, `LOWER`, etc. are the tokens in section 2.

```ebnf
file         = { use } , { declaration } ;

use          = "use" , LOWER , "@" , VERSION , NEWLINE ;

declaration  = component | screen | profile ;

(* components *)
component    = "component" , UPPER , [ "native" | "extends" , UPPER ] , NEWLINE ,
               INDENT , [ props ] , { variant } , [ parts ] , [ element ] , DEDENT ;
parts        = "parts" , NEWLINE , INDENT , LOWER , NEWLINE , { LOWER , NEWLINE } , DEDENT ;
props        = "props" , NEWLINE , INDENT , propDecl , { propDecl } , DEDENT ;
propDecl     = ( LOWER | "children" ) , ":" , type , [ "=" , value ] , NEWLINE ;
type         = UPPER , [ "<" , UPPER , ">" | "[" , "]" ] ;
variant      = "variant" , LOWER , NEWLINE , INDENT , property , { property } , DEDENT ;

(* screens *)
screen       = "screen" , UPPER , NEWLINE ,
               INDENT , { property } , { element } , { stateBlock } , DEDENT
             | "screen" , UPPER , "." , LOWER , "extends" , UPPER , NEWLINE ,
               INDENT , ( group , { group } | element , { element } ) , DEDENT ;
stateBlock   = "state" , LOWER , NEWLINE , INDENT , group , { group } , DEDENT ;
group        = LOWER , NEWLINE , INDENT , property , { property } , DEDENT ;

(* profiles *)
profile      = "profile" , PROFILE_NAME , NEWLINE ,
               INDENT , { property | group } , DEDENT ;

(* elements *)
element      = UPPER , [ "." , LOWER ] , NEWLINE ,
               [ INDENT , { property } , { element | slotMark } , DEDENT ] ;
slotMark     = "children" , NEWLINE ;

(* properties and actions *)
property     = LOWER , ":" , value , NEWLINE
             | "on" , trigger , [ LOWER ] , ":" , action , NEWLINE ;
trigger      = "tap" | "longpress" ;
action       = "go" , UPPER , [ "." , LOWER ] , [ "as" , ( "sheet" | "modal" ) ]
             | "back"
             | "state" , LOWER ;      (* LOWER may be "default" *)

(* values *)
value        = STRING | NUMBER | RATIO | SIZE | "true" | "false" | "none"
             | LOWER | PROFILE_NAME | elementRef | list ;
elementRef   = UPPER , [ "." , LOWER ] ;
list         = "[" , [ value , { "," , value } ] , "]" ;
```

Notes on the grammar:

- `LOWER` in the grammar excludes the reserved words of 2.4. `back` is not reserved, so `leading: back` parses as `LOWER` and the `action` alternative `"back"` is only tried after `on <trigger>:`.
- `screen` has two alternatives; the parser chooses after reading `UPPER`: a `.` means the variant form.
- A `property` line is distinguished from a `group` line by the `:` after the first `LOWER`. A `slotMark` is the reserved word `children` alone on a line. In a screen variant body the first line decides the form: `LOWER` starts override groups, `UPPER` starts a replacement tree.
- `propDecl` accepts `children` as its name because `children` is reserved; every other prop name is a `LOWER`.
- A `group` inside a `profile` (`safeArea`) and an override group inside a `state` block share one production; which is legal where is the validator's job.
- A `component` or `screen` body that is empty after its header is a syntax error (the `DEDENT`-bracketed body must contain something). An `element` with no body is fine.

## 11. Compilation outline (non-normative)

Validation order, so error priority is predictable: lex → parse → resolve `use` and DS → resolve declarations (component/screen/profile names, `extends`) → check each element (name, variant, properties, types, tokens, required props) → check ids → check actions and states → emit IR. First failure inside a phase is reported with a line and column; DES-6 defines messages.

## 12. Plan examples are valid

The plan's blocks are excerpts. They are **syntactically** valid under the grammar; they are not standalone compilable files, since the screen excerpt has no `use` line and depends on external profiles, DS components (`NavBar`, `ImagePager`, ...) and the `ContactSheet` screen, which the validator needs as compilation context.

Every example in `docs/plan.md` section 6 parses under the grammar above.

**Component definition (`AttributeRow`).** `use acme-ds@3.2` matches `use` (`LOWER` `acme-ds`, `@`, `VERSION 3.2`). `component AttributeRow` with a `props` block: `icon: Icon`, `label: Text`, `value: Text`, `badge: Text = none` are `propDecl`s. Root `Row` has `justify: between`, `padding: xs` (properties) then children `Label` (`icon: icon`, `text: label`, `tone: secondary`) and `Text.body` (`text: value`). `icon`/`label`/`value` are prop references. Properties precede children throughout.

**Screen (`ListingDetail`).**
- `targets: [ios/iphone-15, android/compact]` is a `property` whose value is a `list` of `PROFILE_NAME`.
- `NavBar` has `title: "Listing"`, `leading: back` (a `LOWER`), then child `IconButton` with `id: save`, `icon: heart`, `on tap: state saved` (action `state`, name `saved`).
- `Space` with `size: md`.
- `ImagePager`: `images: [photo-1, photo-2, photo-3]` (list of `LOWER`), `ratio: 16:9` (`RATIO`), `scroll: horizontal`, `snap: true`.
- `Stack`: `gap: sm`, `padding: md`, children `Text.title` (`text: "₹28,000 / month"`), `List` (`divider: true`, `overflow: scroll`, two `AttributeRow` children, the second with `badge: "New"`), and `Button.primary` (`label`, `width: fill`, `on tap: go ContactSheet as sheet`).
- `state saved` with override group `save` setting `icon: heart-filled`. `save` is the explicit id of the `IconButton`.
- Blank lines between sibling blocks are ignored.

**Device profile (`ios/iphone-15`).** `platform: ios`, `viewport: 393x852` (`SIZE`), `density: 3`, and `safeArea` group with `top: 59`, `bottom: 34`.

**New in v0.2.** The forms added by decision 0005 (`variant`, `native`, `Slot<...>`, `children`, replacement-tree screen variants) have no plan example; `fixtures/listing/` exercises `variant`, `native`, typed and untyped `Slot` declarations and replacement-tree screen variants. Composed slot projection (`children` marker) and component `extends` have no fixture yet; the section 3.2.5 `Card` example is the only parse record.

**Other snippets in the plan.** `screen ListingDetail.empty extends ListingDetail` (decision 0002) parses as the variant form (override groups or a replacement tree). `empty: EmptyState.noAttributes` parses as a property with an `elementRef` value. The history output in plan section 6 is diff output, not source.

## 13. Decisions and open items

DES-9 answered the questions v0.1 left open. "Decided" items are recorded in `docs/decisions/`. "Default" items are the lead's choice, in force until the human objects. "Deferred" items are not language matters.

| # | Topic | Outcome |
| --- | --- | --- |
| 1 | Commas | **Decided** (RFC 0001): commas only inside `[ ]`. |
| 2 | Comments | **Default:** `#` to end of line. |
| 3 | Raw numbers | **Default:** tokens only for spacing and sizing in screens and components. Raw `NUMBER` allowed only where the prop type is `Number`; `Ratio` takes only `RATIO` literals (`16:9`). Negative numbers are lexed everywhere; the validator allows them only where a prop type says so (none today). |
| 4 | Prop vs token names | **Default:** a declared prop name always wins over a same-named token inside the component body (v0.1's shadowing rule stands); the validator warns. Sample DS props `title` and `body` equal type tokens, which is why a collision error was dropped. |
| 5 | `extends` semantics | **Default:** may add props, redeclare defaults, and replace the root tree; native bases stay native (section 3.2). |
| 6 | Slots | **Decided** (0005): one `children` slot, section 3.2.4. |
| 7 | Prop types | **Default:** closed built-ins plus DS-declared types (section 3.2.1). How a DS declares enums and token categories is DS format work (phase 2). |
| 8 | Returning from a state | **Default:** `state default` is a valid action. No toggle. |
| 9 | Diff display key | **Deferred** to the diff engine (phase 3). The IR keeps the full id. |
| 10 | State overrides by path | **Default:** explicit `id:` only. |
| 11 | Screen variant bodies | **Decided** (0005): override groups or a replacement tree, never both. |
| 12 | Layout primitive properties | **Default:** the section 5 properties stand. `Space size: fill` is not allowed (use `justify: between`). |
| 13 | Root of a screen | **Default:** several roots, implicitly stacked; no required `NavBar`. |
| 14 | `leading: back` | **Default:** a plain `LOWER` value with DS-defined meaning. |
| 15 | Multi-file layout | **Default:** a project is a directory tree. File names do not matter. Every `.dac` file in it is compiled together, and names resolve across files (components, screens, profiles). `profile`, `component` and `screen` may share a file. Each file with components or screens needs one `use`. |
| 16 | `go` to a variant | **Default:** allowed (`go ListingDetail.empty`). |
| 17 | Single-property one-liners | **Deferred:** needs its own RFC; not in v0.x. |
| 18 | Strings | **Default:** `\"`, `\\`, `\n` only; raw UTF-8 allowed. Revisit after the readability sessions. |
| 19 | Identifier shape | **Default:** `kebab-case` for assets, tokens, variants-of-assets; `camelCase` for properties, props, variants and states. The validator does not enforce it; the formatter may later. |
| 20 | Slot-child ids | **Default** (v0.2.1 fix, 2026-11-08): slot children get a `children/` segment after the instance id (section 8); found in DES-12 review. |
| 21 | Ids of component-reference values | **Default** (v0.2.1): an element expanded from a component-reference prop value (`empty: EmptyState.noAttributes`) extends its owner's id with `#prop`, plus `[n]` for the list position when the value is in a list (`ListingDetail:attributes#empty/Stack[1]`). `#` cannot appear in identifiers, so it never collides. |

### Still open

1. **Readability** is untested. Feedback comes from the public release (DES-8, rescoped); syntax changes after that ship with a `dac fmt` migration where possible.
2. **Subtype acceptance for typed slots** (does `Slot<IconButton>` accept a derived component?): v0.2 says exact component and its variants only.
3. **DS format** (tokens, enums, asset registry, native component registry, package manifest) is phase 2.
4. **Optional element rendering**: rejected by decision 0005. The `AttributeRow.badge` prop stays unused in the fixtures; fix with a composed component if it is needed.

### DS registries (v0.2.3)

Optional `ds/enums.json` declares enum types and their values: `{ "ButtonState": ["enabled", "disabled", "loading"] }`. Once present, all DS enum prop types must be declared, and defaults, variants, screen props and state overrides must use declared values. Built-in types, token types and component references retain their existing meaning.

Optional `ds/assets.json` declares `{ "icons": ["add", "back"], "images": [] }`. When present, Icon/Image values (including defaults and lists) must belong to the corresponding registry. Names are lower-case-leading identifiers (camelCase and kebab-case allowed); enum type names start uppercase. Duplicate list entries, malformed files or multiple registries of the same kind are errors. Figma value-map keys use declared values/assets. Without each registry, that category retains its permissive behavior and inferred completion candidates. Registries are compiler metadata; they do not change the IR.
