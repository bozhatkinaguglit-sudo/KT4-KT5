import { describe, expect, it } from "vitest";
import {
  aiMessages,
  parseCheckResponse,
  resolveLlmUiState,
} from "@/lib/ai-check";

const point = {
  clause: "п. 4.2 — штраф за ранний выезд",
  issue: "При досрочном выезде нужно заплатить две месячные платы.",
  advice: "Попросите снизить штраф до одной месячной платы.",
  severity: "high" as const,
};

describe("resolveLlmUiState", () => {
  it("принимает только состояния ИИ-блока", () => {
    expect(resolveLlmUiState("loading")).toBe("loading");
    expect(resolveLlmUiState("error")).toBe("error");
    expect(resolveLlmUiState("timeout")).toBe("timeout");
    expect(resolveLlmUiState("success")).toBeNull();
    expect(resolveLlmUiState(undefined)).toBeNull();
  });
});

describe("parseCheckResponse", () => {
  it("возвращает пункты успешной проверки", () => {
    expect(
      parseCheckResponse(200, {
        is_rental_contract: true,
        points: [point],
      }),
    ).toEqual({ state: "hints", hints: [point] });
  });

  it("показывает «рисков нет» для пустого массива пунктов", () => {
    expect(
      parseCheckResponse(200, { is_rental_contract: true, points: [] }),
    ).toEqual({ state: "empty" });
  });

  it("показывает «не договор» без проверки пунктов", () => {
    expect(
      parseCheckResponse(200, { is_rental_contract: false, points: [] }),
    ).toEqual({ state: "not_contract" });
  });

  it("различает таймаут по статусу и по коду", () => {
    expect(parseCheckResponse(504, { code: "timeout" })).toEqual({
      state: "timeout",
      message: aiMessages.timeout,
    });
    expect(parseCheckResponse(502, { code: "timeout" })).toEqual({
      state: "timeout",
      message: aiMessages.timeout,
    });
  });

  it("передаёт сообщение сервера для ожидаемых ошибок", () => {
    expect(
      parseCheckResponse(429, {
        code: "error",
        message: "Подождите немного и повторите",
      }),
    ).toEqual({
      state: "error",
      message: "Подождите немного и повторите",
    });
  });

  it("на сбой сервера показывает общий текст ошибки", () => {
    expect(parseCheckResponse(502, { code: "error" })).toEqual({
      state: "error",
      message: aiMessages.error,
    });
  });

  it("считает ошибкой битый ответ и неверную схему пунктов", () => {
    expect(parseCheckResponse(200, null)).toEqual({
      state: "error",
      message: aiMessages.error,
    });
    expect(
      parseCheckResponse(200, {
        is_rental_contract: true,
        points: [{ ...point, severity: "critical" }],
      }),
    ).toEqual({ state: "error", message: aiMessages.error });
    expect(
      parseCheckResponse(200, { is_rental_contract: true, points: "нет" }),
    ).toEqual({ state: "error", message: aiMessages.error });
  });
});
