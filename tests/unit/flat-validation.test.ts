import { describe, expect, it } from "vitest";
import { validateFlatDraft } from "@/lib/flat-validation";
import type { FlatDraft } from "@/lib/flat-records";

const validDraft: FlatDraft = {
  title: "Студия у метро",
  address: "Москва, Тверская, 1",
  price: "50000",
  description: "Светлая студия",
};

describe("validateFlatDraft", () => {
  it("пропускает корректные данные", () => {
    expect(validateFlatDraft(validDraft)).toEqual({});
  });

  it("требует название", () => {
    expect(validateFlatDraft({ ...validDraft, title: "   " })).toEqual({
      title: "Введите название",
    });
  });

  it("требует цену", () => {
    expect(validateFlatDraft({ ...validDraft, price: "" })).toEqual({
      price: "Введите цену",
    });
  });

  it("требует целое число в цене", () => {
    expect(validateFlatDraft({ ...validDraft, price: "abc" })).toEqual({
      price: "Введите цену целым числом",
    });
  });

  it("отклоняет отрицательную цену", () => {
    expect(validateFlatDraft({ ...validDraft, price: "-100" })).toEqual({
      price: "Введите цену целым числом",
    });
  });

  it("пропускает нулевую цену", () => {
    expect(validateFlatDraft({ ...validDraft, price: "0" })).toEqual({});
  });
});
