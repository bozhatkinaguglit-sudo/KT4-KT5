import { expect, test } from "@playwright/test";
import { signIn, uniqueTitle } from "./helpers";

const aiStates: Array<[string, string]> = [
  ["loading", "ИИ читает договор…"],
  ["error", "Не удалось получить ответ ИИ, попробуйте ещё раз"],
  ["timeout", "ИИ отвечает слишком долго, попробуйте ещё раз"],
];

test("арендодатель проверяет договор, подсказки сохраняются и открываются по адресу", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await signIn(page, "landlord");

  const title = uniqueTitle("Договор");

  await page.getByRole("button", { name: "Добавить квартиру" }).first().click();
  await page.getByLabel("Название", { exact: true }).fill(title);
  await page.getByLabel("Цена в месяц (₽)", { exact: true }).fill("50000");
  await page.getByRole("button", { name: "Сохранить", exact: true }).click();

  const card = page.getByRole("region", { name: title, exact: true });
  await expect(card).toBeVisible({ timeout: 15_000 });

  await page.route("**/api/check-contract", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 700));
    await route.continue();
  });

  await card
    .getByRole("button", { name: "Добавить договор", exact: true })
    .click();

  const textarea = card.getByLabel("Текст договора", { exact: true });
  await expect(textarea).toBeVisible();
  await expect(card.getByText("0 / 20 000", { exact: true })).toBeVisible();

  const contract =
    "Договор аренды. п. 4.2: при досрочном выезде штраф две месячные платы.";
  await textarea.fill(contract);
  await expect(
    card.getByText(`${contract.length} / 20 000`, { exact: true }),
  ).toBeVisible();

  const checkButton = card.getByRole("button", {
    name: "Попросить ИИ проверить",
    exact: true,
  });
  await checkButton.click();

  await expect(
    card.getByText("ИИ читает договор…", { exact: true }),
  ).toBeVisible();
  await expect(checkButton).toBeDisabled();

  await expect(
    card.getByText("п. 4.2 — штраф за ранний выезд", { exact: true }),
  ).toBeVisible({ timeout: 15_000 });
  await expect(
    card.getByText("Подсказка ИИ, не юридическая проверка", { exact: true }),
  ).toBeVisible();

  await page.reload();
  const reloadedCard = page.getByRole("region", { name: title, exact: true });
  await expect(reloadedCard).toBeVisible({ timeout: 15_000 });
  await expect(
    reloadedCard.getByText("п. 4.2 — штраф за ранний выезд", { exact: true }),
  ).toBeVisible();

  await page.goto("/documents");
  await expect(
    page.getByText("п. 4.2 — штраф за ранний выезд", { exact: true }),
  ).toBeVisible({ timeout: 15_000 });
  await expect(
    page.getByText("Подсказка ИИ, не юридическая проверка", { exact: true }),
  ).toBeVisible();

  for (const [value, text] of aiStates) {
    await page.goto(`/my-flats?llm=${value}`);
    await expect(page.getByText(text, { exact: true })).toBeVisible();
  }

  for (const [value, text] of aiStates) {
    await page.goto(`/documents?llm=${value}`);
    await expect(page.getByText(text, { exact: true })).toBeVisible();
  }

  await page.goto("/my-flats");
  const cardAfter = page.getByRole("region", { name: title, exact: true });
  await cardAfter.getByRole("button", { name: "Удалить", exact: true }).click();
  await cardAfter
    .getByRole("button", { name: "Да, удалить", exact: true })
    .click();
  await expect(cardAfter).toHaveCount(0, { timeout: 15_000 });
});
