(component_declaration
  "component" @context
  name: (upper_name) @name) @item

(screen_declaration
  "screen" @context
  name: (upper_name) @name) @item

(screen_variant_declaration
  "screen" @context
  name: (upper_name) @name
  "." @name
  variant: (lower_name) @name) @item

(profile_declaration
  "profile" @context
  name: (profile_name) @name) @item

(variant_block
  "variant" @context
  name: (lower_name) @name) @item

(state_block
  "state" @context
  name: (lower_name) @name) @item
