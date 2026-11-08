import { ir } from '@dac/compiler';

export type Presentation = ir.Presentation;

export function profilesFor(project: ir.Project, screen: ir.Screen) {
  return project.profiles.filter((p) => screen.targets.includes(p.name));
}

/** How the flow presents `name`: sheet or modal when every `go` to it says so; undefined if anything pushes it or nothing opens it. */
export const presentationOf = ir.presentationOf;
