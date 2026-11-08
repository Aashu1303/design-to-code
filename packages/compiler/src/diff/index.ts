import type { Project } from '../ir/schema.js';
import type { SourceRange as Span } from '../diagnostics.js';
import { diffElements } from './elements.js';
import {
  equal,
  semantic,
  type Change,
  type ChangeKind,
  type DiffOutput,
} from './model.js';
export type { Change, ChangeKind, DiffOutput, Json } from './model.js';
export { label as elementLabel } from './elements.js';

export function diffProjects(before: Project, after: Project): Change[] {
  const changes: Change[] = [];
  function emit(
    kind: ChangeKind,
    path: string,
    screen: string | null,
    a?: unknown,
    b?: unknown,
    beforeRange?: Span,
    afterRange?: Span,
  ) {
    changes.push({
      kind,
      screen,
      path,
      ...(a !== undefined ? { before: semantic(a) } : {}),
      ...(b !== undefined ? { after: semantic(b) } : {}),
      ...(beforeRange ? { beforeRange } : {}),
      ...(afterRange ? { afterRange } : {}),
    });
  }
  function declarations<T extends { name: string; span: Span }>(
    a: T[],
    b: T[],
    visit: (name: string, x?: T, y?: T) => void,
  ) {
    const old = new Map(a.map((x) => [x.name, x])),
      next = new Map(b.map((x) => [x.name, x]));
    for (const name of [...new Set([...old.keys(), ...next.keys()])].sort())
      visit(name, old.get(name), next.get(name));
  }
  declarations(before.components, after.components, (name, a, b) => {
    if (!a || !b || !equal(a, b))
      emit(
        !a ? 'component-added' : !b ? 'component-removed' : 'component-changed',
        name,
        null,
        a,
        b,
        a?.span,
        b?.span,
      );
  });
  const oldTokens = new Map((before.tokens ?? []).map((t) => [t.path, t])),
    nextTokens = new Map((after.tokens ?? []).map((t) => [t.path, t]));
  for (const path of [
    ...new Set([...oldTokens.keys(), ...nextTokens.keys()]),
  ].sort()) {
    const a = oldTokens.get(path),
      b = nextTokens.get(path);
    for (const theme of ['light', 'dark'] as const)
      if (!equal(a?.values[theme], b?.values[theme]) || a?.type !== b?.type)
        emit(
          'token-changed',
          `${path}.${theme}`,
          null,
          a ? { type: a.type, value: a.values[theme] } : undefined,
          b ? { type: b.type, value: b.values[theme] } : undefined,
        );
  }
  declarations(before.screens, after.screens, (name, a, b) => {
    if (!a || !b) {
      emit(
        a ? 'screen-removed' : 'screen-added',
        name,
        name,
        a,
        b,
        a?.span,
        b?.span,
      );
      return;
    }
    if (!equal([...a.targets].sort(), [...b.targets].sort()))
      emit(
        'screen-targets-changed',
        name,
        name,
        a.targets,
        b.targets,
        a.span,
        b.span,
      );
    changes.push(...diffElements(a.elements, b.elements, name));
    declarations(a.states, b.states, (state, x, y) => {
      if (!x || !y || !equal(x, y))
        emit(
          !x ? 'state-added' : !y ? 'state-removed' : 'state-changed',
          state,
          name,
          x,
          y,
          x?.span,
          y?.span,
        );
    });
  });
  return changes.sort(
    (a, b) =>
      (a.screen ?? '').localeCompare(b.screen ?? '') ||
      a.path.localeCompare(b.path) ||
      a.kind.localeCompare(b.kind),
  );
}
export function formatDiffJson(changes: Change[]): string {
  const output: DiffOutput = { version: '1', changes };
  return JSON.stringify(output, null, 2) + '\n';
}
export function formatDiffText(changes: Change[]): string {
  const display = (value: unknown): string => {
    if (typeof value === 'string') return value;
    if (
      value &&
      typeof value === 'object' &&
      'kind' in value &&
      'value' in value
    )
      return display(value.value);
    return JSON.stringify(value);
  };
  return changes
    .map((c) => {
      let detail = '';
      if (
        [
          'prop-changed',
          'variant-changed',
          'component-swapped',
          'token-changed',
          'screen-targets-changed',
        ].includes(c.kind)
      )
        detail = ` (${display(c.before)} → ${display(c.after)})`;
      if (c.kind === 'navigation-changed') {
        const actions = (value: unknown) =>
          Array.isArray(value)
            ? value
                .map((interaction) => {
                  const action = interaction.action;
                  return `${interaction.trigger}: ${action.kind}${action.screen ? ` ${action.screen} as ${action.presentation}` : action.state ? ` ${action.state}` : ''}`;
                })
                .join(', ') || 'none'
            : 'none';
        detail = ` (${actions(c.before)} → ${actions(c.after)})`;
      }
      return `${c.screen ?? 'Design system'}: ${c.kind.replaceAll('-', ' ')} ${c.path}${detail}`;
    })
    .join('\n');
}
