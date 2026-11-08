import { expect, test } from 'vitest';

import { runAgent } from './agent.js';
import { meetsTarget, summarize, table } from './report.js';
import { runTask } from './run.js';
import { connect, scripted, use } from './helpers.js';
import { tasks } from './tasks.js';
import type { Model, ToolClient } from './types.js';

const task = (name: string) => tasks.find((t) => t.name === name)!;
const edit = (file: string, oldText: string, newText: string) => [
  use('apply_edit', { file, oldText, newText }),
];

test('passes when the scripted edit makes the expected change', async () => {
  const r = await runTask(task('change-variant'), {
    model: scripted([
      edit('screens/ContactSheet.dac', 'Button.ghost', 'Button.secondary'),
    ]),
    maxSteps: 5,
    connect,
  });
  expect(r.reasons).toEqual([]);
  expect(r.pass).toBe(true);
  expect([r.steps, r.toolCalls]).toEqual([2, 1]);
});

test('fails when the model edits another screen', async () => {
  const r = await runTask(task('change-variant'), {
    model: scripted([
      edit('screens/ListingDetail.dac', '"Contact owner"', '"Message owner"'),
    ]),
    maxSteps: 5,
    connect,
  });
  expect(r.pass).toBe(false);
  expect(r.reasons).toContain('missing variant-changed on ContactSheet');
  expect(
    r.reasons.some((x) =>
      x.startsWith('unexpected prop-changed on ListingDetail'),
    ),
  ).toBe(true);
});

test('fails when the model changes nothing', async () => {
  const r = await runTask(task('add-state'), {
    model: scripted([]),
    maxSteps: 5,
    connect,
  });
  expect(r.pass).toBe(false);
  expect(r.reasons[0]).toBe('missing state-added on ContactSheet (sent)');
});

test('fails at the step limit and keeps the counters', async () => {
  const loop = Array.from({ length: 10 }, () => [use('list_screens', {})]);
  const r = await runTask(task('change-variant'), {
    model: scripted(loop),
    maxSteps: 3,
    connect,
  });
  expect(r.pass).toBe(false);
  expect([r.steps, r.toolCalls]).toEqual([3, 3]);
  expect(r.reasons[0]).toBe('step limit (3) reached');
});

test('a write that does not compile is rejected and the run fails', async () => {
  const r = await runTask(task('change-variant'), {
    model: scripted([
      edit('screens/ContactSheet.dac', 'Button.ghost', 'Button.nope'),
    ]),
    maxSteps: 5,
    connect,
  });
  expect(r.pass).toBe(false);
});

test('a later model error keeps the steps and tool calls already made', async () => {
  let calls = 0;
  const model: Model = {
    id: 'flaky',
    async respond() {
      if (calls++ === 0)
        return { content: [use('list_screens', {})], stop: 'tool_use' };
      throw new Error('network down');
    },
  };
  const r = await runTask(task('change-variant'), {
    model,
    maxSteps: 5,
    connect,
  });
  expect(r.pass).toBe(false);
  expect(r.reasons).toEqual(['error: network down']);
  expect([r.steps, r.toolCalls]).toEqual([1, 1]);
});

const noTools: ToolClient = {
  tools: [],
  call: async () => ({ text: 'ok', isError: false }),
  close: async () => {},
};

test.each(['max_tokens', 'refusal', 'other'] as const)(
  'an incomplete %s turn is a failure, not a finish',
  async (stop) => {
    const r = await runAgent(
      scripted([{ content: [{ type: 'text', text: 'partial' }], stop }]),
      noTools,
      'go',
      5,
    );
    expect(r.finished).toBe(false);
    expect(r.failure).toBe(`model stopped with ${stop}`);
  },
);

test('a truncated tool call is not executed', async () => {
  let ran = 0;
  const client: ToolClient = {
    ...noTools,
    call: async () => {
      ran++;
      return { text: 'ok', isError: false };
    },
  };
  const r = await runAgent(
    scripted([{ content: [use('list_screens', {})], stop: 'max_tokens' }]),
    client,
    'go',
    5,
  );
  expect(r.finished).toBe(false);
  expect(ran).toBe(0);
});

test('summary table counts passes per task against the 80% target', () => {
  const ok = { pass: true, reasons: [], toolCalls: 1 };
  const rs = [
    ...Array.from({ length: 4 }, () => ({ task: 'a', steps: 2, ...ok })),
    { task: 'a', pass: false, reasons: ['x'], steps: 4, toolCalls: 3 },
    { task: 'b', steps: 3, ...ok },
    { task: 'b', pass: false, reasons: ['x'], steps: 3, toolCalls: 2 },
  ];
  const s = summarize(rs);
  expect(s.map(meetsTarget)).toEqual([true, false]);
  expect(table(s)).toContain('a     4/5   80%   2.4        ok');
});
