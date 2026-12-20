-- GPT user credentials + SECURITY DEFINER hardening.
-- Forward-only migration added after 013. Open IDs are application credentials
-- for GPT integrations, not OAuth/OIDC identities.

create table if not exists public.gpt_access_credentials (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.app_users(id) on delete cascade,
  open_id text not null unique,
  label text,
  token_hash text not null unique,
  token_prefix text not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  last_used_at timestamptz,
  created_by_user_id uuid not null references public.app_users(id),
  created_at timestamptz not null default now(),
  constraint gpt_access_credentials_open_id_check
    check (open_id ~ '^oid_[A-Za-z0-9_-]{16,80}$'),
  constraint gpt_access_credentials_label_check
    check (label is null or char_length(label) <= 80),
  constraint gpt_access_credentials_lifetime_check
    check (
      expires_at >= created_at + interval '7 days'
      and expires_at <= created_at + interval '90 days'
    )
);

create index if not exists idx_gpt_access_credentials_user_created
  on public.gpt_access_credentials(user_id, created_at desc);

create index if not exists idx_gpt_access_credentials_active_expiry
  on public.gpt_access_credentials(expires_at)
  where revoked_at is null;

alter table public.gpt_access_credentials enable row level security;

-- Credential rows and token hashes are server-only. Browser clients do not get
-- a table policy; all access goes through NestJS with a service-role client.
revoke all on table public.gpt_access_credentials from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete
      on table public.gpt_access_credentials
      to service_role;
  end if;
end;
$$;

-- Migrations 001 and 007-009 created SECURITY DEFINER functions after the
-- baseline schema-wide revoke. Migration 013 hardened the public-business RPCs.
-- Revoke the remaining application RPCs here so PostgREST cannot bypass NestJS
-- authentication/authorization.
revoke execute on function public.reject_manual_payment(
  uuid, uuid, text
) from public, anon, authenticated;

revoke execute on function public.create_story_document_proposal(
  uuid, text, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb
) from public, anon, authenticated;

revoke execute on function public.create_story_entity_proposal(
  uuid, text, text, text, jsonb, text, uuid, bigint, text, text, text, jsonb
) from public, anon, authenticated;

revoke execute on function public.create_story_idea_proposal(
  uuid, text, text, text, text, text[], text, text
) from public, anon, authenticated;

revoke execute on function public.issue_story_knowledge_version(
  uuid, text
) from public, anon, authenticated;

revoke execute on function public.approve_story_review(
  uuid, uuid, uuid, uuid, text
) from public, anon, authenticated;

revoke execute on function public.reject_story_review(
  uuid, uuid, uuid, text
) from public, anon, authenticated;

revoke execute on function public.create_author_review_revision(
  uuid, uuid, uuid, text, jsonb, text
) from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.reject_manual_payment(
      uuid, uuid, text
    ) to service_role;
    grant execute on function public.create_story_document_proposal(
      uuid, text, text, text, text, jsonb, uuid, bigint, text, text, text, jsonb
    ) to service_role;
    grant execute on function public.create_story_entity_proposal(
      uuid, text, text, text, jsonb, text, uuid, bigint, text, text, text, jsonb
    ) to service_role;
    grant execute on function public.create_story_idea_proposal(
      uuid, text, text, text, text, text[], text, text
    ) to service_role;
    grant execute on function public.issue_story_knowledge_version(
      uuid, text
    ) to service_role;
    grant execute on function public.approve_story_review(
      uuid, uuid, uuid, uuid, text
    ) to service_role;
    grant execute on function public.reject_story_review(
      uuid, uuid, uuid, text
    ) to service_role;
    grant execute on function public.create_author_review_revision(
      uuid, uuid, uuid, text, jsonb, text
    ) to service_role;
  end if;
end;
$$;
