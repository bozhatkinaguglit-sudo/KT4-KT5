import { test, expect } from "@playwright/test";

test("экран входа показывает выбор роли и открывает форму входа", async ({
  page,
}) => {
  await page.goto("/login");

  await expect(
    page.getByText("Подбираем дом, в котором удобно всем"),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Ищу квартиру" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Сдаю квартиру" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Уже есть аккаунт? Войти" }).click();

  await expect(page.getByLabel("Email:", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Пароль:", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Войти", exact: true }),
  ).toBeVisible();
});

test("форма входа требует email и пароль", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Уже есть аккаунт? Войти" }).click();
  await page.getByRole("button", { name: "Войти", exact: true }).click();

  await expect(page.getByText("Введите email")).toBeVisible();
  await expect(page.getByText("Введите пароль")).toBeVisible();
});

test("переход к регистрации начинается с выбора роли", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Уже есть аккаунт? Войти" }).click();
  await page
    .getByRole("button", { name: "Нет аккаунта? Зарегистрироваться" })
    .click();

  await expect(
    page.getByRole("button", { name: "Ищу квартиру" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Сдаю квартиру" }),
  ).toBeVisible();
  await expect(page.getByLabel("Email:", { exact: true })).toHaveCount(0);
});

test("серверный маршрут доступен без ключей", async ({ request }) => {
  const response = await request.get("/api/health");
  expect(response.ok()).toBeTruthy();
  expect(await response.text()).toContain('"ok":true');
});
