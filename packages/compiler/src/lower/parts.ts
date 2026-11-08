import type {
  Component,
  Element,
  Screen,
  TemplateElement,
} from '../ir/index.js';
import type { CompileFile } from './types.js';
import type { Diagnostic } from '../diagnostics.js';
import { diagnostic } from './diagnostics.js';

export function validateParts(
  components: Component[],
  screens: Screen[],
  files: CompileFile[],
  diagnostics: Diagnostic[],
) {
  const byName = new Map(components.map((c) => [c.name, c]));
  const sources = new Map(files.map((f) => [f.path, f]));
  const reported = new Set(
    diagnostics.map((d) => `${d.file}:${d.range.start.offset}:${d.code}`),
  );
  const visit = (el: Element | TemplateElement) => {
    const component = byName.get(el.type);
    const seen = new Set<string>();
    const bare = new Set(
      el.interactions.filter((i) => !i.part).map((i) => i.trigger),
    );
    const parts = new Set(
      el.interactions.filter((i) => i.part).map((i) => i.trigger),
    );
    for (const i of el.interactions) {
      let code: string | undefined;
      let message = '';
      if (i.part && (!component?.native || !component.parts?.length)) {
        code = 'DAC058';
        message = `${el.type} has no actionable parts.`;
      } else if (i.part && !component?.parts?.includes(i.part)) {
        code = 'DAC057';
        message = `Undeclared part ${i.part} on ${el.type}.`;
      } else if (seen.has(`${i.trigger}:${i.part ?? ''}`)) {
        code = i.part ? 'DAC060' : 'DAC048';
        message = 'Duplicate interaction for this trigger and part.';
      } else if (bare.has(i.trigger) && parts.has(i.trigger)) {
        code = 'DAC061';
        message = 'Bare and part actions cannot share a trigger.';
      }
      seen.add(`${i.trigger}:${i.part ?? ''}`);
      const file = sources.get(i.span.file);
      const key = `${i.span.file}:${i.span.start.offset}:${code}`;
      if (code && file && !reported.has(key)) {
        reported.add(key);
        const text = file.source.slice(i.span.start.offset, i.span.end.offset);
        const match = /^on\s+\w+\s+(\w+)/.exec(text);
        const offset = match && i.part ? match[0].length - match[1]!.length : 0;
        const range =
          code === 'DAC057' && match
            ? {
                file: i.span.file,
                start: {
                  ...i.span.start,
                  offset: i.span.start.offset + offset,
                  column: i.span.start.column + offset,
                },
                end: {
                  ...i.span.start,
                  offset: i.span.start.offset + offset + match[1]!.length,
                  column: i.span.start.column + offset + match[1]!.length,
                },
              }
            : i.span;
        diagnostics.push(
          diagnostic(
            file,
            range,
            code,
            message,
            'Use one action per declared part, or one bare action.',
            code === 'DAC057' ? component?.parts : [],
          ),
        );
      }
    }
    for (const p of Object.values(el.props)) {
      const refs = (v: unknown): void => {
        if (!v || typeof v !== 'object') return;
        if ('element' in v) visit(v.element as Element);
        if ('items' in v) (v.items as unknown[]).forEach(refs);
      };
      refs(p.value);
    }
    el.children.forEach((child) => {
      if (child.kind !== 'slot') visit(child);
    });
  };
  components.forEach((c) => {
    if (c.root) visit(c.root);
  });
  screens.forEach((s) => {
    s.elements.forEach(visit);
    s.states.forEach((st) => st.effects.forEach((e) => visit(e.element)));
  });
}
