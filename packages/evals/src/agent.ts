import type { Block, Message, Model, ToolClient } from './types.js';

export const system = `You edit a Design-as-Code project through the provided tools only. Read the relevant screen and components first, make the smallest change that does the task, and use only design system components. If a write returns diagnostics, fix them and retry. When the change is saved, reply with a one-line summary and stop.`;

export interface Progress {
  steps: number;
  toolCalls: number;
}

export interface AgentResult extends Progress {
  finished: boolean;
  /** Why the run did not finish cleanly. */
  failure?: string;
}

/** `progress` is updated as the run goes, so callers keep the counters if a call throws. */
export async function runAgent(
  model: Model,
  client: ToolClient,
  prompt: string,
  maxSteps: number,
  progress: Progress = { steps: 0, toolCalls: 0 },
): Promise<AgentResult> {
  const messages: Message[] = [
    { role: 'user', content: [{ type: 'text', text: prompt }] },
  ];
  for (let step = 1; step <= maxSteps; step++) {
    const turn = await model.respond(system, messages, client.tools);
    progress.steps = step;
    messages.push({ role: 'assistant', content: turn.content });
    if (turn.stop === 'end_turn') return { ...progress, finished: true };
    const uses = turn.content.filter(
      (b): b is Extract<Block, { type: 'tool_use' }> => b.type === 'tool_use',
    );
    if (turn.stop !== 'tool_use' || uses.length === 0)
      return {
        ...progress,
        finished: false,
        failure: `model stopped with ${turn.stop}${turn.stop === 'tool_use' ? ' but made no tool call' : ''}`,
      };
    const results: Block[] = [];
    for (const use of uses) {
      progress.toolCalls++;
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
  return {
    ...progress,
    finished: false,
    failure: `step limit (${maxSteps}) reached`,
  };
}
