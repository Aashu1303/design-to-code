import { EventEmitter } from 'node:events';
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, expect, test, vi } from 'vitest';

import {
  EVENT,
  READY,
  createSession,
  dacLive,
  type LiveState,
} from './live.js';

const listing = resolve(import.meta.dirname, '../../../fixtures/listing');
const screenFile = 'screens/ListingDetail.dac';

const copies: string[] = [];
afterAll(() => {
  for (const dir of copies) rmSync(dir, { recursive: true, force: true });
});

function copy(): string {
  const dir = mkdtempSync(join(tmpdir(), 'dac-live-'));
  cpSync(listing, dir, { recursive: true });
  copies.push(dir);
  return dir;
}

function fakeServer() {
  const sent: LiveState[] = [];
  const handlers = new Map<string, (data: unknown, client: unknown) => void>();
  const watcher = Object.assign(new EventEmitter(), { add: vi.fn() });
  const server = {
    watcher,
    ws: {
      send: (event: string, data: LiveState) => {
        expect(event).toBe(EVENT);
        sent.push(data);
      },
      on: (event: string, fn: (data: unknown, client: unknown) => void) =>
        void handlers.set(event, fn),
    },
    httpServer: null,
  };
  return { server, sent, handlers, watcher };
}

const waitFor = async (cond: () => boolean) => {
  for (let i = 0; i < 200 && !cond(); i++)
    await new Promise((r) => setTimeout(r, 5));
  expect(cond()).toBe(true);
};

test('a session compiles, keeps the last good project while broken, and recovers', () => {
  const dir = copy();
  const session = createSession(dir);
  const good = session.recompile();
  expect(good.stale).toBe(false);
  expect(good.project?.screens.map((s) => s.name)).toContain('ListingDetail');

  const file = join(dir, screenFile);
  const source = readFileSync(file, 'utf8');
  writeFileSync(file, source.replace('  NavBar\n', '  Bogus\n'));
  const broken = session.recompile();
  expect(broken.stale).toBe(true);
  expect(broken.diagnostics.some((d) => d.severity === 'error')).toBe(true);
  expect(broken.project).toEqual(good.project);

  writeFileSync(file, source);
  const fixed = session.recompile();
  expect(fixed.stale).toBe(false);
  expect(fixed.diagnostics).toEqual([]);
});

test('saving a .dac file recompiles and pushes within the time budget', async () => {
  const dir = copy();
  const { server, sent, watcher } = fakeServer();
  const plugin = dacLive(dir);
  (plugin.configureServer as (s: unknown) => void)(server);
  expect(watcher.add).toHaveBeenCalledWith([
    join(dir, 'ds'),
    join(dir, 'screens'),
  ]);

  const file = join(dir, screenFile);
  const source = readFileSync(file, 'utf8');
  const start = performance.now();
  const extra = join(dir, 'screens/Extra.dac');
  writeFileSync(
    extra,
    'use acme-ds@3.2\n\nscreen Extra\n  targets: [ios/iphone-15]\n\n  Space\n    size: md\n',
  );
  watcher.emit('add', extra);
  await waitFor(() => sent.length === 1);
  expect(performance.now() - start).toBeLessThan(500);
  expect(sent[0]!.project?.screens.map((s) => s.name)).toContain('Extra');

  // a broken save pushes the errors and the last good project
  writeFileSync(file, source.replace('  NavBar\n', '  Bogus\n'));
  watcher.emit('change', file);
  await waitFor(() => sent.length === 2);
  expect(sent[1]!.stale).toBe(true);
  expect(sent[1]!.project?.screens.map((s) => s.name)).toContain('Extra');
  expect(sent[1]!.diagnostics[0]!.file).toContain(screenFile);
});

test('bursts coalesce, unrelated files are ignored, new clients get the current state', async () => {
  const dir = copy();
  const { server, sent, handlers, watcher } = fakeServer();
  (dacLive(dir).configureServer as (s: unknown) => void)(server);

  watcher.emit('change', join(dir, 'NOTES.md'));
  watcher.emit('change', join(tmpdir(), 'other.dac'));
  const file = join(dir, screenFile);
  for (let i = 0; i < 3; i++) watcher.emit('change', file);
  await waitFor(() => sent.length >= 1);
  await new Promise((r) => setTimeout(r, 60));
  expect(sent).toHaveLength(1);

  const client = { send: vi.fn() };
  handlers.get(READY)!({}, client);
  expect(client.send).toHaveBeenCalledWith(EVENT, sent[0]);
});
