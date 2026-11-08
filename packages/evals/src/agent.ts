import type { Block, Message, Model, ToolClient } from './types.js';

export const system = `You edit a Design-as-Code project through the provided tools only. Read the relevant screen and components first, make the smallest change that does the task, and use only design system components. If a write returns diagnostics, fix them and retry. When the change is saved, reply with a one-line summary and stop.`;

export interface AgentResult {
  steps: number;
  toolCalls: number;
  finished: boolean;
}

export async function runAgent(
  model: Model,
  client: ToolClient,
  prompt: string,
  maxSteps: number,
): Promise<AgentResult> {
  const messages: Message[] = [
    { role: 'user', content: [{ type: 'text', text: prompt }] },
  ];
  let toolCalls = 0;
  for (let step = 1; step <= maxSteps; step++) {
    const content = await model.respond(system, messages, client.tools);
    messages.push({ role: 'assistant', content });
    const uses = content.filter(
      (b): b is Extract<Block, { type: 'tool_use' }> => b.type === 'tool_use',
    );
    if (uses.length === 0) return { steps: step, toolCalls, finished: true };
    const results: Block[] = [];
    for (const use of uses) {
      toolCalls++;
      const r = await client
        .call(use.name, use.input)
        .catch((e: unknown) => ({ text: String(e), isError: true }));
      results.push({
        type: 'tool_result',
        tool_use_id: use.id,
        content: r.text,
        ...(r.isError ? { is_error: true } : {}),
      });
    }
    messages.push({ role: 'user', content: results });
  }
  return { steps: maxSteps, toolCalls, finished: false };
}
