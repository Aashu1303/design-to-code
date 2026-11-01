# Design-as-Code language spec v0.1

Status: draft for review (DES-5). Source: `docs/plan.md` sections 3 and 6, `docs/decisions/0002-no-logic.md`, `0003-syntax.md`. Where the plan was silent, this spec picks the smallest workable rule and lists it under [Questions](#13-questions). Nothing here changes a decision.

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
- Reserved words (cannot be `LOWER` anywhere): `use component screen profile extends props state on go as none true false`. Other keywords (`tap`, `longpress`, `sheet`, `modal`, `back`) are contextual: reserved only in their grammar position, so `leading: back` and `icon: icon` are fine.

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

`:` property separator (parser accepts one or more spaces after it; formatter emits exactly one). `.` variant/part separator. `=` default value in `props`. `@` design-system version. `[ ] ,` lists. No other punctuation exists; in particular no braces, semicolons, operators or parentheses.

### 2.7 Lists

`[a, b, c]` on one line. Commas appear only inside brackets. Items may be any value. Empty list `[]` is allowed. Multi-line lists are not allowed in v0.1 (one fact per line).

## 3. Top-level forms

A file is: optional `use` lines, then declarations in any order. Names are unique per kind across the compilation (two components named `Card` is an error *(validator)*).

### 3.1 `use`

```
use acme-ds@3.2
```

Pins the design system and its version for the file. At least one `use` per file that contains screens or components *(validator)*. All elements in the file resolve against that DS. Multiple `use` lines in one file are an error in v0.1 (one DS per file).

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

- `component Name` or `component Name extends Base`.
- Body: optional `props` block, then at most one root element.
- A component without `extends` must have a root element *(validator)*.
- `props`: one declaration per line, `name: Type` or `name: Type = default`. `Type` is a DS type name (`UPPER`: `Text`, `Icon`, a component name, ...). A prop with no default is **required**. A default is a literal, a token name, or `none`. `= none` makes the prop optional.
- Inside the body, a property value that is a bare `LOWER` equal to a declared prop name **is a reference to that prop** (`icon: icon`, `text: label`). It is parameter substitution, not a variable: it has no scope other than the component, cannot be assigned, and cannot be combined with anything. A prop name shadows a token of the same name inside the component.
- **`extends`** (one level only: the base must not itself extend anything). The derived component inherits all props and the root element tree. Its `props` block may add new props, and may redeclare an inherited prop with the same type to change its default. If it supplies a root element, that tree replaces the inherited one entirely. *(See Questions Q5.)*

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

- **Screen properties.** `targets: [ProfileName, ...]` is required and must list at least one profile *(validator)*. No other screen properties exist in v0.1.
- **Elements.** Zero or more root-level elements, laid out top to bottom in the order written (screen root behaves like a `Stack` with no gap or padding).
- **`state <name>` blocks.** Named states of this screen. Body: one or more *override groups* (below). `<name>` is `LOWER`, unique within the screen. The implicit state `default` is the screen as written; `state default` may not be declared.
- **Override group.** A `LOWER` line naming an element `id`, followed by an indented list of properties:

  ```
  state saved
    save
      icon: heart-filled
  ```

  A group sets (replaces) the listed properties on the element with that explicit `id`. It cannot add or remove elements, change an element's component or variant, or reorder anything. Referencing an id that does not exist on the screen is an error *(validator)*. Only elements with an explicit `id:` can be targeted.
- **Screen variants.** `screen ListingDetail.empty extends ListingDetail` declares a named variant of another screen. Its name is the base name, a dot, a `LOWER` variant name, and it must extend exactly that base *(validator)*. It inherits the base's targets and elements. Body: override groups only (same shape as a `state` block body, no `state` header). Variants and states differ in intent: a state is a mode of one screen reached with `state <name>`; a variant is a separate, navigable screen reached with `go ListingDetail.empty`. Variants of variants are an error.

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
- Children are only allowed where the component or primitive accepts them *(validator)*. How a DS component declares child slots is not yet specified (Q6).
- Instances of a user `component` set its `props` as properties. Required props must be set; unknown props are errors.
- Every element accepts `id` (section 8). Whether an element accepts `width`, `height`, `on tap`, etc. is defined by its primitive or DS component.

### 4.1 Values

| Value form | Meaning |
| --- | --- |
| `STRING` | literal text |
| `NUMBER`, `RATIO`, `SIZE` | numeric literals; each prop type in the DS says which it accepts |
| `true` / `false` | booleans |
| `none` | no value for an optional prop |
| `LOWER` | a token (`md`, `secondary`), a keyword value (`fill`, `between`, `horizontal`), an icon or image name (`heart`, `photo-1`), or, inside a component, a prop reference |
| `UPPER` or `UPPER.variant` | a component reference, e.g. `empty: EmptyState.noAttributes`. It names a component to render; it has no props of its own here |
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
- `Space` has no children. `size` is required.
- `Stack`, `Row` and `List` accept any number of children. `Stack` and `Row` accept `on tap` / `on longpress`; `List` and `Space` do not.

DS components are not required to accept these properties; each declares its own (`ImagePager` declares `images`, `ratio`, `scroll`, `snap`).

## 6. Interactions and actions

An interaction is a property whose name is `on` + trigger:

```
on tap: go ContactSheet as sheet
on longpress: state saved
```

Triggers: `tap`, `longpress`. At most one of each per element.

| Action | Meaning |
| --- | --- |
| `go Screen` | navigate to screen `Screen` (or `Screen.variant`), pushing it on the stack |
| `go Screen as sheet` | present `Screen` as a bottom sheet |
| `go Screen as modal` | present `Screen` as a modal |
| `back` | pop the current screen, or dismiss the current sheet/modal |
| `state name` | switch the current screen to the named state of that screen |

- `Screen` must exist; `name` must be declared on the screen the element belongs to (or on the base screen, for a variant) *(validator)*.
- Actions are only navigation. They carry no arguments, run no code and have no results.
- The value `back` is also valid as a plain value where the DS says so (e.g. `leading: back` on `NavBar`, meaning a standard back control that performs the `back` action). That is a DS convention, not a second syntax.
- Elements inside a component body can have actions; `go` targets are checked in the context of the screen using the component.
- The set of triggers and actions is closed. New ones need an RFC.

## 7. States

- A screen's visible content = its written elements, with the override groups of the active state applied on top.
- The screen starts in `default`.
- `state name` sets the active state to `name`. How the user returns to `default` is unspecified (Q8).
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
- Screen variants and states use their base screen's ids and prefix.
- Override groups reference **explicit screen-level ids** only (section 3.3). Elements inside component instances, including body-local pins, cannot be targeted in v0.1.
- The IR stores the id string in full. The diff display form (`AttributeRow[Bedrooms]`) is the diff engine's job (Q9).

## 9. Excluded

Permanent (`docs/decisions/0002-no-logic.md`). The following do not exist in the language and will not be added:

- **Loops** (`for`, `each`, `repeat`, ranges). Repeated rows are explicit instances, kept short by component defaults.
- **Conditionals** (`if`, `else`, `when`, ternaries, `switch`, visibility flags).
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
component    = "component" , UPPER , [ "extends" , UPPER ] , NEWLINE ,
               INDENT , [ props ] , [ element ] , DEDENT ;
props        = "props" , NEWLINE , INDENT , propDecl , { propDecl } , DEDENT ;
propDecl     = LOWER , ":" , UPPER , [ "=" , value ] , NEWLINE ;

(* screens *)
screen       = "screen" , UPPER , NEWLINE ,
               INDENT , { property } , { element } , { stateBlock } , DEDENT
             | "screen" , UPPER , "." , LOWER , "extends" , UPPER , NEWLINE ,
               INDENT , group , { group } , DEDENT ;
stateBlock   = "state" , LOWER , NEWLINE , INDENT , group , { group } , DEDENT ;
group        = LOWER , NEWLINE , INDENT , property , { property } , DEDENT ;

(* profiles *)
profile      = "profile" , PROFILE_NAME , NEWLINE ,
               INDENT , { property | group } , DEDENT ;

(* elements *)
element      = UPPER , [ "." , LOWER ] , NEWLINE ,
               [ INDENT , { property } , { element } , DEDENT ] ;

(* properties and actions *)
property     = LOWER , ":" , value , NEWLINE
             | "on" , trigger , ":" , action , NEWLINE ;
trigger      = "tap" | "longpress" ;
action       = "go" , UPPER , [ "." , LOWER ] , [ "as" , ( "sheet" | "modal" ) ]
             | "back"
             | "state" , LOWER ;

(* values *)
value        = STRING | NUMBER | RATIO | SIZE | "true" | "false" | "none"
             | LOWER | PROFILE_NAME | elementRef | list ;
elementRef   = UPPER , [ "." , LOWER ] ;
list         = "[" , [ value , { "," , value } ] , "]" ;
```

Notes on the grammar:

- `LOWER` in the grammar excludes the reserved words of 2.4. `back` is not reserved, so `leading: back` parses as `LOWER` and the `action` alternative `"back"` is only tried after `on <trigger>:`.
- `screen` has two alternatives; the parser chooses after reading `UPPER`: a `.` means the variant form.
- A `property` line is distinguished from a `group` line by the `:` after the first `LOWER`.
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

**Other snippets in the plan.** `screen ListingDetail.empty extends ListingDetail` (decision 0002) parses as the variant form. `empty: EmptyState.noAttributes` parses as a property with an `elementRef` value. The history output in plan section 6 is diff output, not source.

## 13. Questions

The plan left these ambiguous. This spec picked a default so work can proceed; the human or DES-9 should confirm or change each. None of them is decided by this document.

1. **Commas.** Syntax rule 1 says "no commas", but the plan's own lists use them (`[photo-1, photo-2, photo-3]`). Spec: commas allowed *only* inside `[ ]`. Is a comma-free list (`[photo-1 photo-2]`) preferred?
2. **Comments.** The plan defines no comment syntax. Spec: `#` to end of line, whole-line or trailing. Alternative: `//`; or whole-line only.
3. **Raw numbers in screens.** The success target rejects "raw values". Spec: `NUMBER` is lexed everywhere, but the validator rejects raw numbers for spacing/sizing in screens and components (tokens only). Are any numeric props allowed in screens (e.g. an `ImagePager` page count)? Also: what about negative numbers outside profiles?
4. **Prop references vs "no variables".** `icon: icon` binds a prop into the body. Spec treats it as parameter substitution and nothing more. The ambiguity: a prop name shadows a same-named token. Is a naming rule (props may not collide with token names) better than shadowing?
5. **`extends` semantics.** The plan says "one level only" but not what a derived body contains. Spec: it may add props, change inherited defaults, and optionally replace the root tree (otherwise the base tree is inherited). Should a derived component be allowed to replace the tree, or only props and defaults?
6. **Slots and children.** R3 mentions "slots" and `NavBar` has a child `IconButton`, but section 6 never defines how a component declares what children it accepts, and whether children go in named slots. Needed for the DS format (DES-7 / phase 2).
7. **Prop types.** `props` uses types like `Icon` and `Text`, but no type list is given. Which built-in types exist (`Text`, `Icon`, `Image`, `Number`, `Bool`, component refs, ...) and where are they defined, in the DS?
8. **Returning from a state.** `on tap: state saved` sets the state, but nothing says how to go back to `default` (toggle? `state default`? another state block that sets it?). Toggling would be logic-adjacent. Spec forbids declaring `default` and leaves the return path open.
9. **Id display form.** The plan's diff shows `AttributeRow[Bedrooms]`, which looks label-based, while "path-based by default" suggests `AttributeRow[2]`. Spec defines the IR id as index-based with `id:` pins; the diff engine may derive the friendlier name. Should the diff display key from a property (like `label`) and who decides which?
10. **State overrides by path.** Plan says "overrides elements by `id`". Spec allows only explicit `id:` ids as targets. Should path ids be targetable too? If so, the source needs a path syntax.
11. **Screen variants' bodies.** The plan shows `screen ListingDetail.empty extends ListingDetail` but not its body. Spec: override groups only. Should variants be able to add or replace elements (an empty screen needs an `EmptyState`, which may not exist in the base)?
12. **Layout primitive properties.** The plan names the primitives but only shows `gap`, `padding`, `justify`, `width`, `divider`, `overflow`, `empty`, `size`. All other properties in section 5 (`align`, `height`, `scroll`/`snap` on primitives, `fill`/`hug`, `overflow: clip`, which primitives accept actions) are inventions to be confirmed. Also open: a flexible spacer (`Space` with `size: fill`)?
13. **Root of a screen.** Screens hold several root elements, implicitly stacked. Should there be a required single root, or a required `NavBar`/safe-area behaviour?
14. **`leading: back`.** `back` as a bare value on a DS prop, vs an action. Spec: treated as an ordinary `LOWER` value with DS-defined meaning. Should it be written as an action (`on tap: back` on a button) instead?
15. **Multi-file layout.** Plan says `ds/` holds tokens, components and profiles; `screens/` holds screens. Spec says one `use` per file and does not define imports between files, or how screens resolve components declared in other files. Also: may `profile`, `component` and `screen` live in the same file?
16. **`go` to a variant.** Spec allows `go ListingDetail.empty`. Plan only shows `go <Screen>`. Confirm.
17. **Single-property one-liners.** Decision 0003 leaves `Space md` open for an RFC. Not in v0.1.
18. **Strings.** Only `\"`, `\\`, `\n`. No multi-line strings, no `\u` escapes (raw UTF-8 is fine). Is that enough for realistic copy?
19. **Identifier shape.** `LOWER` allows `photo-1` and `heart-filled` (hyphenated) and camelCase (`safeArea`, `noAttributes`); `UPPER` forbids hyphens. Plan examples need both. Confirm `kebab-case` for assets and `camelCase` for properties/variants is the convention, or whether the formatter should enforce one.
