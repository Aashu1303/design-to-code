import process from 'node:process';
import { appendFileSync, writeFileSync } from 'node:fs';
import { validateTag, notes } from './releases.mjs';
const info = validateTag(process.argv[2]);
writeFileSync('dist-release-notes.md', notes(info.component, info.version));
const output = `component=${info.component}\nversion=${info.version}\nasset=${info.asset(info.version)}\ntitle=${info.title} v${info.version}\n`;
if (process.env.GITHUB_OUTPUT)
  appendFileSync(process.env.GITHUB_OUTPUT, output);
else process.stdout.write(output);
