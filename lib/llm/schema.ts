export type HintSeverity = "low" | "medium" | "high";

export interface AiHintPoint {
  clause: string;
  issue: string;
  advice: string;
  severity: HintSeverity;
}

export interface ContractCheckResult {
  is_rental_contract: boolean;
  points: AiHintPoint[];
}

export const MIN_CONTRACT_CHARS = 1;
export const MAX_CONTRACT_CHARS = 20_000;
export const MAX_POINTS = 5;
export const MAX_MODEL_RESPONSE_CHARS = 20_000;
export const MAX_CLAUSE_CHARS = 200;
export const MAX_ISSUE_CHARS = 500;
export const MAX_ADVICE_CHARS = 500;

const SEVERITIES: readonly HintSeverity[] = ["low", "medium", "high"];

export const NOT_CONTRACT_MARKER = { is_rental_contract: false } as const;

export interface StoredHints {
  hints: AiHintPoint[];
  notContract: boolean;
}

export class ModelResponseError extends Error {
  constructor() {
    super("Не удалось разобрать ответ ИИ, попробуйте ещё раз");
    this.name = "ModelResponseError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readRequiredString(value: unknown, maxLength: number): string {
  if (typeof value !== "string") {
    throw new ModelResponseError();
  }

  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > maxLength) {
    throw new ModelResponseError();
  }

  return trimmed;
}

function readPoint(value: unknown): AiHintPoint {
  if (!isRecord(value)) {
    throw new ModelResponseError();
  }

  const clause = readRequiredString(value.clause, MAX_CLAUSE_CHARS);
  const issue = readRequiredString(value.issue, MAX_ISSUE_CHARS);
  const advice = readRequiredString(value.advice, MAX_ADVICE_CHARS);

  if (
    typeof value.severity !== "string" ||
    !SEVERITIES.includes(value.severity as HintSeverity)
  ) {
    throw new ModelResponseError();
  }

  return {
    clause,
    issue,
    advice,
    severity: value.severity as HintSeverity,
  };
}

export function parseModelResponse(raw: string): ContractCheckResult {
  if (
    typeof raw !== "string" ||
    raw.trim().length === 0 ||
    raw.length > MAX_MODEL_RESPONSE_CHARS
  ) {
    throw new ModelResponseError();
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ModelResponseError();
  }

  if (!isRecord(parsed)) {
    throw new ModelResponseError();
  }

  if (typeof parsed.is_rental_contract !== "boolean") {
    throw new ModelResponseError();
  }

  if (!Array.isArray(parsed.points) || parsed.points.length > MAX_POINTS) {
    throw new ModelResponseError();
  }

  return {
    is_rental_contract: parsed.is_rental_contract,
    points: parsed.points.map(readPoint),
  };
}

export function parseHintPoints(value: unknown): AiHintPoint[] {
  if (!Array.isArray(value) || value.length > MAX_POINTS) {
    throw new ModelResponseError();
  }

  return value.map(readPoint);
}

export function parseStoredHints(value: unknown): StoredHints {
  if (Array.isArray(value)) {
    try {
      return { hints: parseHintPoints(value), notContract: false };
    } catch {
      return { hints: [], notContract: false };
    }
  }

  if (isRecord(value) && value.is_rental_contract === false) {
    return { hints: [], notContract: true };
  }

  return { hints: [], notContract: false };
}
