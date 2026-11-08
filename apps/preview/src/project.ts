import type { ir } from '@dac/compiler';

export function profilesFor(project: ir.Project, screen: ir.Screen) {
  return project.profiles.filter((p) => screen.targets.includes(p.name));
}

export type Presentation = 'sheet' | 'modal';

/** How the flow presents `name`: sheet or modal when every `go` to it says so; undefined if anything pushes it or nothing opens it. */
export function presentationOf(
  project: ir.Project,
  name: string,
): Presentation | undefined {
  const found = new Set<string>();
  const walk = (els: ir.Element[]) => {
    for (const el of els) {
      for (const { action } of el.interactions)
        if (action.kind === 'go' && action.screen === name)
          found.add(action.presentation);
      walk(el.children);
    }
  };
  for (const s of project.screens) {
    walk(s.elements);
    for (const st of s.states) walk(st.effects.map((e) => e.element));
  }
  if (found.size !== 1) return undefined;
  const only = [...found][0];
  return only === 'sheet' || only === 'modal' ? only : undefined;
}
