import { ir, FigmaMapping } from '@dac/compiler';
import { z } from 'zod';

export const BUNDLE_VERSION = '1';

export const Bundle = z
  .strictObject({
    bundleVersion: z.literal(BUNDLE_VERSION),
    ir: ir.ProjectShape,
    profiles: z.array(z.string().min(1)).min(1),
    figmaMapping: FigmaMapping.optional(),
    figmaKeys: z.record(
      z.string().regex(/^[A-Z][A-Za-z0-9]*$/),
      z.string().trim().min(1),
    ),
  })
  .superRefine((bundle, ctx) => {
    const report = (message: string, path: (string | number)[]) =>
      ctx.addIssue({ code: 'custom', message, path });
    ir.checkProject(bundle.ir, (message, path) =>
      report(message, ['ir', ...path]),
    );
    const names = new Set(bundle.ir.profiles.map((profile) => profile.name));
    const selected = new Set<string>();
    bundle.profiles.forEach((name, i) => {
      if (!names.has(name))
        report(`Unknown profile "${name}"`, ['profiles', i]);
      if (selected.has(name))
        report(`Duplicate profile "${name}"`, ['profiles', i]);
      selected.add(name);
    });
    if (bundle.figmaMapping) {
      const expected = Object.fromEntries(
        Object.entries(bundle.figmaMapping.components).map(([name, entry]) => [
          name,
          entry.key,
        ]),
      );
      for (const name of new Set([
        ...Object.keys(expected),
        ...Object.keys(bundle.figmaKeys),
      ]))
        if (expected[name] !== bundle.figmaKeys[name])
          report(`Figma key for "${name}" does not match the mapping`, [
            'figmaKeys',
            name,
          ]);
    }
    for (const name of Object.keys(bundle.figmaKeys)) {
      if (!bundle.ir.components.some((component) => component.name === name))
        report(`Unknown component "${name}"`, ['figmaKeys', name]);
    }
  });
export type Bundle = z.infer<typeof Bundle>;

export function buildBundle(
  project: ir.Project,
  mapping: FigmaMapping,
  profiles = project.profiles.map((profile) => profile.name),
): Bundle {
  const checked = FigmaMapping.parse(mapping);
  for (const component of project.components)
    if (component.native && !checked.components[component.name])
      throw new Error(
        `Missing Figma mapping for native component "${component.name}"`,
      );
  return Bundle.parse({
    bundleVersion: BUNDLE_VERSION,
    ir: project,
    profiles,
    figmaMapping: checked,
    figmaKeys: Object.fromEntries(
      Object.entries(checked.components).map(([name, entry]) => [
        name,
        entry.key,
      ]),
    ),
  });
}

export function listScreens(bundle: Bundle) {
  return bundle.ir.screens.map((screen) => ({
    name: screen.name,
    targets: screen.targets,
    profiles: bundle.ir.profiles.filter(
      (profile) =>
        bundle.profiles.includes(profile.name) &&
        screen.targets.includes(profile.name),
    ),
  }));
}

export function parseBundle(
  text: string,
): { success: true; bundle: Bundle } | { success: false; errors: string[] } {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return {
      success: false,
      errors: ['Invalid JSON. Paste or choose a JSON bundle file.'],
    };
  }
  const result = Bundle.safeParse(value);
  return result.success
    ? { success: true, bundle: result.data }
    : {
        success: false,
        errors: result.error.issues.map(
          (issue) => `${issue.path.join('.') || 'bundle'}: ${issue.message}`,
        ),
      };
}

export { forecastFidelity, fidelityMarkdown } from './fidelity.js';
export type { FidelityReport } from './fidelity.js';
