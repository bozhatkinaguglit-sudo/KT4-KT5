import { expect, test } from "@playwright/test";
import { signIn, uniqueTitle } from "./helpers";

test("арендодатель публикует квартиру и удаляет её", async ({ page }) => {
  await signIn(page, "landlord");

  const title = uniqueTitle("Квартира");

  await page.getByRole("button", { name: "Добавить квартиру" }).first().click();
  await page.getByLabel("Название", { exact: true }).fill(title);
  await page.getByLabel("Адрес", { exact: true }).fill("Москва, Тверская, 1");
  await page.getByLabel("Цена в месяц (₽)", { exact: true }).fill("50000");
  await page.getByRole("button", { name: "Сохранить", exact: true }).click();

  const card = page.getByRole("region", { name: title, exact: true });
  await expect(card).toBeVisible({ timeout: 15_000 });
  await expect(card.getByText(title, { exact: true })).toBeVisible();
  await expect(card.getByText(/50\s000\s₽\s\/\sмес\./)).toBeVisible();

  await card.getByRole("button", { name: "Удалить", exact: true }).click();
  await expect(
    card.getByText("Удалить публикацию? Это нельзя отменить."),
  ).toBeVisible();
  await card.getByRole("button", { name: "Да, удалить", exact: true }).click();

  await expect(card).toHaveCount(0, { timeout: 15_000 });
});

test("пустое название не создаёт карточку", async ({ page }) => {
  await signIn(page, "landlord");

  const regions = page.getByRole("region");
  const regionsBefore = await regions.count();

  await page.getByRole("button", { name: "Добавить квартиру" }).first().click();
  await page.getByLabel("Цена в месяц (₽)", { exact: true }).fill("50000");
  await page.getByRole("button", { name: "Сохранить", exact: true }).click();

  await expect(page.getByText("Введите название", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Новая квартира", exact: true }),
  ).toBeVisible();
  await expect(regions).toHaveCount(regionsBefore);
});
