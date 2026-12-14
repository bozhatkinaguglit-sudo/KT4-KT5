<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Ограничения агента: языковая модель

- Ключ модели (`LLM_API_KEY`) и адрес (`LLM_BASE_URL`) читать только в серверном коде: `app/api/` и `lib/llm/`. Проверка: `grep -rn "LLM_API_KEY" app components lib` находит только файлы в `app/api/` и `lib/llm/`.
- Не добавлять переменные вида `NEXT_PUBLIC_LLM_*`. Проверка: `grep -rn "NEXT_PUBLIC_LLM" .` ничего не находит.
- В запрос к модели отправлять только текст договора и системный промпт. Не отправлять email, имя, телефон и id пользователей. Проверка: в `lib/llm/` нет обращений к данным профиля.
- Не вызывать настоящую модель в автотестах и CI. Проверка: в `.github/workflows/ci.yml` у шага e2e стоит `LLM_MOCK: "1"`.
- Ответ модели считать недоверенным: перед записью в базу проверять формат, лимиты длины и количество пунктов.
