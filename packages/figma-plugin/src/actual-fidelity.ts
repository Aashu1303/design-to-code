import type { Bundle } from './index.js';
import {
  fidelityReport,
  mappingGaps,
  type FidelityTree,
  type FidelityReason,
} from './fidelity.js';

export function actualFidelity(
  bundle: Bundle,
  frames: { tree: FidelityTree; frame: FrameNode }[],
) {
  const nodes = new Map(
    frames.map(({ tree, frame }) => [
      tree,
      new Map(
        frame
          .findAll((n) => !!n.getPluginData('dacId'))
          .map((n) => [n.getPluginData('dacId'), n]),
      ),
    ]),
  );
  return fidelityReport(
    'actual',
    frames.map((f) => f.tree),
    (el, tree) => {
      const node = nodes.get(tree)?.get(el.id);
      const instance = el.kind === 'native' && node?.type === 'INSTANCE';
      const reason = node?.getPluginData('dacFallback');
      const reasons = mappingGaps(bundle, el);
      if (instance) {
        const gaps: string[] = JSON.parse(node.getPluginData('dacGap') || '[]');
        reasons.push(
          ...gaps.map((reason) => ({ kind: 'property-gap' as const, reason })),
        );
      }
      if (!instance && el.kind === 'native') {
        const fallback: FidelityReason = {
          kind: 'blocking',
          reason: reason || 'Exported node is not a library instance',
        };
        if (
          !reasons.some(
            (r) => r.kind === fallback.kind && r.reason === fallback.reason,
          )
        )
          reasons.push(fallback);
      }
      return { instance, reasons };
    },
  );
}
