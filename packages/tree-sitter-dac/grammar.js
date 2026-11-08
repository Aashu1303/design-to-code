/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

const lower = /[a-z][A-Za-z0-9]*(-[A-Za-z0-9]+)*/;

module.exports = grammar({
  name: 'dac',

  word: ($) => $.lower_name,

  externals: ($) => [$._newline, $._indent, $._dedent],

  extras: ($) => [/[ \r\n]/, $.comment],

  rules: {
    source_file: ($) =>
      seq(repeat($.use_declaration), repeat($._declaration)),

    comment: () => token(/#[^\n]*/),

    use_declaration: ($) =>
      seq('use', field('name', $.lower_name), '@', field('version', $.version), $._newline),

    _declaration: ($) =>
      choice(
        $.component_declaration,
        $.screen_declaration,
        $.screen_variant_declaration,
        $.profile_declaration,
      ),

    component_declaration: ($) =>
      seq(
        'component',
        field('name', $.upper_name),
        optional(
          choice('native', seq('extends', field('base', $.upper_name))),
        ),
        $._newline,
        $._indent,
        optional($.props_block),
        repeat($.variant_block),
        optional($.parts_block),
        optional($.element),
        $._dedent,
      ),

    props_block: ($) =>
      seq('props', $._newline, $._indent, repeat1($.prop_declaration), $._dedent),

    prop_declaration: ($) =>
      seq(
        field('name', choice($.lower_name, 'children')),
        ':',
        field('type', $.type),
        optional(seq('=', field('default', $._value))),
        $._newline,
      ),

    type: ($) =>
      seq(
        $.upper_name,
        optional(choice(seq('<', $.upper_name, '>'), seq('[', ']'))),
      ),

    variant_block: ($) =>
      seq(
        'variant',
        field('name', $.lower_name),
        $._newline,
        $._indent,
        repeat1($._property),
        $._dedent,
      ),

    parts_block: ($) =>
      seq('parts', $._newline, $._indent, repeat1($.part_declaration), $._dedent),

    part_declaration: ($) => seq(field('name', $.lower_name), $._newline),

    screen_declaration: ($) =>
      seq(
        'screen',
        field('name', $.upper_name),
        $._newline,
        $._indent,
        repeat($._property),
        repeat($.element),
        repeat($.state_block),
        $._dedent,
      ),

    screen_variant_declaration: ($) =>
      seq(
        'screen',
        field('name', $.upper_name),
        '.',
        field('variant', $.lower_name),
        'extends',
        field('base', $.upper_name),
        $._newline,
        $._indent,
        choice(repeat1($.override_group), repeat1($.element)),
        $._dedent,
      ),

    state_block: ($) =>
      seq(
        'state',
        field('name', $.lower_name),
        $._newline,
        $._indent,
        repeat1($.override_group),
        $._dedent,
      ),

    override_group: ($) =>
      seq(
        field('name', $.lower_name),
        $._newline,
        $._indent,
        repeat1($._property),
        $._dedent,
      ),

    profile_declaration: ($) =>
      seq(
        'profile',
        field('name', $.profile_name),
        $._newline,
        $._indent,
        repeat(choice($._property, $.override_group)),
        $._dedent,
      ),

    element: ($) =>
      seq(
        field('name', $.upper_name),
        optional(seq('.', field('variant', $.lower_name))),
        $._newline,
        optional(
          seq(
            $._indent,
            repeat($._property),
            repeat(choice($.element, $.slot_mark)),
            $._dedent,
          ),
        ),
      ),

    slot_mark: ($) => seq('children', $._newline),

    _property: ($) => choice($.property, $.interaction),

    property: ($) =>
      seq(field('name', $.lower_name), ':', field('value', $._value), $._newline),

    interaction: ($) =>
      seq(
        'on',
        field('trigger', $.trigger),
        optional(field('part', $.lower_name)),
        ':',
        field('action', $._action),
        $._newline,
      ),

    trigger: () => choice('tap', 'longpress'),

    _action: ($) => choice($.go_action, $.back_action, $.state_action),

    go_action: ($) =>
      seq(
        'go',
        field('screen', $.screen_ref),
        optional(seq('as', field('presentation', $.presentation))),
      ),

    presentation: () => choice('sheet', 'modal'),

    screen_ref: ($) =>
      seq($.upper_name, optional(seq('.', $.lower_name))),

    back_action: () => 'back',

    state_action: ($) => seq('state', field('name', $.lower_name)),

    _value: ($) =>
      choice(
        $.string,
        $.ratio,
        $.size,
        $.number,
        $.boolean,
        $.none,
        $.lower_name,
        $.profile_name,
        $.component_ref,
        $.list,
      ),

    component_ref: ($) =>
      seq($.upper_name, optional(seq('.', $.lower_name))),

    list: ($) =>
      seq('[', optional(seq($._value, repeat(seq(',', $._value)))), ']'),

    boolean: () => choice('true', 'false'),
    none: () => 'none',

    string: ($) =>
      seq(
        '"',
        repeat(choice($.string_content, $.escape_sequence)),
        '"',
      ),
    string_content: () => token.immediate(prec(1, /[^"\\\n]+/)),
    escape_sequence: () => token.immediate(/\\["\\n]/),

    ratio: () => token(seq(/[0-9]+/, ':', /[0-9]+/)),
    size: () => token(seq(/[0-9]+/, 'x', /[0-9]+/)),
    number: () => token(/-?[0-9]+(\.[0-9]+)?/),
    version: () => token(/[0-9]+\.[0-9]+(\.[0-9]+)?/),

    upper_name: () => /[A-Z][A-Za-z0-9]*/,
    lower_name: () => lower,
    profile_name: () => token(seq(lower, '/', lower)),
  },
});
