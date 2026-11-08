#!/usr/bin/env tsx
import { run } from './index.js';

process.exitCode = run(process.argv.slice(2), {
  out: (line) => console.log(line),
  err: (line) => console.error(line),
});
