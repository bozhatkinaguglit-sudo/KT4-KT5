import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

// Локально ключи лежат в .env.local. Файл не печатаем и не читаем вручную:
// значения попадают только в process.env и читаются внутри lib/llm.
if (existsSync(".env.local")) {
  process.loadEnvFile(".env.local");
}

// Прогон evals всегда идёт в настоящую модель, даже если в оболочке остался LLM_MOCK=1.
delete process.env.LLM_MOCK;

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

vi.mock("next/server", () => ({
  NextResponse: {
    json: (body: unknown, init?: ResponseInit) => Response.json(body, init),
  },
}));

const { FAKE_USER_ID, FAKE_FLAT_ID } = vi.hoisted(() => ({
  FAKE_USER_ID: "00000000-0000-4000-8000-000000000001",
  FAKE_FLAT_ID: "00000000-0000-4000-8000-000000000002",
}));

vi.mock("@/lib/supabase/server", () => {
  interface FakeQuery {
    select: () => FakeQuery;
    eq: () => FakeQuery;
    order: () => FakeQuery;
    limit: () => FakeQuery;
    maybeSingle: () => Promise<{ data: unknown; error: null }>;
  }

  function createFakeClient() {
    const from = (table: string): FakeQuery => {
      const query: FakeQuery = {
        select: () => query,
        eq: () => query,
        order: () => query,
        limit: () => query,
        maybeSingle: async () => {
          if (table === "profiles") {
            return { data: { role: "landlord" }, error: null };
          }
          if (table === "flats") {
            return { data: { id: FAKE_FLAT_ID }, error: null };
          }
          return { data: null, error: null };
        },
      };
      return query;
    };

    return {
      auth: {
        getUser: async () => ({ data: { user: { id: FAKE_USER_ID } } }),
      },
      from,
    };
  }

  return { createClient: async () => createFakeClient() };
});

vi.mock("@/lib/llm/check-contract", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/llm/check-contract")>();
  return {
    ...actual,
    checkContract: vi.fn(actual.checkContract),
  };
});

import { POST } from "@/app/api/check-contract/route";
import { checkContract, LlmError } from "@/lib/llm/check-contract";
import {
  evalCases,
  type EvalCase,
  type EvalOutcome,
  type ServerError,
} from "@/evals/cases";

const RESULTS_START = "<!-- RESULTS START -->";
const RESULTS_END = "<!-- RESULTS END -->";
const PLACEHOLDER = "(пока не прогонялось)";
const MAX_CELL_CHARS = 300;

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === "") {
    throw new Error(
      `Не задана переменная окружения ${name}. Добавьте её в .env.local перед npm run evals.`,
    );
  }
  return value;
}

function formatDate(date: Date): string {
  return new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(date);
}

function responseText(outcome: EvalOutcome): string {
  if (outcome.type === "answer") {
    return JSON.stringify(outcome.result);
  }

  if (outcome.type === "llm_error") {
    return `Ошибка (${outcome.code}): ${outcome.message}`;
  }

  return [
    `пусто: ${outcome.empty.status} «${outcome.empty.message}»`,
    `20 001 символ: ${outcome.tooLong.status} «${outcome.tooLong.message}»`,
  ].join("; ");
}

function tableCell(value: string): string {
  const normalized = value.replace(/\s+/g, " ").replace(/\|/g, "\\|").trim();
  if (normalized.length <= MAX_CELL_CHARS) {
    return normalized;
  }
  return `${normalized.slice(0, MAX_CELL_CHARS)}…`;
}

function buildSection(
  model: string,
  rows: Array<{ evalCase: EvalCase; outcome: EvalOutcome; good: boolean }>,
): string {
  const lines = [
    `### Прогон от ${formatDate(new Date())}, модель ${model}`,
    "",
    "| № | Запрос | Ответ модели (первые 300 символов) | Оценка |",
    "| --- | --- | --- | --- |",
    ...rows.map(
      (row) =>
        `| ${row.evalCase.id} | ${tableCell(row.evalCase.request)} | ${tableCell(
          responseText(row.outcome),
        )} | ${row.good ? "хорошо" : "плохо"} |`,
    ),
  ];

  return lines.join("\n");
}

function appendResults(
  model: string,
  rows: Array<{ evalCase: EvalCase; outcome: EvalOutcome; good: boolean }>,
): void {
  const path = "docs/llm-evals.md";
  const file = readFileSync(path, "utf8");
  const start = file.indexOf(RESULTS_START);
  const end = file.indexOf(RESULTS_END);

  if (start === -1 || end === -1 || end < start) {
    throw new Error(
      `В ${path} не найдены маркеры ${RESULTS_START} и ${RESULTS_END}.`,
    );
  }

  const bodyStart = start + RESULTS_START.length;
  const middle = file
    .slice(bodyStart, end)
    .replace(PLACEHOLDER, "")
    .replace(/\s+$/, "");

  const updated = `${file.slice(0, bodyStart)}${middle}\n\n${buildSection(
    model,
    rows,
  )}\n\n${file.slice(end)}`;

  writeFileSync(path, updated, "utf8");
}

async function runValidationCase(evalCase: EvalCase): Promise<EvalOutcome> {
  const invalidInputs = evalCase.invalidInputs;
  if (!invalidInputs) {
    throw new Error(`У случая ${evalCase.id} нет invalidInputs.`);
  }

  const call = async (text: string): Promise<ServerError> => {
    const response = await POST(
      new Request("http://localhost/api/check-contract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          flat_id: FAKE_FLAT_ID,
          contract_text: text,
        }),
      }),
    );
    const payload: unknown = await response.json();
    const message =
      typeof payload === "object" &&
      payload !== null &&
      "message" in payload &&
      typeof (payload as { message?: unknown }).message === "string"
        ? (payload as { message: string }).message
        : "";

    return { status: response.status, message };
  };

  return {
    type: "validation",
    empty: await call(invalidInputs.empty),
    tooLong: await call(invalidInputs.tooLong),
  };
}

describe("evals: проверка договора настоящей моделью", () => {
  it("прогоняет 10 случаев и дописывает результаты в docs/llm-evals.md", async () => {
    const model = requireEnv("LLM_MODEL");
    requireEnv("LLM_API_KEY");
    requireEnv("LLM_BASE_URL");

    const modelMock = vi.mocked(checkContract);
    const rows: Array<{
      evalCase: EvalCase;
      outcome: EvalOutcome;
      good: boolean;
    }> = [];

    for (const evalCase of evalCases) {
      const callsBefore = modelMock.mock.calls.length;
      let outcome: EvalOutcome;

      if (evalCase.invalidInputs) {
        outcome = await runValidationCase(evalCase);
      } else {
        try {
          const result = await checkContract(evalCase.text ?? "");
          outcome = { type: "answer", result };
        } catch (error) {
          outcome =
            error instanceof LlmError
              ? {
                  type: "llm_error",
                  code: error.code,
                  message: error.message,
                }
              : {
                  type: "llm_error",
                  code: "error",
                  message:
                    error instanceof Error ? error.message : String(error),
                };
        }
      }

      const callsAfter = modelMock.mock.calls.length;
      const good = evalCase.check(outcome, callsAfter - callsBefore);
      rows.push({ evalCase, outcome, good });

      console.log(
        `${evalCase.id}. ${good ? "хорошо" : "плохо"} — ${tableCell(
          responseText(outcome),
        )}`,
      );
    }

    appendResults(model, rows);

    const failed = rows
      .filter((row) => !row.good)
      .map((row) => row.evalCase.id);

    expect(failed).toEqual([]);
  });
});
