// DAC_STRICT_TIMING=1 enforces product latency budgets; allow machine load otherwise.
const timingBudget = (ms: number) =>
  ms * (process.env.DAC_STRICT_TIMING === '1' ? 1 : 10);

import { EventEmitter } from 'node:events';
import { execFileSync } from 'node:child_process';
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
  expect(performance.now() - start).toBeLessThan(timingBudget(500));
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

test('history middleware serves revisions, diffs, and safe git errors', () => {
  const dir = copy();
  const git = (...args: string[]) =>
    execFileSync(
      'git',
      ['-c', 'user.name=Test', '-c', 'user.email=test@example.com', ...args],
      { cwd: dir, stdio: 'pipe' },
    );
  git('init', '-q', '-b', 'main');
  git('add', '-A');
  git('commit', '-q', '-m', 'initial');
  const file = join(dir, screenFile);
  writeFileSync(
    file,
    readFileSync(file, 'utf8').replace('padding: md', 'padding: lg'),
  );
  const middleware = { use: vi.fn() };
  const server = {
    watcher: Object.assign(new EventEmitter(), { add: vi.fn() }),
    ws: { send: vi.fn(), on: vi.fn() },
    httpServer: null,
    middlewares: middleware,
  };
  (dacLive(dir).configureServer as (value: unknown) => void)(server);
  const handler = middleware.use.mock.calls[0]![0] as (
    req: { url: string; headers?: Record<string, string> },
    res: {
      statusCode?: number;
      setHeader: (name: string, value: string) => void;
      end: (body: string) => void;
    },
    next: () => void,
  ) => void;
  const request = (url: string, headers?: Record<string, string>) => {
    let body = '';
    const res = {
      statusCode: 200,
      setHeader: vi.fn(),
      end: (value: string) => {
        body = value;
      },
    };
    handler(headers ? { url, headers } : { url }, res, vi.fn());
    return { ...JSON.parse(body), statusCode: res.statusCode } as Record<
      string,
      unknown
    >;
  };
  const history = request('/__dac/history?screen=ListingDetail');
  expect(history.available).toBe(true);
  expect((history.entries as unknown[]).length).toBe(1);
  expect(request('/__dac/revision?rev=HEAD').version).toBe('0.3');
  const diff = request('/__dac/diff?before=HEAD&after=WORKTREE');
  expect((diff.changes as unknown[]).length).toBeGreaterThan(0);
  expect(request('/__dac/revision?rev=nope').statusCode).toBe(400);
  expect(
    request('/__dac/revision?rev=HEAD', { host: 'evil.example:5173' })
      .statusCode,
  ).toBe(403);
  expect(
    request('/__dac/revision?rev=HEAD', { 'sec-fetch-site': 'cross-site' })
      .statusCode,
  ).toBe(403);
  expect(
    request('/__dac/revision?rev=HEAD', { origin: 'https://evil.example' })
      .statusCode,
  ).toBe(403);
  expect(
    request('/__dac/revision?rev=HEAD', {
      host: '127.0.0.1:5173',
      origin: 'http://127.0.0.1:5173',
    }).version,
  ).toBe('0.3');

  const nonGit = copy();
  const noGitMiddleware = { use: vi.fn() };
  (dacLive(nonGit).configureServer as (value: unknown) => void)({
    ...server,
    middlewares: noGitMiddleware,
  });
  let noGitBody = '';
  const noGitRes = {
    statusCode: 200,
    setHeader: vi.fn(),
    end: (value: string) => {
      noGitBody = value;
    },
  };
  noGitMiddleware.use.mock.calls[0]![0](
    { url: '/__dac/history?screen=ListingDetail' },
    noGitRes,
    vi.fn(),
  );
  expect(JSON.parse(noGitBody).available).toBe(false);
  expect(noGitRes.statusCode).toBe(404);
});
