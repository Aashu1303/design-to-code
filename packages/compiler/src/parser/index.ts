import { renderFrame } from '../diagnostics.js';
import { lex, keywords, type Token, type TokenKind } from '../lexer/index.js';
import type { Diagnostic, SourceRange } from '../diagnostics.js';
import type {
  Action,
  Block,
  File,
  Name,
  Node,
  Reference,
  TypeNode,
  Value,
} from './ast.js';
export type * from './ast.js';

export interface ParseResult {
  ast: File;
  diagnostics: Diagnostic[];
}

export function parse(source: string, file = '<input>'): ParseResult {
  const result = lex(source, file);
  const diagnostics = result.diagnostics;
  const tokens = result.tokens.filter((t) => t.kind !== 'COMMENT');
  const lines = source.split('\n');
  const lexerLines = new Set(diagnostics.map((d) => d.line));
  const flaggedLines = new Set(lexerLines);
  let lastSignificant: Token | undefined;
  let i = 0;
  let depth = 0;
  const peek = () => tokens[i] ?? tokens[tokens.length - 1]!;
  const at = (kind: TokenKind) => peek().kind === kind;
  const take = () => {
    const t = peek();
    if (t.kind !== 'EOF') i++;
    if (!['NEWLINE', 'INDENT', 'DEDENT', 'EOF'].includes(t.kind))
      lastSignificant = t;
    return t;
  };
  const span = (start: Token): SourceRange => ({
    file,
    start: start.range.start,
    end:
      lastSignificant &&
      lastSignificant.range.end.offset >= start.range.start.offset
        ? lastSignificant.range.end
        : start.range.end,
  });
  const error = (
    code: string,
    message: string,
    token = peek(),
    hint = 'Remove this text or write a named property or declaration.',
  ) => {
    if (token.kind === 'INDENT') {
      let next = i;
      while (
        ['INDENT', 'DEDENT', 'NEWLINE'].includes(tokens[next]?.kind ?? 'EOF')
      )
        next++;
      token = tokens[next] ?? token;
    }
    const range = token.range;
    if (flaggedLines.has(range.start.line)) return;
    flaggedLines.add(range.start.line);
    const line = (lines[range.start.line - 1] ?? '').replace(/\r$/, '');
    const column = [...line.slice(0, range.start.column - 1)].length + 1;
    const endColumn =
      range.end.line === range.start.line ? range.end.column : line.length + 1;
    const width = [...line.slice(range.start.column - 1, endColumn - 1)].length;
    diagnostics.push({
      file,
      line: range.start.line,
      column,
      code,
      severity: 'error',
      message,
      hint,
      range,
      frame: renderFrame(
        line.replaceAll('\t', '→'),
        range.start.line,
        column,
        width,
      ),
    });
  };
  const expectedWords: Partial<Record<TokenKind, string>> = {
    UPPER: 'a name starting with a capital letter',
    LOWER: 'a name starting with a lowercase letter',
    PROFILE_NAME: 'a profile name such as ios/phone',
    VERSION: 'a version such as 3.2',
    NEWLINE: 'the end of the line',
    INDENT: 'an indented body',
    DEDENT: 'the end of this block',
  };
  const expect = (kind: TokenKind) => {
    if (at(kind)) return take();
    const expected = expectedWords[kind] ?? `"${kind}"`;
    const found = ['NEWLINE', 'EOF', 'DEDENT'].includes(peek().kind)
      ? 'the end of the line'
      : `"${peek().text}"`;
    error(
      'DAC036',
      `Expected ${expected}, found ${found}.`,
      peek(),
      `Write ${expected} here.`,
    );
    return undefined;
  };
  const name = (kind: TokenKind): Name | undefined => {
    const t = expect(kind);
    return t && { text: t.text, range: t.range };
  };
  const finish = () => {
    const end = lastSignificant;
    if (!at('NEWLINE') && !at('EOF') && !at('DEDENT')) {
      error('DAC036', 'Unexpected text after this line.');
      while (!at('NEWLINE') && !at('EOF') && !at('DEDENT')) take();
    }
    if (at('NEWLINE')) take();
    lastSignificant = end;
  };
  const reference = (): Reference => {
    const start = peek();
    const n = name('UPPER');
    const variant = at('.') ? (take(), name('LOWER')) : undefined;
    return {
      kind: 'reference',
      ...(n && { name: n }),
      ...(variant && { variant }),
      range: span(start),
    };
  };
  const profileName = (): Name | undefined => {
    const n = name('PROFILE_NAME');
    if (
      n &&
      n.text.split('/').some((p) => (keywords as readonly string[]).includes(p))
    )
      error('DAC036', 'Reserved words cannot be profile name segments.', {
        ...peek(),
        range: n.range,
      });
    return n;
  };
  const value = (): Value | undefined => {
    const t = peek();
    if (at('UPPER')) return reference();
    if (at('[')) {
      take();
      const items: Value[] = [];
      if (++depth > 128) {
        error('DAC036', 'Value nesting is too deep.');
        depth--;
        return { kind: 'list', items, range: span(t) };
      }
      while (!at(']') && !at('NEWLINE') && !at('EOF') && !at('DEDENT')) {
        const before = i;
        const item = value();
        if (item) items.push(item);
        if (i === before) take();
        if (!at(',')) break;
        take();
        if (at(']'))
          error('DAC036', 'A comma must be followed by a list item.');
      }
      expect(']');
      depth--;
      return { kind: 'list', items, range: span(t) };
    }
    const kinds = {
      STRING: 'string',
      NUMBER: 'number',
      RATIO: 'ratio',
      SIZE: 'size',
      LOWER: 'name',
      PROFILE_NAME: 'profileName',
      true: 'boolean',
      false: 'boolean',
      none: 'none',
    } as const;
    if (Object.hasOwn(kinds, t.kind)) {
      if (at('PROFILE_NAME')) profileName();
      else take();
      return {
        kind: kinds[t.kind as keyof typeof kinds],
        text: t.text,
        value: t.value,
        range: t.range,
      };
    }
    error('DAC036', 'Expected a value.');
    return undefined;
  };
  const action = (): Action | undefined => {
    const t = peek();
    if (['NEWLINE', 'DEDENT', 'EOF'].includes(t.kind)) {
      error('DAC036', 'Expected an action.');
      return undefined;
    }
    take();
    if (t.kind === 'go') {
      const target = reference();
      let presentation: Name | undefined;
      if (at('as')) {
        take();
        presentation = name('LOWER');
        if (presentation && !['sheet', 'modal'].includes(presentation.text))
          error('DAC036', 'Presentation must be sheet or modal.', {
            ...t,
            range: presentation.range,
          });
      }
      return {
        kind: 'go',
        target,
        ...(presentation && { presentation }),
        range: span(t),
      };
    }
    if (t.kind === 'state') {
      const target = name('LOWER');
      return { kind: 'state', ...(target && { target }), range: span(t) };
    }
    if (t.text === 'back') return { kind: 'back', range: t.range };
    error('DAC036', 'Expected go, back or state action.', t);
    return undefined;
  };
  const type = (): TypeNode | undefined => {
    const t = peek();
    const n = name('UPPER');
    if (!n) return undefined;
    let item: Name | undefined;
    let list = false;
    if (at('<')) {
      take();
      item = name('UPPER');
      expect('>');
    } else if (at('[')) {
      take();
      expect(']');
      list = true;
    }
    return {
      kind: 'type',
      name: n,
      ...(item && { item }),
      list,
      range: span(t),
    };
  };
  const body = (parent?: Block): Node[] => {
    const nodes: Node[] = [];
    let phase = 0;
    let usesEnded = false;
    const seen = new Set<string>();
    let variantMode: 'element' | 'group' | undefined;
    while (!at('EOF') && !(parent && at('DEDENT'))) {
      if (at('NEWLINE')) {
        take();
        continue;
      }
      const before = i;
      const node = statement(parent);
      if (node) {
        const property =
          node.kind === 'property' || node.kind === 'interaction';
        if (!parent) {
          if (node.kind === 'use' && usesEnded)
            error(
              'DAC036',
              'use declarations must precede other declarations.',
              tokens[before],
            );
          if (node.kind !== 'use') usesEnded = true;
        } else {
          if (
            property &&
            phase > 0 &&
            ['element', 'screen'].includes(parent.kind)
          )
            error(
              'DAC003',
              `The ${node.kind === 'property' ? node.name.text : `on ${node.event?.text ?? ''}`} property comes after a child in ${parent.name?.text ?? parent.kind}; move it above the first child.`,
              tokens[before],
              'Move this property above the first child.',
            );
          if (node.kind === 'element' || node.kind === 'children') {
            if (phase === 2)
              error(
                'DAC036',
                'Elements must precede state blocks.',
                tokens[before],
              );
            phase = Math.max(phase, 1);
          }
          if (node.kind === 'state') phase = 2;
          if (parent.kind === 'component') {
            const rank =
              node.kind === 'props'
                ? 0
                : node.kind === 'variant'
                  ? 1
                  : node.kind === 'parts'
                    ? 2
                    : 3;
            if (
              rank < phase ||
              (node.kind === 'props' && seen.has('props')) ||
              (node.kind === 'parts' && seen.has('parts')) ||
              (node.kind === 'element' && seen.has('element'))
            )
              error(
                'DAC036',
                'Component bodies require props, variants, parts, then at most one root.',
                tokens[before],
              );
            phase = rank;
          }
          if (
            parent.kind === 'screen' &&
            parent.variant &&
            (node.kind === 'element' || node.kind === 'group')
          ) {
            if (variantMode && variantMode !== node.kind)
              error(
                'DAC030',
                'Screen variant bodies cannot mix override groups and elements.',
                tokens[before],
              );
            variantMode ??= node.kind;
          }
        }
        seen.add(node.kind);
        nodes.push(node);
      }
      if (i === before) take();
    }
    return nodes;
  };
  const statement = (parent?: Block): Node | undefined => {
    const t = peek();
    const context = parent?.kind;
    if (at('use') && !parent) {
      take();
      const n = name('LOWER');
      expect('@');
      const version = name('VERSION');
      finish();
      return {
        kind: 'use',
        ...(n && { name: n }),
        ...(version && { version }),
        range: span(t),
      };
    }
    if (
      at('on') &&
      ['element', 'variant', 'group', 'screen', 'profile'].includes(
        context ?? '',
      )
    ) {
      take();
      const event = name('LOWER');
      if (event && !['tap', 'longpress'].includes(event.text))
        error(
          'DAC036',
          'Expected tap or longpress.',
          { ...t, range: event.range },
          'Replace this event name with tap or longpress.',
        );
      const part = at('LOWER') ? name('LOWER') : undefined;
      expect(':');
      const a = action();
      finish();
      return {
        kind: 'interaction',
        ...(event && { event }),
        ...(part && { part }),
        ...(a && { action: a }),
        range: span(t),
      };
    }
    if ((at('LOWER') || at('children')) && tokens[i + 1]?.kind === ':') {
      if (context === 'screen' && parent?.variant)
        error(
          'DAC036',
          'Screen variants contain override groups or elements.',
          t,
        );
      const n = { text: take().text, range: t.range };
      take();
      if (context === 'props') {
        const ty = type();
        const d = at('=') ? (take(), value()) : undefined;
        finish();
        return {
          kind: 'prop',
          name: n,
          ...(ty && { type: ty }),
          ...(d && { default: d }),
          range: span(t),
        };
      }
      if (
        ['element', 'screen', 'variant', 'group', 'profile'].includes(
          context ?? '',
        )
      ) {
        const v = value();
        finish();
        return {
          kind: 'property',
          name: n,
          ...(v && { value: v }),
          range: span(t),
        };
      }
      error('DAC036', 'Properties are not allowed here.', t);
      finish();
      if (at('INDENT')) skipBlock();
      return undefined;
    }
    if (at('children') && (context === 'element' || context === 'screen')) {
      if (context === 'screen')
        error(
          'DAC027',
          `The children marker cannot appear in screen ${parent?.name?.text ?? ''}.`,
          t,
          'Remove this marker; write child elements under an instance instead.',
        );
      take();
      finish();
      const range = span(t);
      if (context === 'screen' && at('INDENT')) skipBlock();
      return { kind: 'children', range };
    }
    let kind: Block['kind'] | undefined;
    if (!parent && ['component', 'screen', 'profile'].includes(t.kind))
      kind = t.kind as Block['kind'];
    else if (
      at('UPPER') &&
      ['component', 'screen', 'element'].includes(context ?? '')
    )
      kind = 'element';
    else if (t.text === 'parts' && context === 'component') kind = 'parts';
    else if (at('LOWER') && context === 'parts') kind = 'part';
    else if (at('props') && context === 'component') kind = 'props';
    else if (at('variant') && context === 'component') kind = 'variant';
    else if (at('state') && context === 'screen' && !parent?.variant)
      kind = 'state';
    else if (
      at('LOWER') &&
      (context === 'state' ||
        context === 'profile' ||
        (context === 'screen' && parent?.variant))
    )
      kind = 'group';
    if (!kind) {
      error('DAC036', 'Unexpected syntax in this block.', t);
      if (at('INDENT')) {
        skipBlock();
      } else {
        take();
        finish();
        if (at('INDENT')) skipBlock();
      }
      return undefined;
    }
    if (kind !== 'element' && kind !== 'group' && kind !== 'part') take();
    const block: Block = { kind, body: [], range: t.range };
    if (
      ['component', 'screen'].includes(kind) &&
      ['NEWLINE', 'EOF'].includes(peek().kind)
    )
      error(
        'DAC036',
        `This ${kind} needs a name.`,
        t,
        `Add a name starting with a capital letter after ${kind}.`,
      );
    const blockName =
      kind === 'profile'
        ? profileName()
        : ['props', 'parts'].includes(kind)
          ? undefined
          : name(
              ['variant', 'state', 'group', 'part'].includes(kind)
                ? 'LOWER'
                : 'UPPER',
            );
    if (blockName) block.name = blockName;
    if ((kind === 'element' || kind === 'screen') && at('.')) {
      take();
      const variant = name('LOWER');
      if (variant) block.variant = variant;
    }
    if (kind === 'component' || kind === 'screen') {
      if (at('native')) {
        const n = take();
        if (kind === 'screen')
          error('DAC036', 'native is only allowed on components.', n);
        block.native = { text: n.text, range: n.range };
      }
      if (at('extends')) {
        if (block.native)
          error(
            'DAC020',
            'A component header cannot combine native and extends.',
            { ...t, range: block.native.range },
            'Remove native or remove extends and its base name.',
          );
        take();
        block.base = reference();
        if (kind === 'component' && block.base.variant)
          error(
            'DAC036',
            'A component must extend a component name without a dot.',
            { ...t, range: block.base.range },
          );
        if (kind === 'screen' && block.base.variant)
          error('DAC033', 'extends must name a base screen, not a variant.', {
            ...t,
            range: block.base.range,
          });
      }
      if (at('native') && block.base) {
        error(
          'DAC020',
          'A component header cannot combine native and extends.',
          peek(),
          'Remove native or remove extends and its base name.',
        );
        const n = take();
        block.native = { text: n.text, range: n.range };
      }
      if (kind === 'screen' && block.variant && !block.base)
        error('DAC036', 'A screen variant requires extends.');
      if (kind === 'screen' && !block.variant && block.base)
        error('DAC036', 'Only a dotted screen variant may extend a screen.');
    }
    finish();
    if (at('INDENT')) {
      if (++depth > 128) {
        error('DAC001', 'Nesting exceeds the supported depth.');
        skipBlock();
      } else {
        take();
        block.body = body(block);
        expect('DEDENT');
      }
      depth--;
    } else if (
      kind !== 'element' &&
      kind !== 'part' &&
      !lexerLines.has(peek().range.start.line)
    )
      error(
        'DAC001',
        'This declaration requires a nonempty body indented by 2 spaces.',
        t,
        'Indent at least one child by 2 spaces under this line.',
      );
    block.range = span(t);
    return block;
  };
  const skipBlock = () => {
    let nesting = 0;
    do {
      const t = take();
      if (t.kind === 'INDENT') nesting++;
      if (t.kind === 'DEDENT') nesting--;
    } while (nesting > 0 && !at('EOF'));
  };
  const nodes = body();
  return {
    ast: {
      kind: 'file',
      body: nodes,
      comments: result.tokens
        .filter((t) => t.kind === 'COMMENT')
        .map((t) => ({ text: t.text, range: t.range })),
      range: {
        file,
        start: { line: 1, column: 1, offset: 0 },
        end: peek().range.end,
      },
    },
    diagnostics,
  };
}
