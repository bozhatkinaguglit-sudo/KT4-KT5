import { buildUserPrompt, SYSTEM_PROMPT } from "@/lib/llm/prompt";
import {
  parseModelResponse,
  type ContractCheckResult,
} from "@/lib/llm/schema";

export const LLM_TIMEOUT_MS = 25_000;
export const LLM_COOLDOWN_MS = 30_000;

export type LlmErrorCode = "timeout" | "error";

export class LlmError extends Error {
  readonly code: LlmErrorCode;

  constructor(code: LlmErrorCode, message: string) {
    super(message);
    this.name = "LlmError";
    this.code = code;
  }
}

const MOCK_RESULT: ContractCheckResult = {
  is_rental_contract: true,
  points: [
    {
      clause: "п. 4.2 — штраф за ранний выезд",
      issue: "При досрочном выезде наниматель платит две месячные платы.",
      advice: "Попросите снизить штраф до одной месячной платы.",
      severity: "high",
    },
  ],
};

interface ChatCompletionResponse {
  choices?: Array<{
    message?: {
      content?: unknown;
    };
  }>;
}

function isAbortError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error as { name?: unknown }).name === "AbortError"
  );
}

function resolveEndpoint(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, "");
  if (trimmed.endsWith("/chat/completions")) {
    return trimmed;
  }
  return `${trimmed}/chat/completions`;
}

export async function checkContract(
  contractText: string,
): Promise<ContractCheckResult> {
  if (process.env.LLM_MOCK === "1") {
    return MOCK_RESULT;
  }

  const apiKey = process.env.LLM_API_KEY?.trim();
  const baseUrl = process.env.LLM_BASE_URL?.trim();
  const model = process.env.LLM_MODEL?.trim();

  if (!apiKey || !baseUrl || !model) {
    throw new LlmError(
      "error",
      "Не удалось получить ответ ИИ, попробуйте ещё раз",
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS);

  try {
    let response: Response;
    try {
      response = await fetch(resolveEndpoint(baseUrl), {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: SYSTEM_PROMPT },
            { role: "user", content: buildUserPrompt(contractText) },
          ],
          temperature: 0,
          max_tokens: 1500,
        }),
        signal: controller.signal,
      });
    } catch (error) {
      if (controller.signal.aborted || isAbortError(error)) {
        throw new LlmError(
          "timeout",
          "ИИ отвечает слишком долго, попробуйте ещё раз",
        );
      }
      throw new LlmError(
        "error",
        "Не удалось получить ответ ИИ, попробуйте ещё раз",
      );
    }

    if (!response.ok) {
      throw new LlmError(
        "error",
        "Не удалось получить ответ ИИ, попробуйте ещё раз",
      );
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new LlmError(
        "error",
        "Не удалось разобрать ответ ИИ, попробуйте ещё раз",
      );
    }

    const content = (payload as ChatCompletionResponse)?.choices?.[0]?.message
      ?.content;

    if (typeof content !== "string") {
      throw new LlmError(
        "error",
        "Не удалось разобрать ответ ИИ, попробуйте ещё раз",
      );
    }

    try {
      return parseModelResponse(content);
    } catch {
      throw new LlmError(
        "error",
        "Не удалось разобрать ответ ИИ, попробуйте ещё раз",
      );
    }
  } finally {
    clearTimeout(timeout);
  }
}
