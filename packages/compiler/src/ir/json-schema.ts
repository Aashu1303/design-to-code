import { format } from 'prettier';
import { z } from 'zod';

import { ProjectShape } from './schema.js';

export const SCHEMA_PATH = new URL(
  '../../schema/ir.schema.json',
  import.meta.url,
);

export function irJsonSchema() {
  return z.toJSONSchema(ProjectShape, { target: 'draft-2020-12' });
}

export function renderIrJsonSchema(): Promise<string> {
  return format(JSON.stringify(irJsonSchema()), { parser: 'json' });
}
