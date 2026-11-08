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
      if (!instance && el.kind === 'native') {
        const fallback: FidelityReason = {
          kind: reason?.startsWith('Exposed instance ')
            ? 'property-gap'
            : 'blocking',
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
