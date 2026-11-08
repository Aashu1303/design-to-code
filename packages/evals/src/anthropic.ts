import Anthropic from '@anthropic-ai/sdk';

import type { Block, Model, StopReason } from './types.js';

export const defaultModel = 'claude-sonnet-5-5';

const stops: Record<string, StopReason> = {
  end_turn: 'end_turn',
  tool_use: 'tool_use',
  max_tokens: 'max_tokens',
  refusal: 'refusal',
};

export function anthropicModel(
  id: string,
  apiKey: string,
  client: Pick<Anthropic, 'messages'> = new Anthropic({ apiKey }),
): Model {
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
      const content = r.content.flatMap((b): Block[] =>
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
      return { content, stop: stops[r.stop_reason ?? ''] ?? 'other' };
    },
  };
}
