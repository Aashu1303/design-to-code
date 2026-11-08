export interface ToolSpec {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export type Block =
  | { type: 'text'; text: string }
  | {
      type: 'tool_use';
      id: string;
      name: string;
      input: Record<string, unknown>;
    }
  | {
      type: 'tool_result';
      tool_use_id: string;
      content: string;
      is_error?: boolean;
    };

export interface Message {
  role: 'user' | 'assistant';
  content: Block[];
}

export type StopReason =
  'end_turn' | 'tool_use' | 'max_tokens' | 'refusal' | 'other';

export interface Turn {
  content: Block[];
  stop: StopReason;
}

/** One model turn. Only `end_turn` means done; `tool_use` means run the tools; anything else is an incomplete turn. */
export interface Model {
  id: string;
  respond(
    system: string,
    messages: Message[],
    tools: ToolSpec[],
  ): Promise<Turn>;
}

export interface ToolClient {
  tools: ToolSpec[];
  call(
    name: string,
    input: Record<string, unknown>,
  ): Promise<{ text: string; isError: boolean }>;
  close(): Promise<void>;
}
