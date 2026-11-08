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

/** One model turn: the assistant's blocks. No tool_use block means the model is done. */
export interface Model {
  id: string;
  respond(
    system: string,
    messages: Message[],
    tools: ToolSpec[],
  ): Promise<Block[]>;
}

export interface ToolClient {
  tools: ToolSpec[];
  call(
    name: string,
    input: Record<string, unknown>,
  ): Promise<{ text: string; isError: boolean }>;
  close(): Promise<void>;
}
