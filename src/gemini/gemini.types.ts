/** The slice of the Gemini generateContent REST shape this project uses (v1beta, read 2026-12-14). */
export type GeminiInlineData = { mime_type: string; data: string };

export type GeminiFunctionCall = { name: string; args?: Record<string, unknown> };

export type GeminiFunctionResponse = { name: string; response: { result: string } };

/** One part of a message; exactly one of the content fields is set. Parts the model returns are sent back unchanged (thought signatures). */
export type GeminiPart = {
  text?: string;
  inline_data?: GeminiInlineData;
  functionCall?: GeminiFunctionCall;
  functionResponse?: GeminiFunctionResponse;
  thoughtSignature?: string;
};

export type GeminiContent = { role: 'user' | 'model'; parts: GeminiPart[] };

export type GeminiFunctionDeclaration = { name: string; description: string; parameters: unknown };

export type GeminiUsage = { promptTokenCount?: number; cachedContentTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };

export type GeminiCandidate = { content?: GeminiContent };

export type GeminiResponse = { candidates?: GeminiCandidate[]; usageMetadata?: GeminiUsage };

export type GeminiRequest = {
  contents: GeminiContent[];
  tools?: Array<{ functionDeclarations: GeminiFunctionDeclaration[] }>;
  /** JSON answers in a given shape, for reading a picture into fields. */
  generationConfig?: { responseMimeType: string; responseSchema: unknown };
  systemInstruction?: { parts: GeminiPart[] };
  /** ANY = the model must call one of the tools on every step, like Claude's forced tool use. */
  toolConfig?: { functionCallingConfig: { mode: 'ANY' | 'AUTO' } };
};
