import console from 'node:console';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const pkg = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const root = resolve(pkg, '../..');
const roots = ['fixtures/listing', 'examples/rasoi'];
const tmp = mkdtempSync(join(tmpdir(), 'tree-sitter-dac-'));

const dacFiles = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? dacFiles(join(dir, e.name))
      : e.name.endsWith('.dac')
        ? [join(dir, e.name)]
        : [],
  );

// Files that parse with an ERROR or MISSING node, as reported by the CLI.
const failures = (files) => {
  const list = join(tmp, 'paths.txt');
  writeFileSync(list, files.join('\n'));
  const r = spawnSync(
    'pnpm',
    ['exec', 'tree-sitter', 'parse', '--quiet', '--paths', list],
    { cwd: pkg, encoding: 'utf8' },
  );
  if (r.error || r.status === null)
    throw r.error ?? new Error('tree-sitter did not run');
  const bad = r.stdout
    .split('\n')
    .filter((l) => /\((ERROR|MISSING)\b/.test(l))
    .map((l) => resolve(pkg, l.split('\t')[0]));
  if (r.status !== 0 && bad.length === 0)
    throw new Error(
      `tree-sitter parse failed unexpectedly (exit ${r.status}):\n${r.stderr}`,
    );
  return bad;
};

try {
  const files = roots.flatMap((r) => dacFiles(join(root, r)));
  const failed = failures(files);
  if (failed.length > 0) {
    for (const f of failed)
      console.error(`ERROR/MISSING: ${relative(root, f)}`);
    console.error(`${failed.length} of ${files.length} files failed to parse`);
    process.exit(1);
  }

  const bad = [
    'screen A\n\ttargets: [web/desktop]\n',
    'screen A\n  targets: [web/desktop]\n  Text\n    text: "oops\n',
  ].map((src, i) => {
    const f = join(tmp, `bad${i}.dac`);
    writeFileSync(f, src);
    return f;
  });
  if (failures(bad).length !== bad.length) {
    console.error(
      'a deliberately malformed file parsed without ERROR or MISSING',
    );
    process.exit(1);
  }
  console.log(
    `parsed ${files.length} .dac files from ${roots.join(', ')} with no ERROR or MISSING node`,
  );
} finally {
  rmSync(tmp, { recursive: true, force: true });
}
