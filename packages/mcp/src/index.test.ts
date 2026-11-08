import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { expect, test } from 'vitest';

import { createServer } from './index.js';

const listing = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../fixtures/listing',
);

async function connect(root = listing) {
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0.0.0' });
  await Promise.all([createServer(root).connect(a), client.connect(b)]);
  return async (name: string, args: Record<string, unknown> = {}) => {
    const r = await client.callTool({ name, arguments: args });
    const text = (r.content as { text: string }[])[0]!.text;
    return { text, isError: r.isError === true };
  };
}

test('lists the six read tools', async () => {
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0.0.0' });
  await Promise.all([createServer(listing).connect(a), client.connect(b)]);
  const { tools } = await client.listTools();
  expect(tools.map((t) => t.name).sort()).toEqual([
    'get_component',
    'get_screen',
    'list_components',
    'list_screens',
    'list_tokens',
    'validate',
  ]);
});

test('list_components', async () => {
  const call = await connect();
  const { text, isError } = await call('list_components');
  expect(isError).toBe(false);
  const list = JSON.parse(text);
  expect(list).toHaveLength(10);
  expect(list.find((c: { name: string }) => c.name === 'Button')).toEqual({
    name: 'Button',
    kind: 'native',
    variants: ['primary', 'secondary', 'ghost'],
    props: 'label: Text, tone: Tone = primary',
  });
});

test('get_component', async () => {
  const call = await connect();
  const c = JSON.parse((await call('get_component', { name: 'Button' })).text);
  expect(c.props[1]).toEqual({
    name: 'tone',
    type: 'Tone',
    default: 'primary',
  });
  expect(c.variants[0]).toEqual({ name: 'primary', sets: { tone: 'primary' } });
  expect(c.figma.props.label).toBe('Label#sample:0 (text)');
  expect(c.figma.variants.primary).toEqual({ Tone: 'primary' });
  const nav = JSON.parse(
    (await call('get_component', { name: 'NavBar' })).text,
  );
  expect(nav.slot).toBe('Slot<IconButton>');
  const missing = await call('get_component', { name: 'Nope' });
  expect(missing.isError).toBe(true);
});

test('list_screens', async () => {
  const call = await connect();
  const screens = JSON.parse((await call('list_screens')).text);
  const detail = screens.find(
    (s: { name: string }) => s.name === 'ListingDetail',
  );
  expect(detail.states).toEqual(['saved']);
  expect(detail.targets).toEqual([
    'ios/iphone-15',
    'android/compact',
    'web/desktop',
  ]);
  expect(detail.variants).toEqual(['ListingDetail.empty']);
});

test('get_screen ListingDetail stays under 3,000 tokens', async () => {
  const call = await connect();
  const { text, isError } = await call('get_screen', { name: 'ListingDetail' });
  expect(isError).toBe(false);
  expect(text).toContain('screen ListingDetail');
  expect(text).toContain(
    'Button native; props label: Text, tone: Tone = primary',
  );
  expect(text).toContain('EmptyState');
  expect(text).not.toContain('\nSheet native');
  const tokens = Math.ceil(text.length / 4);
  console.log(
    `get_screen ListingDetail: ${text.length} chars ≈ ${tokens} tokens`,
  );
  expect(tokens).toBeLessThan(3000);
  expect((await call('get_screen', { name: 'Nope' })).isError).toBe(true);
});

test('list_tokens', async () => {
  const call = await connect();
  const all = JSON.parse((await call('list_tokens')).text);
  expect(Object.keys(all).sort()).toEqual([
    'color',
    'radius',
    'spacing',
    'type',
  ]);
  expect(all.spacing.md).toBe('16px');
  const color = JSON.parse(
    (await call('list_tokens', { category: 'color' })).text,
  );
  expect(Object.keys(color)).toEqual(['color']);
  expect(color.color.primary).toBe('#1F5EFF');
  expect(color.color.background).toMatchObject({
    light: expect.any(String),
    dark: expect.any(String),
  });
});

test('validate compiles a proposal without writing', async () => {
  const call = await connect();
  const good = JSON.parse(
    (
      await call('validate', {
        file: 'screens/New.dac',
        source:
          'use acme-ds@3.2\n\nscreen New\n  targets: [ios/iphone-15]\n\n  Text\n    text: "Hi"\n',
      })
    ).text,
  );
  expect(good.summary.errors).toBe(0);
  const bad = JSON.parse(
    (
      await call('validate', {
        file: 'screens/New.dac',
        source:
          'use acme-ds@3.2\n\nscreen New\n  targets: [ios/iphone-15]\n\n  Missing\n',
      })
    ).text,
  );
  expect(bad.summary.errors).toBeGreaterThan(0);
  expect(bad.diagnostics[0]).toMatchObject({
    file: 'screens/New.dac',
    code: 'DAC004',
  });
  expect(Object.keys(bad.diagnostics[0]).sort()).toEqual([
    'code',
    'file',
    'hint',
    'message',
    'range',
    'severity',
  ]);
  expect(
    (await call('validate', { file: '../x.dac', source: '' })).isError,
  ).toBe(true);
});

test('compile errors come back as tool errors with diagnostics', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'dac-mcp-'));
  mkdirSync(join(dir, 'screens'));
  writeFileSync(join(dir, 'screens/A.dac'), 'screen A\n  Missing\n');
  const call = await connect(dir);
  const r = await call('list_screens');
  expect(r.isError).toBe(true);
  expect(JSON.parse(r.text).diagnostics.length).toBeGreaterThan(0);
  writeFileSync(
    join(dir, 'screens/A.dac'),
    'use x@1.0\n\nscreen A\n  targets: [web/desktop]\n\n  Stack\n    gap: sm\n',
  );
  expect(
    JSON.parse(
      (await call('validate', { file: 'screens/A.dac', source: '' })).text,
    ).summary,
  ).toBeDefined();
});

test('recompiles per call quickly on the sample', async () => {
  const call = await connect();
  await call('list_screens');
  const start = performance.now();
  const runs = 5;
  for (let i = 0; i < runs; i++)
    await call('validate', {
      file: 'screens/X.dac',
      source: `use acme-ds@3.2\n\nscreen X${'a'.repeat(i)}\n  targets: [web/desktop]\n\n  Space\n    size: md\n`,
    });
  const each = (performance.now() - start) / runs;
  console.log(`validate: ${each.toFixed(1)} ms per call`);
  expect(each).toBeLessThan(50);
});
