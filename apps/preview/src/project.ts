import type { ir } from '@dac/compiler';

export function profilesFor(project: ir.Project, screen: ir.Screen) {
  return project.profiles.filter((p) => screen.targets.includes(p.name));
}
