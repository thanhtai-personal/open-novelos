-- Searchable style frontmatter lives beside document owners so indexing never
-- changes an owner's revision, approval state, or Markdown content.
create table if not exists public.story_style_explorer_metadata (
  document_id uuid primary key references public.story_documents(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  indexed_version_id uuid references public.story_document_versions(id) on delete set null,
  scene_type text,
  facets text,
  use_when text,
  search_text text not null default ''
);

create index if not exists idx_story_style_explorer_project_scene
  on public.story_style_explorer_metadata(project_id, scene_type);
create index if not exists idx_story_style_explorer_search
  on public.story_style_explorer_metadata using gin (search_text gin_trgm_ops);

create or replace function public.novelos_refresh_style_explorer_metadata(p_document_id uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_owner public.story_documents;
  v_content text;
  v_header text;
  v_line text;
  v_pair text[];
  v_scene_type text;
  v_facets text;
  v_use_when text;
  v_search_terms text;
  v_version_id uuid;
begin
  select * into v_owner from public.story_documents where id = p_document_id;
  if v_owner.id is null or v_owner.document_type <> 'STYLE_GUIDE' or v_owner.sync_deleted_at is not null then
    delete from public.story_style_explorer_metadata where document_id = p_document_id;
    return;
  end if;

  v_version_id := coalesce(v_owner.current_active_version_id,
    v_owner.current_approved_version_id, v_owner.current_raw_version_id);
  select content_md into v_content from public.story_document_versions
    where id = v_version_id and document_id = p_document_id;
  v_content := replace(coalesce(v_content, ''), E'\r\n', E'\n');
  if left(v_content, 4) = E'---\n' and position(E'\n---' in substr(v_content, 5)) > 0 then
    v_header := split_part(substr(v_content, 5), E'\n---', 1);
    for v_line in select regexp_split_to_table(v_header, E'\n') loop
      v_pair := regexp_match(v_line, '^[[:space:]]*([a-z_]+):[[:space:]]*(.*)$', 'i');
      if v_pair is null then continue; end if;
      if lower(v_pair[1]) = 'scene_type' then
        v_scene_type := nullif(trim(both chr(39) from trim(both '"' from trim(v_pair[2]))), '');
      end if;
      if lower(v_pair[1]) = 'facets' then v_facets := nullif(trim(v_pair[2]), ''); end if;
      if lower(v_pair[1]) = 'use_when' then v_use_when := nullif(trim(v_pair[2]), ''); end if;
      if lower(v_pair[1]) = 'search_terms' then v_search_terms := nullif(trim(v_pair[2]), ''); end if;
    end loop;
  end if;
  insert into public.story_style_explorer_metadata
    (document_id, project_id, indexed_version_id, scene_type, facets, use_when, search_text)
  values (p_document_id, v_owner.project_id, v_version_id, v_scene_type, v_facets,
    v_use_when, concat_ws(' ', v_scene_type, v_facets, v_use_when, v_search_terms))
  on conflict (document_id) do update set
    project_id = excluded.project_id,
    indexed_version_id = excluded.indexed_version_id,
    scene_type = excluded.scene_type,
    facets = excluded.facets,
    use_when = excluded.use_when,
    search_text = excluded.search_text;
end;
$$;

create or replace function public.novelos_refresh_style_explorer_owner_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.novelos_refresh_style_explorer_metadata(new.id);
  return new;
end;
$$;

drop trigger if exists refresh_style_explorer_owner on public.story_documents;
create trigger refresh_style_explorer_owner
after insert or update of document_type, metadata_json, current_active_version_id,
  current_approved_version_id, current_raw_version_id, sync_deleted_at
on public.story_documents for each row
execute function public.novelos_refresh_style_explorer_owner_trigger();

create or replace function public.novelos_refresh_style_explorer_version_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from public.story_documents d where d.id = new.document_id
      and d.document_type = 'STYLE_GUIDE'
      and new.id in (d.current_active_version_id, d.current_approved_version_id, d.current_raw_version_id)) then
    perform public.novelos_refresh_style_explorer_metadata(new.document_id);
  end if;
  return new;
end;
$$;

drop trigger if exists refresh_style_explorer_version on public.story_document_versions;
create trigger refresh_style_explorer_version
after update of content_md on public.story_document_versions for each row
execute function public.novelos_refresh_style_explorer_version_trigger();

-- Idempotent backfill: only the derived table changes.
do $$
declare v_document_id uuid;
begin
  for v_document_id in select id from public.story_documents
    where document_type = 'STYLE_GUIDE' and sync_deleted_at is null loop
    perform public.novelos_refresh_style_explorer_metadata(v_document_id);
  end loop;
end;
$$;

create or replace view public.novelos_style_guide_browse
with (security_invoker = true) as
select d.*, m.scene_type, m.facets, m.use_when, m.search_text
from public.story_documents d
left join public.story_style_explorer_metadata m on m.document_id = d.id
where d.document_type = 'STYLE_GUIDE';

revoke all on public.story_style_explorer_metadata from public, anon, authenticated;
revoke all on public.novelos_style_guide_browse from public, anon, authenticated;
grant select on public.story_style_explorer_metadata, public.novelos_style_guide_browse to service_role;
revoke all on function public.novelos_refresh_style_explorer_metadata(uuid) from public, anon, authenticated;
