import Anthropic from '@anthropic-ai/sdk';

import type { Block, Model } from './types.js';

export const defaultModel = 'claude-sonnet-5-5';

export function anthropicModel(id: string, apiKey: string): Model {
  const client = new Anthropic({ apiKey });
  return {
    id,
    async respond(system, messages, tools) {
      const r = await client.messages.create({
        model: id,
        max_tokens: 4096,
        system,
        messages: messages as Anthropic.MessageParam[],
        tools: tools.map((t) => ({
          name: t.name,
          description: t.description,
          input_schema: t.inputSchema as Anthropic.Tool.InputSchema,
        })),
      });
      return r.content.flatMap((b): Block[] =>
        b.type === 'text'
          ? [{ type: 'text', text: b.text }]
          : b.type === 'tool_use'
            ? [
                {
                  type: 'tool_use',
                  id: b.id,
                  name: b.name,
                  input: b.input as Record<string, unknown>,
                },
              ]
            : [],
      );
    },
  };
}
