import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { expect, test } from 'vitest';

import { createServer } from './index.js';
import { hashOf } from './write.js';

const listing = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../fixtures/listing',
);

function copy() {
  const root = mkdtempSync(join(tmpdir(), 'dac-write-'));
  cpSync(listing, root, { recursive: true });
  return root;
}

async function connect(root: string) {
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0.0.0' });
  await Promise.all([createServer(root).connect(a), client.connect(b)]);
  return async (name: string, args: Record<string, unknown>) => {
    const r = await client.callTool({ name, arguments: args });
    const text = (r.content as { text: string }[])[0]!.text;
    return { json: JSON.parse(text), isError: r.isError === true };
  };
}

const file = 'screens/ListingDetail.dac';
const host = `    HostCard
      name: "Meera Rao"
      since: "Host since 2021"
`;

test('apply_edit adds a HostCard and saves it formatted', async () => {
  const root = copy();
  const call = await connect(root);
  const r = await call('apply_edit', {
    file,
    oldText: host,
    newText: `${host}    HostCard
      name: "Second host"
      since: "Host since 2024"
`,
  });
  expect(r.isError).toBe(false);
  const disk = readFileSync(join(root, file), 'utf8');
  expect(disk).toBe(r.json.source);
  expect(disk).toContain('"Second host"');
  expect(r.json.hash).toBe(hashOf(disk));
  expect(r.json.summary).toBe(`Saved ${file}: changed ListingDetail.`);
  expect(
    readdirSync(join(root, 'screens')).some((n) => n.endsWith('.tmp')),
  ).toBe(false);
});

test('unknown component is rejected with DAC004 and the file is unchanged', async () => {
  const root = copy();
  const before = readFileSync(join(root, file));
  const call = await connect(root);
  const r = await call('apply_edit', {
    file,
    oldText: 'HostCard\n',
    newText: 'HostCrad\n',
  });
  expect(r.isError).toBe(true);
  expect(
    r.json.diagnostics.diagnostics.map((d: { code: string }) => d.code),
  ).toContain('DAC004');
  expect(r.json.diagnostics.summary.errors).toBeGreaterThan(0);
  expect(readFileSync(join(root, file)).equals(before)).toBe(true);
});

test('apply_edit needs exactly one match', async () => {
  const root = copy();
  const call = await connect(root);
  const none = await call('apply_edit', {
    file,
    oldText: 'Nope',
    newText: 'x',
  });
  expect(none.json.error).toContain('not found');
  const many = await call('apply_edit', {
    file,
    oldText: 'AttributeRow',
    newText: 'x',
  });
  expect(many.json.error).toContain('3 times');
});

test('update_screen creates a screen variant file', async () => {
  const root = copy();
  const call = await connect(root);
  const source = readFileSync(join(root, file), 'utf8')
    .replace('screen ListingDetail', 'screen ListingDetailB')
    .replace('Contact owner', 'Message host');
  const r = await call('update_screen', {
    file: 'screens/ListingDetailB.dac',
    source,
  });
  expect(r.isError).toBe(false);
  expect(r.json.summary).toBe(
    'Saved screens/ListingDetailB.dac: added ListingDetailB.',
  );
  expect(existsSync(join(root, 'screens/ListingDetailB.dac'))).toBe(true);
});

test('invalid update_screen creates no file', async () => {
  const root = copy();
  const call = await connect(root);
  const r = await call('update_screen', {
    file: 'screens/Bad.dac',
    source: 'screen Bad\n  Nope\n',
  });
  expect(r.isError).toBe(true);
  expect(existsSync(join(root, 'screens/Bad.dac'))).toBe(false);
});

test('syntax errors are rejected with diagnostics', async () => {
  const root = copy();
  const before = readFileSync(join(root, file));
  const call = await connect(root);
  const r = await call('update_screen', {
    file,
    source: 'screen X\n  Text\n   text "a"\n',
  });
  expect(r.isError).toBe(true);
  expect(r.json.diagnostics.diagnostics.length).toBeGreaterThan(0);
  expect(readFileSync(join(root, file)).equals(before)).toBe(true);
});

test('expectedHash rejects stale edits', async () => {
  const root = copy();
  const call = await connect(root);
  const current = readFileSync(join(root, file), 'utf8');
  const stale = await call('apply_edit', {
    file,
    oldText: 'Contact owner',
    newText: 'Call owner',
    expectedHash: 'deadbeef',
  });
  expect(stale.isError).toBe(true);
  expect(stale.json.error).toContain('changed since');
  expect(readFileSync(join(root, file), 'utf8')).toBe(current);
  const ok = await call('apply_edit', {
    file,
    oldText: 'Contact owner',
    newText: 'Call owner',
    expectedHash: hashOf(current),
  });
  expect(ok.isError).toBe(false);
});

test('only .dac under screens/ or ds/, inside the project', async () => {
  const root = copy();
  const outside = mkdtempSync(join(tmpdir(), 'dac-outside-'));
  mkdirSync(join(outside, 'x'));
  symlinkSync(outside, join(root, 'screens/link'));
  symlinkSync(join(outside, 'x'), join(root, 'ds/xlink'));
  const call = await connect(root);
  const ok = 'screen Z\n  targets: [ios/iphone-15]\n\n  Space\n    size: md\n';
  for (const bad of [
    '../Evil.dac',
    'screens/../../Evil.dac',
    '/tmp/Evil.dac',
    'tokens/colors.json',
    'ds/figma.json',
    'README.dac',
    'screens/link/Evil.dac',
    'ds/xlink/Evil.dac',
  ]) {
    const r = await call('update_screen', { file: bad, source: ok });
    expect(r.isError, bad).toBe(true);
  }
  expect(readdirSync(outside)).toEqual(['x']);
  expect(readdirSync(join(outside, 'x'))).toEqual([]);
});

test('a symlinked screen file is not replaced', async () => {
  const root = copy();
  const outsideDir = mkdtempSync(join(tmpdir(), 'dac-outside-'));
  const target = join(outsideDir, 'T.dac');
  writeFileSync(target, 'x');
  symlinkSync(target, join(root, 'screens/T.dac'));
  symlinkSync(join(root, file), join(root, 'screens/InternalLink.dac'));
  const call = await connect(root);
  const r = await call('update_screen', {
    file: 'screens/T.dac',
    source: readFileSync(join(root, file), 'utf8'),
  });
  expect(r.isError).toBe(true);
  expect(readFileSync(target, 'utf8')).toBe('x');
  const edit = await call('apply_edit', {
    file: 'screens/InternalLink.dac',
    oldText: 'Contact owner',
    newText: 'Call owner',
  });
  expect(edit.isError).toBe(true);
  expect(edit.json.error).toContain('symbolic link');
});

const okScreen =
  'use acme-ds@3.2\n\nscreen Z\n  targets: [ios/iphone-15]\n\n  Space\n    size: md\n';

test('symlinked directories inside the root are rejected, including above a new nested file', async () => {
  const root = copy();
  mkdirSync(join(root, 'hidden'));
  symlinkSync('../hidden', join(root, 'screens/internal'));
  const call = await connect(root);
  for (const f of [
    'screens/internal/Hidden.dac',
    'screens/internal/deeper/New.dac',
  ]) {
    const r = await call('update_screen', { file: f, source: okScreen });
    expect(r.isError, f).toBe(true);
    expect(r.json.error).toContain('symbolic link');
  }
  expect(readdirSync(join(root, 'hidden'))).toEqual([]);
});

test('stale temp files are removed before a write, fresh ones are kept', async () => {
  const root = copy();
  const id = '123e4567-e89b-12d3-a456-426614174000';
  const stale = join(root, `screens/.ListingDetail.dac-tmp-${id}`);
  const fresh = join(root, `screens/.Other.dac-tmp-${id}`);
  writeFileSync(stale, 'partial');
  writeFileSync(fresh, 'partial');
  const old = new Date(Date.now() - 120_000);
  utimesSync(stale, old, old);
  const call = await connect(root);
  const r = await call('update_screen', {
    file: 'screens/Z.dac',
    source: okScreen,
  });
  expect(r.isError).toBe(false);
  expect(existsSync(stale)).toBe(false);
  expect(existsSync(fresh)).toBe(true);
  expect(
    readdirSync(join(root, 'screens')).filter((n) => n.includes('-tmp-'))
      .length,
  ).toBe(1);
});

test('update_screen creates an extending variant', async () => {
  const root = copy();
  const call = await connect(root);
  const source = readFileSync(
    join(root, 'screens/ListingDetail.empty.dac'),
    'utf8',
  ).replace('ListingDetail.empty', 'ListingDetail.review');
  const r = await call('update_screen', {
    file: 'screens/ListingDetailReview.dac',
    source,
  });
  expect(r.json.error).toBeUndefined();
  expect(r.isError).toBe(false);
  expect(r.json.summary).toBe(
    'Saved screens/ListingDetailReview.dac: changed ListingDetail.',
  );
});
