/**
 * Provider adapter for server-side AI calls.
 * Supports Google Gemini and Anthropic Claude via env vars.
 * All API keys stay strictly on the server.
 */

export interface AIProviderMessage {
  system: string;
  userText: string;
  history?: Array<{ role: "user" | "model"; text: string }>;
  temperature?: number;
  maxTokens?: number;
  imageBase64?: string;
  imageMediaType?: "image/jpeg" | "image/png" | "image/webp" | "image/gif";
}

export interface AIProvider {
  name: string;
  generateJSON(message: AIProviderMessage): Promise<string>;
}

class GeminiProvider implements AIProvider {
  name = "gemini";
  private apiKey: string;
  private model: string;

  constructor(apiKey: string, model?: string) {
    this.apiKey = apiKey;
    this.model = model || process.env.GEMINI_MODEL || "gemini-2.5-flash";
  }

  async generateJSON(message: AIProviderMessage): Promise<string> {
    const contents: Array<{
      role: "user" | "model";
      parts: Array<Record<string, unknown>>;
    }> = [];

    if (message.history?.length) {
      for (const turn of message.history) {
        if (!turn.text.trim()) continue;
        contents.push({
          role: turn.role,
          parts: [{ text: turn.text }],
        });
      }
    }

    const currentParts: Array<Record<string, unknown>> = [];
    if (message.imageBase64 && message.imageMediaType) {
      currentParts.push({
        inlineData: {
          mimeType: message.imageMediaType,
          data: message.imageBase64,
        },
      });
    }
    currentParts.push({ text: message.userText });
    contents.push({ role: "user", parts: currentParts });

    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        this.model
      )}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": this.apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: message.system }],
          },
          contents,
          generationConfig: {
            temperature: message.temperature ?? 0.45,
            maxOutputTokens: message.maxTokens ?? 1600,
            responseMimeType: "application/json",
            thinkingConfig: { thinkingBudget: 0 },
          },
        }),
      }
    );

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new Error(
        `Gemini API error (${response.status}): ${errText.slice(0, 220)}`
      );
    }

    const data = (await response.json()) as {
      candidates?: Array<{
        content?: {
          parts?: Array<{ text?: string }>;
        };
      }>;
    };

    const parts = data.candidates?.[0]?.content?.parts ?? [];
    const text = parts
      .map((p) => p.text ?? "")
      .join("")
      .trim();

    if (!text) {
      throw new Error("Empty response from Gemini API");
    }

    return extractJsonString(text);
  }
}

class AnthropicProvider implements AIProvider {
  name = "anthropic";
  private apiKey: string;
  private model: string;

  constructor(apiKey: string, model?: string) {
    this.apiKey = apiKey;
    this.model =
      model || process.env.ANTHROPIC_MODEL || "claude-sonnet-4-20250514";
  }

  async generateJSON(message: AIProviderMessage): Promise<string> {
    const messages: Array<{
      role: "user" | "assistant";
      content: Array<Record<string, unknown>> | string;
    }> = [];

    if (message.history?.length) {
      for (const turn of message.history) {
        if (!turn.text.trim()) continue;
        messages.push({
          role: turn.role === "model" ? "assistant" : "user",
          content: turn.text,
        });
      }
    }

    const userContent: Array<Record<string, unknown>> = [];

    if (message.imageBase64 && message.imageMediaType) {
      userContent.push({
        type: "image",
        source: {
          type: "base64",
          media_type: message.imageMediaType,
          data: message.imageBase64,
        },
      });
    }

    userContent.push({
      type: "text",
      text: message.userText,
    });

    messages.push({
      role: "user",
      content: userContent,
    });

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": this.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: this.model,
        max_tokens: message.maxTokens ?? 1600,
        temperature: message.temperature ?? 0.4,
        system: message.system,
        messages,
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new Error(
        `Anthropic API error (${response.status}): ${errText.slice(0, 200)}`
      );
    }

    const data = (await response.json()) as {
      content?: Array<{ type: string; text?: string }>;
    };

    const textBlock = data.content?.find((b) => b.type === "text");
    if (!textBlock?.text) {
      throw new Error("Empty response from Anthropic API");
    }

    return extractJsonString(textBlock.text);
  }
}

export function extractJsonString(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1);
  }
  return trimmed;
}

export function getAIProvider(): AIProvider | null {
  const isDemoMode = process.env.NEXT_PUBLIC_DEMO_MODE === "true";
  if (isDemoMode) return null;

  const providerName = (process.env.AI_PROVIDER || "").toLowerCase();
  const geminiKey = process.env.GEMINI_API_KEY;
  const anthropicKey = process.env.ANTHROPIC_API_KEY;

  if (
    providerName === "gemini" ||
    (geminiKey && providerName !== "anthropic")
  ) {
    return geminiKey ? new GeminiProvider(geminiKey) : null;
  }

  if (providerName === "anthropic" || (!providerName && anthropicKey)) {
    return anthropicKey ? new AnthropicProvider(anthropicKey) : null;
  }

  return null;
}
