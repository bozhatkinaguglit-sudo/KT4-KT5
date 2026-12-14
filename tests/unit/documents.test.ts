import { describe, expect, it } from "vitest";
import {
  latestDocumentsByFlat,
  parseDocumentRow,
  type DocumentRecord,
} from "@/lib/documents";

const point = {
  clause: "п. 4.2 — штраф за ранний выезд",
  issue: "Две месячные платы.",
  advice: "Попросите снизить штраф.",
  severity: "high" as const,
};

const base: Omit<DocumentRecord, "flat_id"> = {
  contract_text: "Договор аренды",
  ai_hints: [point],
  ai_checked_at: "2026-12-14T10:00:00.000Z",
};

describe("parseDocumentRow", () => {
  it("читает массив подсказок", () => {
    const parsed = parseDocumentRow({ ...base, flat_id: "flat-1" });

    expect(parsed.hints).toEqual([point]);
    expect(parsed.notContract).toBe(false);
    expect(parsed.checkedAt).toBe(base.ai_checked_at);
  });

  it("пустой массив означает «рисков нет»", () => {
    const parsed = parseDocumentRow({
      ...base,
      flat_id: "flat-1",
      ai_hints: [],
    });

    expect(parsed.hints).toEqual([]);
    expect(parsed.notContract).toBe(false);
  });

  it("распознаёт маркер «не договор аренды»", () => {
    const parsed = parseDocumentRow({
      ...base,
      flat_id: "flat-1",
      ai_hints: { is_rental_contract: false },
    });

    expect(parsed.hints).toEqual([]);
    expect(parsed.notContract).toBe(true);
  });

  it("не падает на битых данных из базы", () => {
    const parsed = parseDocumentRow({
      ...base,
      flat_id: "flat-1",
      ai_hints: [{ clause: "без остальных полей" }],
    });

    expect(parsed.hints).toEqual([]);
    expect(parsed.notContract).toBe(false);
  });
});

describe("latestDocumentsByFlat", () => {
  it("оставляет последний документ для каждой квартиры", () => {
    const rows: DocumentRecord[] = [
      {
        ...base,
        flat_id: "flat-1",
        created_at: "2026-12-14T09:00:00.000Z",
        ai_hints: [],
      },
      {
        ...base,
        flat_id: "flat-1",
        created_at: "2026-12-14T12:00:00.000Z",
        ai_hints: [point],
      },
      {
        ...base,
        flat_id: "flat-2",
        created_at: "2026-12-14T10:00:00.000Z",
        ai_hints: { is_rental_contract: false },
      },
    ];

    const result = latestDocumentsByFlat(rows);

    expect(result["flat-1"]?.hints).toEqual([point]);
    expect(result["flat-2"]?.notContract).toBe(true);
    expect(Object.keys(result)).toHaveLength(2);
  });

  it("возвращает пустой объект без документов", () => {
    expect(latestDocumentsByFlat([])).toEqual({});
  });
});
