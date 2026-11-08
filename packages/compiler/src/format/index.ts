import type { Diagnostic } from '../diagnostics.js';
import { parse } from '../parser/index.js';
import type {
  Action,
  Block,
  File,
  Node,
  Reference,
  TypeNode,
  Value,
} from '../parser/ast.js';

export interface FormatOptions {
  /** DS definition order of property names for a component, when known. */
  propertyOrder?: (component: string) => readonly string[] | undefined;
}

export interface FormatResult {
  text: string;
  diagnostics: Diagnostic[];
}

type Trivia = { blank: true } | { comment: string };

const reference = (r: Reference) =>
  `${r.name?.text ?? ''}${r.variant ? `.${r.variant.text}` : ''}`;

const quote = (s: string) =>
  `"${s.replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('\n', '\\n')}"`;

const value = (v: Value): string =>
  v.kind === 'reference'
    ? reference(v)
    : v.kind === 'list'
      ? `[${v.items.map(value).join(', ')}]`
      : v.kind === 'string'
        ? quote(v.value)
        : v.text;

const action = (a: Action) =>
  a.kind === 'back'
    ? 'back'
    : a.kind === 'state'
      ? `state ${a.target && !('kind' in a.target) ? a.target.text : ''}`
      : `go ${a.target && 'kind' in a.target ? reference(a.target) : ''}${a.presentation ? ` as ${a.presentation.text}` : ''}`;

const type = (t: TypeNode) =>
  t.item
    ? `${t.name.text}<${t.item.text}>`
    : `${t.name.text}${t.list ? '[]' : ''}`;

function head(n: Node): string {
  switch (n.kind) {
    case 'use':
      return `use ${n.name?.text ?? ''}@${n.version?.text ?? ''}`;
    case 'children':
      return 'children';
    case 'property':
      return `${n.name.text}: ${n.value ? value(n.value) : ''}`;
    case 'interaction':
      return `on ${n.event?.text ?? ''}${n.part ? ` ${n.part.text}` : ''}: ${n.action ? action(n.action) : ''}`;
    case 'prop':
      return `${n.name.text}: ${n.type ? type(n.type) : ''}${n.default ? ` = ${value(n.default)}` : ''}`;
    default: {
      const name = n.name?.text ?? '';
      const kw = ['element', 'group', 'part'].includes(n.kind)
        ? ''
        : `${n.kind} `;
      return (
        `${kw}${name}${n.variant ? `.${n.variant.text}` : ''}` +
        `${n.native ? ' native' : ''}${n.base ? ` extends ${reference(n.base)}` : ''}`
      ).trimEnd();
    }
  }
}

export function format(
  source: string,
  file = '<input>',
  options: FormatOptions = {},
): FormatResult {
  const { ast, diagnostics } = parse(source, file);
  if (diagnostics.length > 0) return { text: source, diagnostics };
  return { text: print(ast, source, options), diagnostics };
}

const bom = (l = '') => (l.startsWith('\uFEFF') ? 1 : 0);

function print(ast: File, source: string, options: FormatOptions): string {
  const lines = source.split('\n').map((l) => l.replace(/\r$/, ''));
  const trailing = new Map<number, string>();
  for (const c of ast.comments) {
    const line = lines[c.range.start.line - 1] ?? '';
    if (line.slice(0, c.range.start.column - 1).trim() !== '')
      trailing.set(c.range.start.line, c.text.trimEnd());
  }

  const trivia = new Map<Node, Trivia[]>();
  let prev = 0;
  const gather = (upTo: number): Trivia[] => {
    const out: Trivia[] = [];
    for (let l = prev + 1; l < upTo; l++) {
      const t = (lines[l - 1] ?? '').trim();
      if (t === '') out.push({ blank: true });
      else if (t.startsWith('#')) out.push({ comment: t });
    }
    return out;
  };
  let tailDepth = 0;
  const collect = (nodes: Node[], depth = 0) => {
    for (const n of nodes) {
      tailDepth = depth + ('body' in n && n.body.length > 0 ? 1 : 0);
      trivia.set(n, gather(n.range.start.line));
      prev = n.range.start.line;
      if ('body' in n) collect(n.body, depth + 1);
    }
  };
  collect(ast.body);
  const tail = gather(lines.length + 1);

  const out: string[] = [];
  const emitTrivia = (items: Trivia[], indent: string, forceBlank: boolean) => {
    let blank = forceBlank;
    for (const t of items) {
      if ('blank' in t) blank = out.length > 0;
      else {
        if (blank && out[out.length - 1] !== '') out.push('');
        blank = false;
        out.push(`${indent}${t.comment}`);
      }
    }
    return blank;
  };

  const order = (b: Block) => options.propertyOrder?.(b.name?.text ?? '');
  const sortKey = (n: Node, names: readonly string[] | undefined) => {
    if (n.kind === 'interaction') return 3;
    if (n.kind !== 'property') return 1;
    if (n.name.text === 'id') return 0;
    const i = names?.indexOf(n.name.text) ?? -1;
    return i < 0 ? 2 : 1;
  };
  const sorted = (nodes: Node[], names?: readonly string[]) => {
    let end = 0;
    while (
      end < nodes.length &&
      (nodes[end]!.kind === 'property' || nodes[end]!.kind === 'interaction')
    )
      end++;
    const run = nodes
      .slice(0, end)
      .map((n, i) => ({ n, i }))
      .sort((a, b) => {
        const ka = sortKey(a.n, names);
        const kb = sortKey(b.n, names);
        if (ka !== kb) return ka - kb;
        if (ka === 1 && names) {
          const ia =
            a.n.kind === 'property' ? names.indexOf(a.n.name.text) : -1;
          const ib =
            b.n.kind === 'property' ? names.indexOf(b.n.name.text) : -1;
          if (ia >= 0 && ib >= 0 && ia !== ib) return ia - ib;
        }
        return a.i - b.i;
      })
      .map((x) => x.n);
    return [...run, ...nodes.slice(end)];
  };

  const emit = (nodes: Node[], depth: number, names?: readonly string[]) => {
    const indent = '  '.repeat(depth);
    let first = true;
    let prevKind: string | undefined;
    for (const n of depth === 0 ? nodes : sorted(nodes, names)) {
      const items = trivia.get(n) ?? [];
      const start = out.length;
      const top =
        depth === 0 && !first && !(n.kind === 'use' && prevKind === 'use');
      const pending = emitTrivia(items, indent, top);
      if (first) {
        while (out[start] === '') out.splice(start, 1);
      } else if (pending || (top && out.length === start)) {
        if (out[out.length - 1] !== '') out.push('');
      }
      const comment = trailing.get(n.range.start.line);
      out.push(`${indent}${head(n)}${comment ? `  ${comment}` : ''}`);
      first = false;
      prevKind = n.kind;
      if ('body' in n)
        emit(n.body, depth + 1, n.kind === 'element' ? order(n) : undefined);
    }
  };
  emit(ast.body, 0);
  let blank = false;
  let l = prev + 1;
  for (const t of tail) {
    if ('blank' in t) blank = out.length > 0;
    else {
      const level = Math.min(
        Math.floor(((lines[l - 1] ?? '').search(/\S/) - bom(lines[l - 1])) / 2),
        tailDepth,
      );
      if (blank && out[out.length - 1] !== '') out.push('');
      blank = false;
      out.push(`${'  '.repeat(Math.max(level, 0))}${t.comment}`);
    }
    l++;
  }
  while (out[out.length - 1] === '') out.pop();
  return out.length ? `${out.join('\n')}\n` : '';
}
