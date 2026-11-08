import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createServer } from '@dac/mcp';

import type { Block, Model, StopReason, ToolClient, Turn } from './types.js';

/** In-process dac-mcp, same tool surface as the stdio one. */
export async function connect(root: string): Promise<ToolClient> {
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

/** Plays back one scripted turn per call; after the script it ends the turn. */
export function scripted(turns: (Block[] | Turn)[]): Model & { calls: number } {
  const model = {
    id: 'fake',
    calls: 0,
    async respond(): Promise<Turn> {
      const t = turns[model.calls++];
      if (!t)
        return { content: [{ type: 'text', text: 'done' }], stop: 'end_turn' };
      if (!Array.isArray(t)) return t;
      const stop: StopReason = t.some((b) => b.type === 'tool_use')
        ? 'tool_use'
        : 'end_turn';
      return { content: t, stop };
    },
  };
  return model;
}

let n = 0;
export const use = (name: string, input: Record<string, unknown>): Block => ({
  type: 'tool_use',
  id: `t${n++}`,
  name,
  input,
});
