-- Store the public landing-page music URL behind the server API.
-- Run manually after reviewing; this migration is not applied by the app.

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

alter table public.site_settings enable row level security;
revoke all on table public.site_settings from public, anon, authenticated;
grant select, insert, update on table public.site_settings to service_role;
