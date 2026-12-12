-- Per-user synced app data: one row per localStorage key.
create table public.user_kv (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  key text not null check (char_length(key) <= 64),
  value text not null check (char_length(value) <= 4000000),
  t bigint not null default 0,            -- last-edit time (ms); newest edit wins
  primary key (user_id, key)
);
alter table public.user_kv enable row level security;
create policy "own rows select" on public.user_kv for select to authenticated using ((select auth.uid()) = user_id);
create policy "own rows insert" on public.user_kv for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own rows update" on public.user_kv for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "own rows delete" on public.user_kv for delete to authenticated using ((select auth.uid()) = user_id);
revoke all on public.user_kv from anon;
grant select, insert, update, delete on public.user_kv to authenticated;
