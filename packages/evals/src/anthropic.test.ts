import type Anthropic from '@anthropic-ai/sdk';
import { expect, test, vi } from 'vitest';

import { runAgent } from './agent.js';
import { anthropicModel } from './anthropic.js';
import type { ToolClient } from './types.js';

type Reply = { stop_reason: string | null; content: unknown[] };
const text = (t: string) => ({ type: 'text', text: t });
const toolUse = (id: string, name: string) => ({
  type: 'tool_use',
  id,
  name,
  input: { a: 1 },
});

function mocked(replies: Reply[]) {
  const create = vi.fn();
  for (const r of replies) create.mockResolvedValueOnce(r);
  const client = { messages: { create } } as unknown as Pick<
    Anthropic,
    'messages'
  >;
  return { create, model: anthropicModel('m', 'key', client) };
}
const tools = [
  { name: 'x', description: 'd', inputSchema: { type: 'object' } },
];
const messages = [
  { role: 'user' as const, content: [{ type: 'text' as const, text: 'hi' }] },
];

test.each([
  ['end_turn', 'end_turn'],
  ['tool_use', 'tool_use'],
  ['max_tokens', 'max_tokens'],
  ['refusal', 'refusal'],
  ['pause_turn', 'other'],
  ['stop_sequence', 'other'],
  [null, 'other'],
])('maps stop_reason %s to %s', async (stop_reason, expected) => {
  const { model } = mocked([{ stop_reason, content: [text('x')] }]);
  expect((await model.respond('s', messages, tools)).stop).toBe(expected);
});

test('maps text and tool_use blocks and drops the rest', async () => {
  const { model, create } = mocked([
    {
      stop_reason: 'tool_use',
      content: [
        text('a'),
        { type: 'thinking', thinking: '..' },
        toolUse('t1', 'x'),
      ],
    },
  ]);
  const turn = await model.respond('sys', messages, tools);
  expect(turn.content).toEqual([
    { type: 'text', text: 'a' },
    { type: 'tool_use', id: 't1', name: 'x', input: { a: 1 } },
  ]);
  expect(create.mock.calls[0]![0]).toMatchObject({
    model: 'm',
    max_tokens: 4096,
    system: 'sys',
    tools: [{ name: 'x', input_schema: { type: 'object' } }],
  });
});

function toolClient(
  results: Record<string, { text: string; isError: boolean }>,
): ToolClient {
  return {
    tools,
    call: async (name) => results[name] ?? { text: 'ok', isError: false },
    close: async () => {},
  };
}

test('several tool calls and a tool error are sent back, then the run finishes', async () => {
  const { model, create } = mocked([
    {
      stop_reason: 'tool_use',
      content: [toolUse('t1', 'x'), toolUse('t2', 'bad')],
    },
    { stop_reason: 'tool_use', content: [toolUse('t3', 'x')] },
    { stop_reason: 'end_turn', content: [text('done')] },
  ]);
  const r = await runAgent(
    model,
    toolClient({ bad: { text: 'nope', isError: true } }),
    'go',
    10,
  );
  expect(r).toMatchObject({ finished: true, steps: 3, toolCalls: 3 });
  // the agent reuses one messages array, so read the first results turn from it
  const second = create.mock.calls[1]![0].messages[2];
  expect(second.content).toEqual([
    { type: 'tool_result', tool_use_id: 't1', content: 'ok' },
    { type: 'tool_result', tool_use_id: 't2', content: 'nope', is_error: true },
  ]);
});

test('truncated output fails the run instead of finishing it', async () => {
  const { model } = mocked([
    { stop_reason: 'tool_use', content: [toolUse('t1', 'x')] },
    { stop_reason: 'max_tokens', content: [text('I changed')] },
  ]);
  const r = await runAgent(model, toolClient({}), 'go', 10);
  expect(r.finished).toBe(false);
  expect(r.failure).toBe('model stopped with max_tokens');
});

test('a truncated tool call is not run', async () => {
  const { model } = mocked([
    { stop_reason: 'max_tokens', content: [toolUse('t1', 'x')] },
  ]);
  const call = vi.fn();
  const r = await runAgent(model, { ...toolClient({}), call }, 'go', 10);
  expect(call).not.toHaveBeenCalled();
  expect(r.finished).toBe(false);
});

test('an SDK error propagates', async () => {
  const create = vi.fn().mockRejectedValue(new Error('429'));
  const model = anthropicModel('m', 'k', { messages: { create } } as never);
  await expect(model.respond('s', messages, tools)).rejects.toThrow('429');
});
