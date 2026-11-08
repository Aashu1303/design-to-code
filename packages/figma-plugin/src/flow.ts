import { actualFidelity } from './actual-fidelity.js';
import { ir } from '@dac/compiler';
import type { Bundle } from './index.js';
import {
  buildFrameJobs,
  pageRight,
  presentationOf,
  type BuildReport,
  type FrameApi,
  type FrameJob,
} from './frames.js';
import { prepareLibrary, type LibraryApi } from './library.js';

export type FlowPage = Pick<
  PageNode,
  'appendChild' | 'children' | 'flowStartingPoints'
>;
export interface FlowOptions {
  start?: string;
  force?: boolean;
}
export interface FlowReport extends BuildReport {
  created: string[];
  updated: string[];
  unchanged: string[];
  removed: string[];
  reactions: number;
  interactionGaps: { id: string; part: string; reason: string }[];
  start: string;
  // Every sheet/modal destination. Figma's plugin API cannot set overlay position: set it once in the
  // Prototype panel; the frame is updated in place, so it survives re-export.
  overlays: {
    frame: string;
    kind: 'sheet' | 'modal';
    position: 'Bottom center' | 'Center';
    current: OverlayPositionType;
  }[];
}
export interface FlowItem {
  screen: ir.Screen;
  state: string;
}

const GAP = 80;
const ROW_GAP = 160;

const hash = (text: string) => {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
};
// A frame depends only on the tokens and library mappings its own tree uses, so unrelated edits leave it alone.
const contentHash = (
  bundle: Bundle,
  profile: ir.Profile,
  elements: ir.Element[],
) => {
  const tokens = new Set(['color.background', 'color.border']);
  const natives = new Set<string>();
  const scan = (value: unknown): void => {
    if (Array.isArray(value)) value.forEach(scan);
    else if (value && typeof value === 'object') {
      const o = value as Record<string, unknown>;
      if (o.kind === 'token') tokens.add(`${o.category}.${o.name}`);
      if (o.kind === 'native') natives.add(String(o.type));
      for (const [key, v] of Object.entries(o)) if (key !== 'span') scan(v);
    }
  };
  scan(elements);
  return hash(
    JSON.stringify(
      [
        'frames-v2',
        profile,
        elements,
        bundle.ir.tokens?.filter((t) => tokens.has(t.path)),
        [...natives]
          .sort()
          .map((name) => [name, bundle.figmaMapping?.components[name]]),
      ],
      (key, value) => (key === 'span' ? undefined : value),
    ),
  );
};

// Figma reads reactions back with the deprecated `action` beside `actions` and defaults filled in.
const semantic = (reaction: Reaction) => {
  const r = reaction as Reaction & { action?: Action };
  return JSON.stringify([
    r.trigger,
    (r.actions ?? (r.action ? [r.action] : [])).map((a) =>
      a.type === 'NODE'
        ? [
            a.type,
            a.destinationId,
            a.navigation,
            a.transition ?? null,
            a.overlayRelativePosition ?? null,
          ]
        : [a.type],
    ),
  ]);
};
const same = (a: readonly Reaction[], b: readonly Reaction[]) =>
  a.length === b.length && a.every((r, i) => semantic(r) === semantic(b[i]!));

const children = (el: ir.Element) => {
  const empty = el.props.empty?.value;
  return el.type === 'List' &&
    el.kind === 'primitive' &&
    !el.children.length &&
    empty?.kind === 'component'
    ? [empty.element]
    : el.children;
};
const walk = (elements: ir.Element[], visit: (el: ir.Element) => void) => {
  for (const el of elements) {
    visit(el);
    walk(children(el), visit);
  }
};
const treeOf = (screen: ir.Screen, state: string) =>
  ir.applyState(screen, state);

// Left to right: start screen, then each screen reached by `go`, breadth first; a screen's states sit right after it.
export function flowOrder(bundle: Bundle, start?: string): FlowItem[] {
  const { screens } = bundle.ir;
  const byName = new Map(screens.map((s) => [s.name, s]));
  const targeted = new Set<string>();
  const edges = new Map<string, string[]>();
  for (const screen of screens) {
    const out: string[] = [];
    for (const state of ['default', ...screen.states.map((s) => s.name)])
      walk(treeOf(screen, state), (el) => {
        for (const i of el.interactions)
          if (i.action.kind === 'go') {
            targeted.add(i.action.screen);
            out.push(i.action.screen);
          }
      });
    edges.set(screen.name, out);
  }
  const first =
    start ?? (screens.find((s) => !targeted.has(s.name)) ?? screens[0])?.name;
  const seen = new Set<string>();
  const order: ir.Screen[] = [];
  for (const root of [first, ...screens.map((s) => s.name)]) {
    if (!root || seen.has(root)) continue;
    seen.add(root);
    const queue = [root];
    for (let name = queue.shift(); name; name = queue.shift()) {
      order.push(byName.get(name)!);
      for (const next of edges.get(name) ?? [])
        if (byName.has(next) && !seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
    }
  }
  return order.flatMap((screen) =>
    ['default', ...screen.states.map((s) => s.name)].map((state) => ({
      screen,
      state,
    })),
  );
}

const frameName = (item: FlowItem, profile: ir.Profile) =>
  `${item.screen.name}${item.state === 'default' ? '' : ` / ${item.state}`} · ${profile.name}`;
const keyOf = (screen: string, state: string, profile: string) =>
  JSON.stringify([screen, state, profile]);

export async function buildFlow(
  api: FrameApi & LibraryApi,
  page: FlowPage,
  bundle: Bundle,
  options: FlowOptions = {},
  variables: Variable[] = [],
): Promise<FlowReport> {
  if (options.start && !bundle.ir.screens.some((s) => s.name === options.start))
    throw new Error(`Unknown start screen "${options.start}".`);
  const items = flowOrder(bundle, options.start);
  if (!items.length) throw new Error('The project has no screens.');
  const start = options.start ?? items[0]!.screen.name;
  const profiles = bundle.ir.profiles.filter((p) =>
    bundle.profiles.includes(p.name),
  );
  const existing = new Map<string, FrameNode>();
  const warnings: string[] = [];
  const warn = (message: string) => {
    if (!warnings.includes(message)) warnings.push(message);
  };
  for (const node of page.children) {
    if (node.type !== 'FRAME' || node.getPluginData('dacFlow') !== '1')
      continue;
    const key = keyOf(
      node.getPluginData('dacScreen'),
      node.getPluginData('dacState'),
      node.getPluginData('dacProfile'),
    );
    if (existing.has(key))
      warn(
        `Duplicate flow frame "${node.name}" left untouched; delete it or the copy will keep stale content.`,
      );
    else existing.set(key, node);
  }

  const wanted = new Map<
    string,
    { job: FrameJob; item: FlowItem; hash: string }
  >();
  const created: string[] = [];
  const updated: string[] = [];
  const unchanged: string[] = [];
  profiles.forEach((profile, row) => {
    const y = profiles
      .slice(0, row)
      .reduce((sum, p) => sum + p.viewport.height + ROW_GAP, 0);
    // New frames clear all page content; existing frames keep designer positions.
    let x = pageRight(page);
    for (const item of items) {
      if (!item.screen.targets.includes(profile.name)) continue;
      const elements = treeOf(item.screen, item.state);
      const key = keyOf(item.screen.name, item.state, profile.name);
      const old = existing.get(key);
      wanted.set(key, {
        item,
        hash: hash(
          contentHash(bundle, profile, elements) +
            (presentationOf(bundle.ir, item.screen.name) ?? 'push'),
        ),
        job: {
          name: frameName(item, profile),
          profile,
          elements,
          presentation: presentationOf(bundle.ir, item.screen.name),
          ...(old ? { existing: old } : { x, y }),
          data: {
            dacFlow: '1',
            dacScreen: item.screen.name,
            dacState: item.state,
            dacProfile: profile.name,
          },
        },
      });
      if (!old) x += profile.viewport.width + GAP;
    }
  });

  const dirty = [...wanted.entries()].filter(([, w]) => {
    const old = w.job.existing;
    if (!old) return true;
    return options.force || old.getPluginData('dacHash') !== w.hash;
  });
  for (const [, w] of wanted) {
    if (!w.job.existing) created.push(w.job.name);
    else if (dirty.some(([, d]) => d === w)) updated.push(w.job.name);
    else unchanged.push(w.job.name);
    w.job.data!.dacHash = w.hash;
  }

  const instanceFor = dirty.length
    ? await prepareLibrary(
        api,
        bundle,
        dirty.flatMap(([, w]) => w.job.elements),
      )
    : undefined;
  const built = buildFrameJobs(
    api,
    page,
    bundle,
    dirty.map(([, w]) => w.job),
    variables,
    instanceFor,
  );

  const removed: string[] = [];
  const removedIds = new Set<string>();
  for (const [key, node] of existing)
    if (!wanted.has(key)) {
      removed.push(node.name);
      removedIds.add(node.id);
      node.remove();
    }

  const frameOf = (screen: string, state: string, profile: string) =>
    wanted.get(keyOf(screen, state, profile));
  const builtFor = new Map(
    dirty.map(([, w], i) => [w, built.frames[i]!] as const),
  );
  const frames = [...wanted.values()].map((w) => ({
    w,
    frame: (w.job.existing ?? builtFor.get(w))!,
  }));
  const frameFor = new Map(frames.map(({ w, frame }) => [w, frame]));
  const nodeFor = (screen: string, state: string, profile: string) => {
    const w = frameOf(screen, state, profile);
    return w ? frameFor.get(w) : undefined;
  };

  let reactions = 0;
  const interactionGaps: FlowReport['interactionGaps'] = [];
  const overlays = new Map<FrameNode, Set<'sheet' | 'modal'>>();
  for (const { w, frame } of frames) {
    const profile = w.job.profile.name;
    const byId = new Map<string, SceneNode>();
    for (const node of frame.findAll((n) => n.getPluginData('dacId') !== ''))
      if (!byId.has(node.getPluginData('dacId')))
        byId.set(node.getPluginData('dacId'), node);
    const desired = new Map<SceneNode, Reaction[]>();
    walk(w.job.elements, (el) => {
      for (const i of el.interactions) {
        let target = byId.get(el.id);
        if (i.part) {
          const path =
            bundle.figmaMapping?.components[el.type]?.parts?.[i.part]?.path;
          let reason = path ? '' : 'missing part mapping';
          if (path)
            for (const segment of path) {
              const matches: SceneNode[] =
                target && 'children' in target
                  ? target.children.filter((n) => n.name === segment)
                  : [];
              if (matches.length !== 1) {
                reason = matches.length
                  ? 'ambiguous layer path'
                  : 'missing layer path';
                target = undefined;
                break;
              }
              target = matches[0];
              if (target?.visible === false) {
                reason = 'hidden target';
                target = undefined;
                break;
              }
            }
          if (!target || !path || !('setReactionsAsync' in target)) {
            reason ||= 'unsupported target';
            interactionGaps.push({ id: el.id, part: i.part, reason });
            warn(
              `${el.span.file}:${el.span.start.line}: interaction gap ${el.type}.${i.part}: ${reason}`,
            );
            continue;
          }
        }
        if (!target) continue;
        const list = desired.get(target) ?? [];
        desired.set(target, list);
        const trigger: Trigger = {
          type: i.trigger === 'tap' ? 'ON_CLICK' : 'ON_PRESS',
        };
        const a = i.action;
        let action: Action | undefined;
        const nav = (
          dest: FrameNode | undefined,
          navigation: 'NAVIGATE' | 'OVERLAY',
          label: string,
        ) => {
          if (!dest) {
            warn(
              `${el.span.file}:${el.span.start.line}: ${label} has no frame for ${profile}; no prototype link`,
            );
            return undefined;
          }
          return {
            type: 'NODE',
            destinationId: dest.id,
            navigation,
            transition: null,
          } satisfies Action;
        };
        if (a.kind === 'back') action = { type: 'BACK' };
        else if (a.kind === 'state')
          action = nav(
            nodeFor(w.item.screen.name, a.state, profile),
            'NAVIGATE',
            `state ${a.state}`,
          );
        else {
          const dest = nodeFor(a.screen, 'default', profile);
          action = nav(
            dest,
            a.presentation === 'push' ? 'NAVIGATE' : 'OVERLAY',
            `go ${a.screen}`,
          );
          if (dest && a.presentation !== 'push') {
            const kinds = overlays.get(dest) ?? new Set();
            kinds.add(a.presentation);
            overlays.set(dest, kinds);
          }
        }
        if (action) list.push({ trigger, actions: [action] });
      }
    });
    const managed = frame.findAll(
      (node) => node.getPluginData('dacReactions') === '1',
    );
    for (const node of new Set([
      ...byId.values(),
      ...desired.keys(),
      ...managed,
    ])) {
      const want = desired.get(node) ?? [];
      if (!('setReactionsAsync' in node)) continue;
      const owned = node.getPluginData('dacReactions') === '1';
      // Reactions the library put on an instance are not ours to clear.
      if (!want.length && !owned) continue;
      if (!same(want, node.reactions)) {
        try {
          await node.setReactionsAsync(want);
          reactions += want.length;
        } catch (error) {
          const reason = `cannot write reactions: ${String(error)}`;
          interactionGaps.push({
            id: node.getPluginData('dacId') || node.id,
            part: node.name,
            reason,
          });
          warn(`interaction gap ${node.name}: ${reason}`);
          continue;
        }
      }
      node.setPluginData('dacReactions', want.length ? '1' : '');
    }
  }

  const overlayList: FlowReport['overlays'] = [];
  for (const { frame } of frames)
    for (const kind of overlays.get(frame) ?? [])
      overlayList.push({
        frame: frame.name,
        kind,
        position: kind === 'sheet' ? 'Bottom center' : 'Center',
        current: frame.overlayPositionType,
      });

  const flowIds = new Set(frames.map(({ frame }) => frame.id));
  const startPoints = frames
    .filter(
      ({ w }) => w.item.screen.name === start && w.item.state === 'default',
    )
    .map(({ frame, w }) => ({
      nodeId: frame.id,
      name: `${start} · ${w.job.profile.name}`,
    }));
  const kept = page.flowStartingPoints.filter(
    (p) => !flowIds.has(p.nodeId) && !removedIds.has(p.nodeId),
  );
  const next = [...startPoints, ...kept];
  if (JSON.stringify(next) !== JSON.stringify(page.flowStartingPoints))
    page.flowStartingPoints = next;

  return {
    ...built,
    fidelity: actualFidelity(
      bundle,
      frames.map(({ w, frame }) => ({
        frame,
        tree: {
          screen: w.item.screen.name,
          state: w.item.state,
          profile: w.job.profile.name,
          elements: w.job.elements,
        },
      })),
    ),
    frames: frames.map(({ frame }) => frame),
    warnings: [...built.warnings, ...warnings],
    created,
    updated,
    unchanged,
    removed,
    reactions,
    interactionGaps,
    start,
    overlays: overlayList,
  };
}

export const overlayTodo = (report: Pick<FlowReport, 'overlays'>) =>
  report.overlays
    .filter(
      (o) =>
        o.current !== (o.position === 'Center' ? 'CENTER' : 'BOTTOM_CENTER'),
    )
    .map(
      (o) =>
        `Set Overlay position of "${o.frame}" to ${o.position} (${o.kind}) in Figma's Prototype panel once; re-export keeps it.`,
    );
