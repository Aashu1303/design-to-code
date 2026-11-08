import { z } from 'zod';
import type { CompileFile } from '../lower/types.js';
import type { Diagnostic } from '../diagnostics.js';
import { diagnostic } from '../lower/diagnostics.js';
import { range, syntaxErrorOffset } from '../tokens/json.js';

export interface Registries {
  enums?: Record<string, string[]>;
  assets?: { icons: string[]; images: string[] };
}
const names = z
  .array(z.string().regex(/^[a-z][A-Za-z0-9-]*$/))
  .refine(
    (items) => new Set(items).size === items.length,
    'Names must be unique.',
  );
const enums = z.record(z.string().regex(/^[A-Z][A-Za-z0-9]*$/), names);
const assets = z.strictObject({ icons: names, images: names });

export function loadRegistries(files: CompileFile[]) {
  const registries: Registries = {};
  const diagnostics: Diagnostic[] = [];
  for (const kind of ['enums', 'assets'] as const) {
    const matches = files.filter((f) =>
      new RegExp(`(^|/)ds/${kind}\\.json$`).test(f.path),
    );
    for (const file of matches) {
      let offset = 0;
      try {
        if (matches.length !== 1)
          throw new Error(`Only one ${kind} registry is allowed.`);
        let raw: unknown;
        try {
          raw = JSON.parse(file.source.replace(/^\uFEFF/, ''));
        } catch {
          offset = syntaxErrorOffset(file.source);
          throw new Error('Malformed JSON.');
        }
        if (kind === 'enums') registries.enums = enums.parse(raw);
        else registries.assets = assets.parse(raw);
      } catch (error) {
        diagnostics.push(
          diagnostic(
            file,
            range(file, offset),
            'DAC056',
            `Invalid ${kind} registry: ${error instanceof Error ? error.message : 'invalid data'}`,
            'Repair the DS registry.',
          ),
        );
      }
    }
  }
  return { registries, diagnostics };
}
