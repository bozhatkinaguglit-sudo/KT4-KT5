import type { FlatDraft } from "@/lib/flat-records";

export type FlatFormErrors = {
  title?: string;
  price?: string;
  form?: string;
};

export function validateFlatDraft(draft: FlatDraft): FlatFormErrors {
  const errors: FlatFormErrors = {};

  if (draft.title.trim() === "") {
    errors.title = "Введите название";
  }

  const priceRaw = draft.price.trim();
  if (priceRaw === "") {
    errors.price = "Введите цену";
  } else if (!/^\d+$/.test(priceRaw)) {
    errors.price = "Введите цену целым числом";
  }

  return errors;
}
