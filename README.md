# Карта переезда

Учебный прототип мобильного веб-приложения для безопасной аренды квартиры. Описание продукта — в `PRODUCT.md`, стиль и токены — в `DESIGN.md`, правила для агента — в `CLAUDE.md`, журнал решений — в `DECISIONS.md`.

## Что нужно установить

- Node.js 24 LTS (подойдут также 22 и 26). Проверка: `node --version`.
- Git. Проверка: `git --version`.

## Установка и запуск

```bash
git clone https://github.com/NASTASBERG-ux/-.git karta-pereezda
cd karta-pereezda
npm ci
npm run dev
```

`karta-pereezda` в конце первой команды — имя папки на вашем компьютере.

После `npm run dev` откройте адрес из терминала (обычно http://localhost:3000). Остановить проект: `Control+C`.

## Экраны и состояния

| Экран | Состояние | URL |
| --- | --- | --- |
| Карта переезда | Успех (обычный экран) | `/` |
| Карта переезда | Успех (явно) | `/?state=success` |
| Карта переезда | Загрузка | `/?state=loading` |
| Карта переезда | Пусто | `/?state=empty` |
| Карта переезда | Ошибка | `/?state=error` |
| Документы | Успех (обычный экран) | `/documents` |
| Документы | Успех (явно) | `/documents?state=success` |
| Документы | Загрузка | `/documents?state=loading` |
| Документы | Пусто | `/documents?state=empty` |
| Документы | Ошибка | `/documents?state=error` |
| Вход | Обычная форма (арендатор) | `/login` |
| Вход | Обычная форма (арендатор, явно) | `/login?role=tenant` |
| Вход | Обычная форма (арендодатель) | `/login?role=landlord` |
| Мои квартиры (арендодатель) | Обычный экран | `/my-flats` |
| Мои квартиры (арендодатель) | Успех (явно) | `/my-flats?state=success` |
| Мои квартиры (арендодатель) | Загрузка | `/my-flats?state=loading` |
| Мои квартиры (арендодатель) | Пусто | `/my-flats?state=empty` |
| Мои квартиры (арендодатель) | Ошибка | `/my-flats?state=error` |

Для неизвестного значения `state` на экранах «Карта переезда» и «Документы» показывается обычное состояние экрана. Вход и доступ к экранам защищены через Supabase Auth.

## Проверки

```bash
npm run typecheck
npm test
npm run build
npm run test:e2e
```

Сквозные тесты (`test:e2e`) поднимают свой сервер на порту 3100. Для запуска e2e нужен установленный браузер Playwright (`npx playwright install chromium`).

## Запуск на чистом Supabase

Нужны: Node 24 LTS (подойдут 22 и 26), аккаунт Supabase, ключ языковой модели с OpenAI-совместимым адресом (chat/completions).

1. Клонировать и установить:

```
git clone https://github.com/bozhatkinaguglit-sudo/KT4-KT5.git
cd KT4-KT5
npm ci
```

2. Создать проект в Supabase (https://supabase.com → New project). Сохранить пароль базы.
3. Supabase → Authentication → Sign In / Providers → Email: выключить «Confirm email».
4. Применить миграции из репозитория:

```
npx supabase login
npx supabase link --project-ref <ref вашего проекта>
npx supabase db push --remote
```

`<ref>` — часть адреса проекта до `.supabase.co`. На вопрос Yes/No отвечать Yes. Ожидаемо: применяются миграции из `supabase/migrations/` (профили и квартиры, права, документы).

5. Создать файл переменных и заполнить значения (Supabase → Project Settings → API):

```
cp .env.example .env.local
```

| Переменная | Что это | Где взять |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | адрес проекта | Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | публичный ключ | Project Settings → API |
| `LLM_API_KEY` | ключ языковой модели (секрет, только сервер) | кабинет провайдера |
| `LLM_BASE_URL` | адрес API провайдера | документация провайдера |
| `LLM_MODEL` | имя модели | документация провайдера |
| `LLM_MOCK` | `1` включает заготовленный ответ без запроса к модели | необязательно |
| `TEST_LANDLORD_EMAIL`, `TEST_LANDLORD_PASSWORD`, `TEST_TENANT_EMAIL`, `TEST_TENANT_PASSWORD` | тестовые аккаунты для автотестов | зарегистрировать на экране входа |

6. Запуск:

```
npm run dev
```

7. Тестовые пользователи и данные (в чистой базе их нет):
   1. Открыть http://localhost:3000/login, зарегистрировать арендодателя: кнопка «Сдаю квартиру», любая почта вида `landlord-test@test.ru`, пароль от 8 символов. Выйти.
   2. Зарегистрировать арендатора: кнопка «Ищу квартиру», например `tenant-test@test.ru`. Выйти.
   3. Те же почты и пароли вписать в `.env.local` в `TEST_LANDLORD_*` и `TEST_TENANT_*` (нужно только для автотестов).
   4. Войти арендодателем, на экране «Ваши публикации» нажать «Добавить квартиру» (название, адрес, цена), затем «Добавить договор», вставить текст договора и нажать «Попросить ИИ проверить».
   5. Войти арендатором, на экране «Документы» видны квартира и подсказки ИИ.
   6. Проверить в Supabase → Table Editor: в `profiles` у арендодателя `role = landlord`, у арендатора `role = tenant`.

8. Проверки:

```
npm run typecheck
npm test
LLM_MOCK=1 npm run test:e2e
npm run evals
```

`npm run evals` обращается к настоящей модели и тратит деньги на токены (несколько запросов).

## Где лежат материалы

- `app/` — страницы и серверные маршруты.
- `components/` — компоненты интерфейса.
- `lib/` — тестовые данные и вспомогательные функции.
- `docs/design/` — макеты, фото, ассеты и UI-материалы.
- `docs/screens/` — скриншоты экранов.
- `docs/specs/` — спецификации фич.
- `tests/` — unit- и e2e-тесты.
