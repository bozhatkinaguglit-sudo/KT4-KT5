import { expect, test } from "@playwright/test";
import { signIn, uniqueEmail } from "./helpers";

test("арендатора возвращает с /my-flats на главную", async ({ page }) => {
  await signIn(page, "tenant");

  await page.goto("/my-flats");

  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("heading", { name: "Карта переезда", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Ваши публикации", exact: true }),
  ).toHaveCount(0);
});

test("регистрация арендатора через «Ищу квартиру» даёт главную", async ({
  page,
}) => {
  const email = uniqueEmail();

  await page.goto("/login");
  await page.getByRole("button", { name: "Сдаю квартиру", exact: true }).click();
  await page.getByRole("button", { name: "Уже есть аккаунт? Войти", exact: true }).click();
  await page
    .getByRole("button", { name: "Нет аккаунта? Зарегистрироваться", exact: true })
    .click();
  await page.getByRole("button", { name: "Ищу квартиру", exact: true }).click();

  await page.getByLabel("Имя:", { exact: true }).fill("Тестовый арендатор");
  await page.getByLabel("Email:", { exact: true }).fill(email);
  await page.getByLabel("Пароль:", { exact: true }).fill("e2e-password-123");
  await page.getByRole("button", { name: "Зарегистрироваться", exact: true }).click();

  await expect(page).toHaveURL(/\/$/, { timeout: 20_000 });
  await expect(
    page.getByRole("heading", { name: "Карта переезда", exact: true }),
  ).toBeVisible();

  await page.goto("/my-flats");
  await expect(page).toHaveURL(/\/$/);
});

test("простая регистрация арендатора сразу с «Ищу квартиру» ведёт на главную", async ({
  page,
}) => {
  const email = uniqueEmail();

  await page.goto("/login");
  await page.getByRole("button", { name: "Ищу квартиру", exact: true }).click();
  await page.getByLabel("Имя:", { exact: true }).fill("Тестовый арендатор");
  await page.getByLabel("Email:", { exact: true }).fill(email);
  await page.getByLabel("Пароль:", { exact: true }).fill("e2e-password-123");
  await page.getByRole("button", { name: "Зарегистрироваться", exact: true }).click();

  await expect(page).toHaveURL(/\/$/, { timeout: 20_000 });
  await expect(
    page.getByRole("heading", { name: "Карта переезда", exact: true }),
  ).toBeVisible();
});

test("без входа /documents и /my-flats закрыты", async ({ page }) => {
  await page.goto("/documents");
  await expect(page).toHaveURL(/\/login$/);

  await page.goto("/my-flats");
  await expect(page).toHaveURL(/\/login$/);
});
