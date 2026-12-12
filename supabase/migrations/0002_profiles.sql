-- One row per user: who they are and which HSC batch / group they study.
create table public.profiles (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  full_name text not null check (char_length(btrim(full_name)) between 2 and 80),
  birthday date check (birthday between date '1980-01-01' and date '2035-12-31'),
  gender text check (gender in ('male', 'female', 'other', 'prefer_not_to_say')),
  college text check (char_length(college) <= 120),
  hsc_batch smallint check (hsc_batch between 2024 and 2035),
  study_group text check (study_group in ('science', 'business', 'humanities')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create or replace function public.touch_updated_at() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end; $$;
create trigger profiles_touch_updated_at before update on public.profiles for each row execute function public.touch_updated_at();
alter table public.profiles enable row level security;
create policy "profiles select own" on public.profiles for select to authenticated using ((select auth.uid()) = user_id);
create policy "profiles insert own" on public.profiles for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "profiles update own" on public.profiles for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.profiles from anon;
grant select, insert, update on public.profiles to authenticated;
