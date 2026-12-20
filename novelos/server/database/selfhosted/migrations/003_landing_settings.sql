-- Port the public landing music setting to SelfHosted. The updater identity
-- references the SelfHosted app_users table, never Supabase auth.users.

create table if not exists public.site_settings (
  setting_key text primary key,
  landing_music_url text,
  updated_by uuid references public.app_users(id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint site_settings_key_check check (setting_key in ('landing')),
  constraint site_settings_landing_music_url_check check (
    landing_music_url is null or landing_music_url ~ '^https://'
  )
);

insert into public.site_settings (setting_key)
values ('landing')
on conflict (setting_key) do nothing;

revoke all on public.site_settings from public;

do $grant_runtime$
begin
  if exists (select 1 from pg_roles where rolname = 'novelos_app') then
    execute 'revoke all on public.site_settings from novelos_app';
    execute 'grant select, insert, update on public.site_settings to novelos_app';
  end if;
end;
$grant_runtime$;
