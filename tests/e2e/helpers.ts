import { expect, type Page } from "@playwright/test";

export type TestRole = "landlord" | "tenant";

const credentialsByRole: Record<
  TestRole,
  { email: string; password: string; home: RegExp }
> = {
  landlord: {
    email: "TEST_LANDLORD_EMAIL",
    password: "TEST_LANDLORD_PASSWORD",
    home: /\/my-flats$/,
  },
  tenant: {
    email: "TEST_TENANT_EMAIL",
    password: "TEST_TENANT_PASSWORD",
    home: /\/$/,
  },
};

export function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value || value.trim() === "") {
    throw new Error(
      `Не задана переменная окружения ${name}. Добавьте её в .env.local или в Secrets CI.`,
    );
  }
  return value;
}

export function uniqueEmail(): string {
  return `e2e-${Date.now()}@test.ru`;
}

export function uniqueTitle(prefix = "E2E"): string {
  return `${prefix} ${Date.now()}-${Math.floor(Math.random() * 1000)}`;
}

export async function signIn(page: Page, role: TestRole): Promise<void> {
  const credentials = credentialsByRole[role];
  const email = requireEnv(credentials.email);
  const password = requireEnv(credentials.password);

  await page.goto("/login");
  await page.getByRole("button", { name: "Уже есть аккаунт? Войти" }).click();
  await page.getByLabel("Email:", { exact: true }).fill(email);
  await page.getByLabel("Пароль:", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Войти", exact: true }).click();

  await expect(page).toHaveURL(credentials.home, { timeout: 20_000 });
}
