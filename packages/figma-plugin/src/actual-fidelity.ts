import type { Bundle } from './index.js';
import { fidelityReport, mappingGaps, type FidelityTree } from './fidelity.js';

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
      return {
        instance,
        reasons: [
          ...new Set([
            ...mappingGaps(bundle, el),
            ...(!instance && el.kind === 'native'
              ? [reason || 'Exported node is not a library instance']
              : []),
          ]),
        ],
      };
    },
  );
}
