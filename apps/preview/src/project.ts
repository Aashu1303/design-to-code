import { ir } from '@dac/compiler';

export type Loaded =
  { ok: true; project: ir.Project } | { ok: false; errors: string[] };

export function loadProject(json: unknown): Loaded {
  const r = ir.Project.safeParse(json);
  if (r.success) return { ok: true, project: r.data };
  return {
    ok: false,
    errors: r.error.issues.map(
      (i) => `${i.path.join('.') || '(root)'}: ${i.message}`,
    ),
  };
}

export function profilesFor(project: ir.Project, screen: ir.Screen) {
  return project.profiles.filter((p) => screen.targets.includes(p.name));
}
