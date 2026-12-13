-- Миграция 002: явные права для вошедших пользователей (доступ дальше ограничивает RLS).
grant usage on schema public to authenticated;
grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;
grant select, insert, update, delete on public.flats to authenticated;
grant select, insert, update, delete on public.flat_acks to authenticated;
