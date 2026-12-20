-- Preserve legacy story evidence present in the cluster backup.
-- Both tables are service-only; the source cluster had RLS enabled and no
-- browser-readable policies.

create table if not exists public.story_canon_owner_remaps (
  project_id uuid not null references public.projects(id) on delete cascade,
  legacy_document_id uuid not null references public.story_documents(id) on delete cascade,
  canonical_document_id uuid not null references public.story_documents(id) on delete cascade,
  source_proof_version_id uuid references public.story_document_versions(id),
  target_proof_version_id uuid not null references public.story_document_versions(id),
  target_content_md5 text not null,
  verification text not null check (verification in ('VERIFIED_COPY', 'ALIAS_ONLY')),
  created_at timestamptz not null default now(),
  primary key (project_id, legacy_document_id),
  check (legacy_document_id <> canonical_document_id)
);

create index if not exists idx_story_canon_owner_remaps_target
  on public.story_canon_owner_remaps(project_id, canonical_document_id);

create table if not exists public.story_outline_update_warnings (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  outline_document_id uuid not null references public.story_documents(id) on delete cascade,
  outline_version_id uuid not null references public.story_document_versions(id) on delete cascade,
  source_document_id uuid references public.story_documents(id) on delete set null,
  source_kind text not null,
  warning_code text not null,
  status text not null default 'OPEN' check (status in ('OPEN', 'RESOLVED')),
  first_detected_at timestamptz not null default now(),
  last_detected_at timestamptz not null default now(),
  resolved_at timestamptz,
  unique nulls not distinct (project_id, outline_version_id, source_document_id, warning_code)
);

create index if not exists idx_story_outline_warnings_open
  on public.story_outline_update_warnings(project_id, outline_document_id, status);

alter table public.story_canon_owner_remaps enable row level security;
alter table public.story_outline_update_warnings enable row level security;

revoke all on table public.story_canon_owner_remaps,
  public.story_outline_update_warnings from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant select, insert, update, delete on public.story_canon_owner_remaps,
      public.story_outline_update_warnings to service_role;
  end if;
end;
$$;

notify pgrst, 'reload schema';
