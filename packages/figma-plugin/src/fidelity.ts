import { ir } from '@dac/compiler';
import type { Bundle } from './index.js';

export interface FidelityTree {
  screen: string;
  profile: string;
  state: string;
  elements: ir.Element[];
}
export interface FidelityCounts {
  elements: number;
  native: number;
  composed: number;
  primitives: number;
  instances: number;
  placeholders: number;
  share: number | null;
  passes: boolean | null;
}
export interface UnmappedElement {
  screen: string;
  profile: string;
  state: string;
  id: string;
  component: string;
  reason: string;
  file: string;
  line: number;
}
export interface FidelityReport extends FidelityCounts {
  mode: 'forecast' | 'actual';
  target: number;
  screens: (FidelityCounts & { screen: string })[];
  unmapped: UnmappedElement[];
}
export interface FidelityOutcome {
  instance: boolean;
  reasons: string[];
}
const counts = (): FidelityCounts => ({
  elements: 0,
  native: 0,
  composed: 0,
  primitives: 0,
  instances: 0,
  placeholders: 0,
  share: null,
  passes: null,
});
const finish = (c: FidelityCounts) => {
  const components = c.instances + c.placeholders;
  c.share = components ? c.instances / components : null;
  c.passes = c.share === null ? null : c.share >= 0.9;
};

export function renderedChildren(el: ir.Element): ir.Element[] {
  const empty = el.props.empty?.value;
  return el.kind === 'primitive' &&
    el.type === 'List' &&
    !el.children.length &&
    empty?.kind === 'component'
    ? [empty.element]
    : el.children;
}

// Count IR occurrences, excluding implementation layers and unrendered component-reference props.
export function fidelityReport(
  mode: FidelityReport['mode'],
  trees: FidelityTree[],
  outcome: (el: ir.Element, tree: FidelityTree) => FidelityOutcome,
): FidelityReport {
  const report: FidelityReport = {
    ...counts(),
    mode,
    target: 0.9,
    screens: [],
    unmapped: [],
  };
  for (const tree of trees) {
    let screen = report.screens.find((s) => s.screen === tree.screen);
    if (!screen) {
      screen = { ...counts(), screen: tree.screen };
      report.screens.push(screen);
    }
    const visit = (el: ir.Element) => {
      const result = el.kind === 'primitive' ? undefined : outcome(el, tree);
      for (const c of [report, screen]) {
        c.elements++;
        if (el.kind === 'primitive') c.primitives++;
        else {
          if (el.kind === 'native') c.native++;
          else c.composed++;
          if (result!.instance) c.instances++;
          else c.placeholders++;
        }
      }
      for (const reason of result?.reasons ?? [])
        report.unmapped.push({
          screen: tree.screen,
          profile: tree.profile,
          state: tree.state,
          id: el.id,
          component: el.type,
          reason,
          file: el.span.file,
          line: el.span.start.line,
        });
      renderedChildren(el).forEach(visit);
    };
    tree.elements.forEach(visit);
  }
  [report, ...report.screens].forEach(finish);
  return report;
}

export function mappingGaps(bundle: Bundle, el: ir.Element): string[] {
  if (el.kind !== 'native')
    return ['Composed component rendered as an auto layout frame'];
  const mapping = bundle.figmaMapping?.components[el.type];
  if (!mapping?.key) return [`No mapping for ${el.type}`];
  const reasons: string[] = [];
  if (el.variant && !mapping.variants[el.variant])
    reasons.push(`No mapping for variant ${el.type}.${el.variant}`);
  if (el.children.length && !mapping.slot)
    reasons.push('Native slot children have no placement in the mapping');
  const omitted = Object.entries(el.props)
    .filter(
      ([name, prop]) =>
        prop.value.kind !== 'none' &&
        !mapping.props[name] &&
        !['width', 'height', 'children'].includes(name),
    )
    .map(([name]) => name);
  if (omitted.length)
    reasons.push(`Props without Figma mappings: ${omitted.join(', ')}`);
  return reasons;
}

export function exportTrees(bundle: Bundle, states = true): FidelityTree[] {
  return bundle.ir.screens.flatMap((screen) =>
    bundle.profiles
      .filter((profile) => screen.targets.includes(profile))
      .flatMap((profile) =>
        (states
          ? ['default', ...screen.states.map((s) => s.name)]
          : ['default']
        ).map((state) => ({
          screen: screen.name,
          profile,
          state,
          elements: ir.applyState(screen, state),
        })),
      ),
  );
}

export function forecastFidelity(bundle: Bundle): FidelityReport {
  return fidelityReport('forecast', exportTrees(bundle), (el) => {
    const reasons = mappingGaps(bundle, el);
    return { instance: reasons.length === 0, reasons };
  });
}

const percentage = (c: FidelityCounts) =>
  c.share === null ? 'N/A' : `${(c.share * 100).toFixed(1)}%`;
export const fidelityHeadline = (r: FidelityReport) =>
  `${r.mode === 'forecast' ? 'Forecast' : 'Actual'} fidelity: ${percentage(r)} — ${r.passes === null ? 'N/A (no components)' : r.passes ? 'PASS' : 'FAIL'} (target ≥ 90%)`;
export function fidelityMarkdown(r: FidelityReport): string {
  const escape = (s: string) => s.replaceAll('|', '\\|').replaceAll('\n', ' ');
  return [
    `# ${fidelityHeadline(r)}`,
    r.mode === 'forecast'
      ? 'Mapping-only forecast; library availability, properties and slots require verification in Figma. Includes all named states and target profiles. Any mapping gap counts as a forecast placeholder; actual exports may retain library defaults and report the gap on a linked instance.'
      : 'Observed exported nodes, including unchanged flow frames.',
    `${r.elements} elements: ${r.native} native, ${r.composed} composed, ${r.primitives} primitives. ${r.instances} library instances; ${r.placeholders} placeholders. Share = instances / (instances + placeholders); primitives excluded.`,
    '| Screen | Native | Composed | Primitives | Instances | Placeholders | Share |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: |',
    ...r.screens.map(
      (s) =>
        `| ${escape(s.screen)} | ${s.native} | ${s.composed} | ${s.primitives} | ${s.instances} | ${s.placeholders} | ${percentage(s)} |`,
    ),
    '',
    '## Unmapped elements and fidelity gaps',
    ...r.unmapped.map(
      (u) =>
        `- ${escape(u.file)}:${u.line} — ${escape(u.component)} (${escape(u.id)}; ${escape(u.screen)} / ${escape(u.state)} / ${escape(u.profile)}): ${escape(u.reason)}`,
    ),
    ...(r.unmapped.length ? [] : ['None.']),
  ].join('\n');
}
