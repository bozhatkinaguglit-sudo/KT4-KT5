# Безопасность

## Секреты

| Что | Где лежит | Попадает в git? |
| --- | --- | --- |
| URL проекта Supabase и публичный (anon / publishable) ключ | `.env.local` на компьютере, переменные окружения на Vercel | нет, `.env*` в `.gitignore`; в репозитории только `.env.example` с пустыми значениями |
| Секретный ключ (service_role / secret) | не используется нигде | нет |
| Пароль от базы Supabase | менеджер паролей владельца | нет |
| Пароли пользователей | хранит Supabase Auth в виде хеша, приложение их не видит | нет |

Публичный ключ виден в браузере, это нормально: защищают данные политики RLS, а не секретность ключа.

## Что защищает база (RLS)

Подробная таблица прав в `docs/schema.md`. Коротко:

- арендатор не может создать, изменить или удалить квартиру: политики пропускают только арендодателя и только владельца записи;
- пользователь не видит чужие профили и чужие отметки;
- роль нельзя поменять после регистрации;
- без входа в систему база не отдаёт ничего.

Проверка, что RLS включён (SQL Editor):

```sql
select tablename, rowsecurity from pg_tables where schemaname = 'public';
```

Ожидаемый результат: у `profiles`, `flats`, `flat_acks` в колонке `rowsecurity` значение `true`.

## Аудит секретов

Дата проверки: 09.12.2026

gitleaks не установлен (на компьютере нет Homebrew), проверка выполнена вручную тремя командами.

$ git ls-files | grep -i "\.env"
.env.example

$ git log --all --oneline -- .env.local
(пусто: файл .env.local в историю git не попадал)

```
$ git log -p --all | grep -E "eyJhbGci|sb_secret_|sb_publishable_" | head
(пусто: ключей в истории нет)
```

Вывод: ключей и паролей в истории git нет, `.env.local` не коммитился, секретный ключ в проекте не используется. Слова `service_role` встречаются только в текстах запретов (спеки, AGENTS.md, этот файл).

## Правила для агента

Закреплены в разделе «Ограничения агента» файла `CLAUDE.md` / `AGENTS.md`.



## Повтор проверки: арендатор не может писать в чужое и не видит чужого

Запросы выполняются в Supabase → SQL Editor. Они имитируют вход арендатора `tenant-test@test.ru`. В базе ничего не остаётся (`rollback`).

**Запрос 1: арендатор пытается создать квартиру.** Ожидается ошибка с текстом «ХОРОШО …».

```sql
begin;
select set_config('request.jwt.claims', json_build_object('sub', (select id from auth.users where email = 'tenant-test@test.ru'), 'role', 'authenticated')::text, true);
set local role authenticated;
do $$ begin insert into public.flats (owner_id, title, price_rub) values ((select auth.uid()), 'Взлом', 1); raise exception 'ПЛОХО: вставка прошла, защита не работает'; exception when insufficient_privilege then raise exception 'ХОРОШО: база не дала арендатору создать квартиру (%)', sqlerrm; end $$;
rollback;
```

**Запрос 2: арендатор видит только свой профиль и не видит чужих отметок.** Ожидается `profiles_visible = 1`, `foreign_acks = 0`.

```sql
begin;
select set_config('request.jwt.claims', json_build_object('sub', (select id from auth.users where email = 'tenant-test@test.ru'), 'role', 'authenticated')::text, true);
set local role authenticated;
select
  (select count(*) from public.profiles) as profiles_visible,
  (select count(*) from public.flat_acks where user_id <> (select auth.uid())) as foreign_acks;
rollback;
```
