(comment) @comment

[
  "use"
  "component"
  "screen"
  "profile"
  "extends"
  "props"
  "variant"
  "parts"
  "native"
  "children"
  "state"
  "on"
  "go"
  "as"
] @keyword

(trigger) @keyword
(presentation) @keyword
(back_action) @keyword

(boolean) @boolean
(none) @constant.builtin

(string) @string
(string_content) @string
(escape_sequence) @string.escape

(number) @number
(ratio) @number
(size) @number
(version) @number

(use_declaration name: (lower_name) @namespace)

(component_declaration name: (upper_name) @type)
(component_declaration base: (upper_name) @type)
(screen_declaration name: (upper_name) @type)
(screen_variant_declaration name: (upper_name) @type)
(screen_variant_declaration variant: (lower_name) @variant)
(screen_variant_declaration base: (upper_name) @type)
(profile_declaration name: (profile_name) @type)

(type (upper_name) @type)
(element name: (upper_name) @type)
(element variant: (lower_name) @variant)
(component_ref (upper_name) @type)
(component_ref (lower_name) @variant)
(screen_ref (upper_name) @type)
(screen_ref (lower_name) @variant)

(variant_block name: (lower_name) @variant)
(state_block name: (lower_name) @label)
(state_action name: (lower_name) @label)
(part_declaration name: (lower_name) @property)
(interaction part: (lower_name) @property)

(prop_declaration name: (lower_name) @property)
(prop_declaration name: "children" @property)
(property name: (lower_name) @property)
(override_group name: (lower_name) @label)

(property value: (lower_name) @constant)
(list (lower_name) @constant)
(profile_name) @constant

[
  ":"
  "="
  "@"
  ","
  "."
] @punctuation.delimiter

[
  "["
  "]"
  "<"
  ">"
] @punctuation.bracket
