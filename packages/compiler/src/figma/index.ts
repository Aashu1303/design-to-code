import { z } from 'zod';
import { loadTokens } from '../tokens/index.js';
import { enumValues, loadRegistries, tokenIndex } from '../metadata/index.js';
import type { Diagnostic, SourceRange } from '../diagnostics.js';
import type { Component } from '../ir/index.js';
import type { CompileFile, SymbolEntry } from '../lower/types.js';
import { diagnostic } from '../lower/diagnostics.js';
import { keyRanges, range, syntaxErrorOffset } from '../tokens/json.js';

const nonempty = z.string().trim().min(1);
export const FigmaMapping = z.strictObject({
  version: z.literal('1'),
  components: z.record(
    z.string().regex(/^[A-Z][A-Za-z0-9]*$/),
    z.strictObject({
      key: nonempty,
      slot: nonempty.optional(),
      parts: z
        .record(nonempty, z.strictObject({ path: z.array(nonempty).min(1) }))
        .optional(),
      variants: z.record(
        nonempty,
        z.strictObject({ properties: z.record(nonempty, nonempty) }),
      ),
      props: z.record(
        nonempty,
        z
          .strictObject({
            name: nonempty,
            path: nonempty.optional(),
            values: z.record(nonempty, nonempty).optional(),
            kind: z.enum(['text', 'boolean', 'instance swap', 'variant']),
          })
          .refine(
            (prop) =>
              !prop.values ||
              prop.kind === 'variant' ||
              prop.kind === 'instance swap',
            {
              message:
                'values is only allowed on variant and instance swap props',
              path: ['values'],
            },
          ),
      ),
    }),
  ),
});
export type FigmaMapping = z.infer<typeof FigmaMapping>;

export function loadFigmaMapping(
  files: CompileFile[],
  components: Component[],
) {
  const diagnostics: Diagnostic[] = [];
  const { registries } = loadRegistries(files);
  const tokens = tokenIndex(loadTokens(files).tokens);
  const symbols: SymbolEntry[] = [];
  let mapping: FigmaMapping | undefined;
  const mappingFiles = files
    .filter((file) => /(^|\/)figma\.json$/.test(file.path))
    .sort((a, b) => a.path.localeCompare(b.path));
  const report = (file: CompileFile, at: SourceRange, message: string) =>
    diagnostics.push(
      diagnostic(
        file,
        at,
        'DAC052',
        message,
        'Repair the Figma mapping to match the design system.',
      ),
    );
  for (const file of mappingFiles) {
    if (mappingFiles.length > 1) {
      report(
        file,
        range(file, 0),
        'Only one figma.json mapping is allowed per project.',
      );
      continue;
    }
    let value: unknown;
    try {
      value = JSON.parse(file.source.replace(/^\uFEFF/, ''));
    } catch {
      report(
        file,
        range(file, syntaxErrorOffset(file.source)),
        'Malformed JSON Figma mapping.',
      );
      continue;
    }
    const ranges = keyRanges(file);
    const at = (path: string[]): SourceRange => {
      for (let length = path.length; length > 0; length--) {
        const found = ranges.get(JSON.stringify(path.slice(0, length)));
        if (found) return found;
      }
      return range(file, 0);
    };
    const parsed = FigmaMapping.safeParse(value);
    if (!parsed.success) {
      for (const issue of parsed.error.issues)
        report(
          file,
          at(issue.path.map(String)),
          `Invalid Figma mapping: ${issue.message}`,
        );
      continue;
    }
    mapping = parsed.data;
    for (const [name, entry] of Object.entries(mapping.components)) {
      const component = components.find((candidate) => candidate.name === name);
      if (!component) {
        report(
          file,
          at(['components', name]),
          `Unknown mapped component ${name}.`,
        );
        continue;
      }
      for (const part of Object.keys(entry.parts ?? {})) {
        if (!component.parts?.includes(part))
          report(
            file,
            at(['components', name, 'parts', part]),
            `Unknown mapped part ${name}.${part}.`,
          );
        else
          symbols.push({
            kind: 'part',
            name: part,
            owner: component.extends ?? name,
            file: file.path,
            range: at(['components', name, 'parts', part]),
            declaration: false,
          });
      }
      if (entry.slot && !component.slot)
        report(
          file,
          at(['components', name, 'slot']),
          `Mapped slot on ${name} requires a slot prop.`,
        );
      symbols.push({
        kind: 'component',
        name,
        file: file.path,
        range: at(['components', name]),
        declaration: false,
      });
      for (const variant of Object.keys(entry.variants))
        if (!component.variants.some((candidate) => candidate.name === variant))
          report(
            file,
            at(['components', name, 'variants', variant]),
            `Unknown mapped variant ${name}.${variant}.`,
          );
      for (const [prop, mapped] of Object.entries(entry.props)) {
        const declaration = component.props.find(
          (candidate) => candidate.name === prop,
        );
        if (!declaration) {
          report(
            file,
            at(['components', name, 'props', prop]),
            `Unknown mapped prop ${name}.${prop}.`,
          );
          continue;
        }
        const type = declaration.type;
        const valid = (key: string) => {
          if (type.kind === 'text') return true;
          if (type.kind === 'bool') return key === 'true' || key === 'false';
          if (type.kind === 'ds')
            return (
              enumValues(type.name, components, registries).includes(key) ||
              tokens.matches(type.name, key).length === 1
            );
          if (type.kind === 'icon' || type.kind === 'image') {
            if (registries.assets)
              return registries.assets[
                type.kind === 'icon' ? 'icons' : 'images'
              ].includes(key);
            return components.some(
              (c) =>
                c.props.some(
                  (p) =>
                    p.default?.kind === 'asset' &&
                    p.default.assetKind === type.kind &&
                    p.default.name === key,
                ) ||
                c.variants.some((v) =>
                  Object.values(v.values).some(
                    ({ value }) =>
                      value.kind === 'asset' &&
                      value.assetKind === type.kind &&
                      value.name === key,
                  ),
                ),
            );
          }
          return false;
        };
        for (const key of Object.keys(mapped.values ?? {}))
          if (!valid(key))
            report(
              file,
              at(['components', name, 'props', prop, 'values', key]),
              `Invalid value-map key ${key} for ${name}.${prop}.`,
            );
      }
    }
    for (const component of components)
      if (
        component.native &&
        !Object.hasOwn(mapping.components, component.name)
      ) {
        const source = files.find(
          (candidate) => candidate.path === component.span.file,
        );
        if (source)
          report(
            source,
            component.span,
            `Native component ${component.name} is missing from the Figma mapping.`,
          );
      }
  }
  return { mapping, diagnostics, symbols };
}
