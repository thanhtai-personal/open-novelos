create table if not exists public.admin_gpt_api_keys (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  label text,
  token_hash text not null unique,
  token_prefix text not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  constraint admin_gpt_api_keys_expiry_check check (expires_at > created_at)
);

create index if not exists admin_gpt_api_keys_user_created_idx
  on public.admin_gpt_api_keys(user_id, created_at desc);

alter table public.admin_gpt_api_keys enable row level security;

comment on table public.admin_gpt_api_keys is
  'Server-only hashed credentials for GPT assistants acting with the owning active admin account role.';
