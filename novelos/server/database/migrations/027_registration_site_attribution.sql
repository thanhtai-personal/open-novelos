-- Preserve which first-party site created an account.
-- This is attribution only; it must never be used as an authorization signal.

alter table public.app_users
  add column if not exists registration_site text not null default 'unknown';

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.app_users'::regclass
      and conname = 'app_users_registration_site_check'
  ) then
    alter table public.app_users
      add constraint app_users_registration_site_check
      check (registration_site in ('novelos', 'demo_story', 'unknown'));
  end if;
end;
$$;

create index if not exists idx_app_users_registration_site_created
  on public.app_users(registration_site, created_at desc);

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  source_site text := case
    when new.raw_user_meta_data ->> 'registration_site' in ('novelos', 'demo_story')
      then new.raw_user_meta_data ->> 'registration_site'
    else 'unknown'
  end;
begin
  insert into public.app_users (
    id, email, display_name, registration_site, email_verified_at
  )
  values (
    new.id,
    new.email,
    new.raw_user_meta_data ->> 'display_name',
    source_site,
    case when new.email_confirmed_at is null then null else new.email_confirmed_at end
  )
  on conflict (id) do update
  set email = excluded.email,
      email_verified_at = excluded.email_verified_at;

  insert into public.wallets (user_id)
  values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;
