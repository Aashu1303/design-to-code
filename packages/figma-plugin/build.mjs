import process from 'node:process';
import { Buffer } from 'node:buffer';
import { build } from 'esbuild';
import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';

if (process.argv.includes('--sample')) {
  const result = await build({
    entryPoints: ['src/index.ts'],
    bundle: true,
    platform: 'node',
    format: 'esm',
    write: false,
  });
  const { buildBundle } = await import(
    `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`
  );
  const project = JSON.parse(
    await readFile('../../fixtures/listing/ir/ListingDetail.ir.json', 'utf8'),
  );
  await mkdir('fixtures', { recursive: true });
  await writeFile(
    'fixtures/listing.bundle.json',
    JSON.stringify(buildBundle(project, {}), null, 2) + '\n',
  );
} else {
  await mkdir('dist', { recursive: true });
  await build({
    entryPoints: ['src/main.ts'],
    outfile: 'dist/main.js',
    bundle: true,
    platform: 'browser',
    target: 'es2017',
  });
  const ui = await build({
    entryPoints: ['src/ui.ts'],
    bundle: true,
    platform: 'browser',
    target: 'es2017',
    write: false,
  });
  const html = await readFile('ui.html', 'utf8');
  await writeFile(
    'dist/ui.html',
    html.replace('/* UI_SCRIPT */', () =>
      ui.outputFiles[0].text.replaceAll('</script', '<\\/script'),
    ),
  );
  await copyFile('manifest.json', 'dist/manifest.json');
}
