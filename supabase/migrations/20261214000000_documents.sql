-- Миграция 003: документы квартиры (текст договора) и подсказки ИИ.
-- Применяется командой: npx supabase db push --remote

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  flat_id uuid not null references public.flats (id) on delete cascade,
  owner_id uuid not null references public.profiles (id) on delete cascade,
  title text not null default 'Договор аренды'
    check (char_length(title) between 1 and 120),
  contract_text text not null
    check (char_length(contract_text) between 1 and 20000),
  ai_hints jsonb not null default '[]'::jsonb,
  ai_checked_at timestamptz,
  created_at timestamptz not null default now()
);
create index documents_flat_id_idx on public.documents (flat_id);

-- Права на уровне таблицы (доступ к строкам ограничивает RLS ниже).
revoke all on public.documents from anon;
grant select, insert, update, delete on public.documents to authenticated;

alter table public.documents enable row level security;

-- Смотреть документы могут все вошедшие (арендатор проверяет договор).
create policy documents_select_all on public.documents
  for select to authenticated
  using (true);

-- Создавать документ можно только к своей квартире.
create policy documents_insert_owner on public.documents
  for insert to authenticated
  with check (
    owner_id = (select auth.uid())
    and exists (
      select 1 from public.flats f
      where f.id = flat_id and f.owner_id = (select auth.uid())
    )
  );

create policy documents_update_owner on public.documents
  for update to authenticated
  using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));

create policy documents_delete_owner on public.documents
  for delete to authenticated
  using (owner_id = (select auth.uid()));
