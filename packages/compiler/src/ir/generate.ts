import { mkdirSync, writeFileSync } from 'node:fs';

import { renderIrJsonSchema, SCHEMA_PATH } from './json-schema.js';

mkdirSync(new URL('.', SCHEMA_PATH), { recursive: true });
writeFileSync(SCHEMA_PATH, await renderIrJsonSchema());
console.log(`wrote ${SCHEMA_PATH.pathname}`);
