import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '@dac/mcp';
import { expect, test } from 'vitest';

import { meetsTarget, summarize, table } from './report.js';
import { listingFixture, runTask } from './run.js';
import { tasks } from './tasks.js';
import type { Block, Model, ToolClient } from './types.js';

async function connect(root: string): Promise<ToolClient> {
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test', version: '0.0.0' });
  await Promise.all([createServer(root).connect(a), client.connect(b)]);
  const { tools } = await client.listTools();
  return {
    tools: tools.map((t) => ({
      name: t.name,
      description: t.description ?? '',
      inputSchema: t.inputSchema,
    })),
    async call(name, input) {
      const r = await client.callTool({ name, arguments: input });
      const text = (r.content as { text: string }[])[0]!.text;
      return { text, isError: r.isError === true };
    },
    close: () => client.close(),
  };
}

/** Plays back one scripted turn per call; after the script it says it's done. */
function scripted(turns: Block[][]): Model & { calls: number } {
  const model = {
    id: 'fake',
    calls: 0,
    async respond() {
      return turns[model.calls++] ?? [{ type: 'text' as const, text: 'done' }];
    },
  };
  return model;
}

const edit = (file: string, oldText: string, newText: string): Block[] => [
  {
    type: 'tool_use',
    id: `t${Math.random()}`,
    name: 'apply_edit',
    input: { file, oldText, newText },
  },
];
const task = (name: string) => tasks.find((t) => t.name === name)!;

test('passes when the scripted edit makes the expected change', async () => {
  const model = scripted([
    edit('screens/ContactSheet.dac', 'Button.ghost', 'Button.secondary'),
  ]);
  const r = await runTask(task('change-variant'), {
    model,
    maxSteps: 5,
    connect,
  });
  expect(r.reasons).toEqual([]);
  expect(r.pass).toBe(true);
  expect(r.steps).toBe(2);
  expect(r.toolCalls).toBe(1);
});

test('fails when the model edits the wrong thing', async () => {
  const model = scripted([
    edit('screens/ListingDetail.dac', '"Contact owner"', '"Message owner"'),
  ]);
  const r = await runTask(task('change-variant'), {
    model,
    maxSteps: 5,
    connect,
  });
  expect(r.pass).toBe(false);
  expect(r.reasons).toContain(
    'missing variant-changed on ContactSheet (Cancel)',
  );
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
  expect(r.reasons).toEqual(['missing state-added on ContactSheet (sent)']);
});

test('fails at the step limit', async () => {
  const loop: Block[][] = Array.from({ length: 10 }, () => [
    { type: 'tool_use', id: 'x', name: 'list_screens', input: {} },
  ]);
  const r = await runTask(task('change-variant'), {
    model: scripted(loop),
    maxSteps: 3,
    connect,
  });
  expect(r.pass).toBe(false);
  expect(r.steps).toBe(3);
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

function compactSource(): string {
  const src = readFileSync(
    join(listingFixture, 'screens/ListingDetail.dac'),
    'utf8',
  );
  return src
    .replace(
      'screen ListingDetail\n',
      'screen ListingDetail.compact extends ListingDetail\n',
    )
    .replace(/ {2}targets:.*\n/, '')
    .replace(/ {4}ImagePager\n(?: {6}.*\n)+\n/, '')
    .replace(/\n {2}state saved[^]*$/, '\n');
}

test('variant ideation passes with a new extending screen', async () => {
  const write: Block[] = [
    {
      type: 'tool_use',
      id: 'w',
      name: 'update_screen',
      input: {
        file: 'screens/ListingDetail.compact.dac',
        source: compactSource(),
      },
    },
  ];
  const r = await runTask(task('variant-compact'), {
    model: scripted([write]),
    maxSteps: 5,
    connect,
  });
  expect(r.reasons).toEqual([]);
  expect(r.pass).toBe(true);
});

test('variant ideation fails when no variant is created', async () => {
  const r = await runTask(task('variant-compact'), {
    model: scripted([]),
    maxSteps: 5,
    connect,
  });
  expect(r.pass).toBe(false);
  expect(r.reasons).toContain('missing screen-added on ListingDetail.compact');
});

test('summary table counts passes per task against the 80% target', () => {
  const rs = [
    ...Array.from({ length: 4 }, () => ({
      task: 'a',
      pass: true,
      reasons: [],
      steps: 2,
      toolCalls: 1,
    })),
    { task: 'a', pass: false, reasons: ['x'], steps: 4, toolCalls: 3 },
    { task: 'b', pass: true, reasons: [], steps: 3, toolCalls: 2 },
    { task: 'b', pass: false, reasons: ['x'], steps: 3, toolCalls: 2 },
  ];
  const s = summarize(rs);
  expect(s.map(meetsTarget)).toEqual([true, false]);
  expect(table(s)).toContain('a     4/5   80%   2.4        ok');
});
