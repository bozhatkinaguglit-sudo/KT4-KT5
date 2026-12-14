import {
  parseHintPoints,
  type AiHintPoint,
} from "@/lib/llm/schema";

export type LlmUiState = "loading" | "error" | "timeout";

export function resolveLlmUiState(
  value: string | string[] | undefined,
): LlmUiState | null {
  if (value === "loading" || value === "error" || value === "timeout") {
    return value;
  }

  return null;
}

export const aiMessages = {
  loading: "ИИ читает договор…",
  error: "Не удалось получить ответ ИИ, попробуйте ещё раз",
  timeout: "ИИ отвечает слишком долго, попробуйте ещё раз",
  noRisks: "ИИ не нашёл явных рисков. Это не юридическая проверка",
  notContract: "Это не похоже на договор аренды",
  riskLabel: "В чём риск:",
  adviceLabel: "Совет:",
} as const;

export type AiCheckOutcome =
  | { state: "hints"; hints: AiHintPoint[] }
  | { state: "empty" }
  | { state: "not_contract" }
  | { state: "error"; message: string }
  | { state: "timeout"; message: string };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readServerMessage(payload: unknown): string | null {
  if (
    isRecord(payload) &&
    typeof payload.message === "string" &&
    payload.message.trim() !== ""
  ) {
    return payload.message;
  }

  return null;
}

export function parseCheckResponse(
  status: number,
  payload: unknown,
): AiCheckOutcome {
  const serverMessage = readServerMessage(payload);
  const code =
    isRecord(payload) && typeof payload.code === "string"
      ? payload.code
      : null;

  if (status === 504 || code === "timeout") {
    return { state: "timeout", message: aiMessages.timeout };
  }

  if (status === 400 || status === 401 || status === 403 || status === 429) {
    return { state: "error", message: serverMessage ?? aiMessages.error };
  }

  if (status < 200 || status >= 300) {
    return { state: "error", message: aiMessages.error };
  }

  if (!isRecord(payload) || typeof payload.is_rental_contract !== "boolean") {
    return { state: "error", message: aiMessages.error };
  }

  if (payload.is_rental_contract === false) {
    return { state: "not_contract" };
  }

  let hints: AiHintPoint[];
  try {
    hints = parseHintPoints(payload.points);
  } catch {
    return { state: "error", message: aiMessages.error };
  }

  if (hints.length === 0) {
    return { state: "empty" };
  }

  return { state: "hints", hints };
}
