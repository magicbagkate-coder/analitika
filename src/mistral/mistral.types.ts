/** The slice of Mistral's chat-completions REST shape (OpenAI-compatible) this project uses, read 2026-12-14. */
export type MistralToolCall = { id: string; type?: 'function'; function: { name: string; arguments: string } };

/** One chat message; tool_calls only on assistant messages, tool_call_id and name only on tool results. */
export type MistralMessage = {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_calls?: MistralToolCall[];
  tool_call_id?: string;
  name?: string;
};

export type MistralUsage = { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } };

export type MistralResponse = { choices?: Array<{ message?: MistralMessage }>; usage?: MistralUsage };
