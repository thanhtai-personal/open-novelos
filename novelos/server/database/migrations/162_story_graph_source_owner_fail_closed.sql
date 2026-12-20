-- Follow-up to 161: fail closed for malformed source identities and chapter projections.
begin;

create or replace function public.novelos_story_graph_node_owner_is_live(
  p_project_id uuid,
  p_project_owner_user_id uuid,
  p_node_id text,
  p_provenance_json jsonb,
  p_data_json jsonb
) returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_source text := coalesce(p_provenance_json->>'source', '');
  v_owner_type text;
  v_owner_id text;
begin
  -- Current Cloud owner nodes and outline-unit nodes encode the exact source owner.
  if p_node_id ~ '^owner:(document|research):[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    v_owner_type := 'DOCUMENT';
    v_owner_id := pg_catalog.split_part(p_node_id, ':', 3);
  elsif p_node_id ~ '^outline:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}:' then
    v_owner_type := 'DOCUMENT';
    v_owner_id := pg_catalog.split_part(p_node_id, ':', 2);
  elsif p_node_id ~ '^owner:entity:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    v_owner_type := 'ENTITY';
    v_owner_id := pg_catalog.split_part(p_node_id, ':', 3);
  elsif p_node_id ~ '^owner:idea:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    v_owner_type := 'IDEA';
    v_owner_id := pg_catalog.split_part(p_node_id, ':', 3);
  elsif p_node_id ~ '^owner:motif:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    v_owner_type := 'MOTIF';
    v_owner_id := pg_catalog.split_part(p_node_id, ':', 3);
  elsif p_node_id ~ '^owner:skill:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    v_owner_type := 'SKILL';
    v_owner_id := pg_catalog.split_part(p_node_id, ':', 3);
  elsif p_node_id ~ '^owner:style:[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    v_owner_type := 'STYLE';
    v_owner_id := pg_catalog.split_part(p_node_id, ':', 3);
  elsif v_source in ('cloud-outline-current', 'local-workspace-current-outline', 'cloud-current-chapter-outline') then
    v_owner_type := 'DOCUMENT';
    v_owner_id := coalesce(
      p_data_json->>'documentId',
      p_data_json->>'ownerId',
      p_provenance_json->>'documentId'
    );
  elsif v_source in ('cloud-current-record', 'local-workspace-current-record') then
    v_owner_type := pg_catalog.upper(coalesce(
      p_data_json->>'ownerType',
      p_provenance_json->>'ownerType'
    ));
    v_owner_id := coalesce(
      p_data_json->>'ownerId',
      p_provenance_json->>'ownerId',
      p_provenance_json->>'documentId',
      p_provenance_json->>'entityId',
      p_provenance_json->>'cloudId'
    );
  elsif v_source in ('cloud-library-resource', 'local-workspace-library-resource') then
    v_owner_type := pg_catalog.upper(coalesce(
      p_data_json->>'resourceType',
      p_provenance_json->>'resourceType'
    ));
    if v_owner_type = 'RESEARCH' then
      v_owner_type := 'DOCUMENT';
    end if;
    v_owner_id := coalesce(
      p_data_json->>'resourceId',
      p_provenance_json->>'resourceId',
      p_data_json->>'ownerId',
      p_provenance_json->>'ownerId'
    );
  elsif p_provenance_json->>'documentId' is not null then
    v_owner_type := 'DOCUMENT';
    v_owner_id := p_provenance_json->>'documentId';
  elsif p_data_json->>'ownerType' is not null then
    v_owner_type := pg_catalog.upper(p_data_json->>'ownerType');
    v_owner_id := p_data_json->>'ownerId';
  elsif p_node_id ~ '^CHAPTER-[0-9]+$' and p_provenance_json->>'syncId' is not null then
    v_owner_type := 'DOCUMENT_SYNC';
    v_owner_id := p_provenance_json->>'syncId';
  else
    -- Only independent semantic/runtime nodes without a source identity are visible.
    return p_node_id !~ '^(owner:|outline:|cloud-resource:)'
      and v_source not like 'cloud-%'
      and v_source not like 'local-workspace-%';
  end if;

  if v_owner_type is null or v_owner_type not in ('DOCUMENT', 'DOCUMENT_SYNC', 'ENTITY', 'IDEA', 'MOTIF', 'SKILL', 'STYLE') then
    return false;
  end if;
  if v_owner_id is null or v_owner_id !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    -- A node claims to be source-backed but cannot identify its owner: fail closed.
    return false;
  end if;

  case v_owner_type
    when 'DOCUMENT' then
      return exists (
        select 1 from public.story_documents owner_row
        where owner_row.id = v_owner_id::uuid
          and owner_row.project_id = p_project_id
          and owner_row.sync_deleted_at is null
      );
    when 'DOCUMENT_SYNC' then
      return exists (
        select 1 from public.story_documents owner_row
        where owner_row.sync_id = v_owner_id::uuid
          and owner_row.project_id = p_project_id
          and owner_row.sync_deleted_at is null
      );
    when 'ENTITY' then
      return exists (
        select 1 from public.story_entities owner_row
        where owner_row.id = v_owner_id::uuid
          and owner_row.project_id = p_project_id
          and owner_row.sync_deleted_at is null
      );
    when 'IDEA' then
      return exists (
        select 1 from public.story_ideas owner_row
        where owner_row.id = v_owner_id::uuid
          and owner_row.project_id = p_project_id
          and owner_row.sync_deleted_at is null
      );
    when 'MOTIF' then
      return exists (
        select 1 from public.story_motifs owner_row
        where owner_row.id = v_owner_id::uuid
          and owner_row.sync_deleted_at is null
          and (
            owner_row.project_id = p_project_id
            or (
              owner_row.project_id is null
              and (
                owner_row.owner_user_id is null
                or owner_row.owner_user_id = p_project_owner_user_id
              )
            )
          )
      );
    when 'SKILL' then
      return exists (
        select 1 from public.story_skills owner_row
        where owner_row.id = v_owner_id::uuid
          and owner_row.sync_deleted_at is null
          and (
            owner_row.project_id = p_project_id
            or (
              owner_row.project_id is null
              and (
                owner_row.owner_user_id is null
                or owner_row.owner_user_id = p_project_owner_user_id
              )
            )
          )
      );
    when 'STYLE' then
      return exists (
        select 1 from public.story_styles owner_row
        where owner_row.id = v_owner_id::uuid
          and owner_row.sync_deleted_at is null
          and (
            owner_row.project_id = p_project_id
            or (
              owner_row.project_id is null
              and (
                owner_row.owner_user_id is null
                or owner_row.owner_user_id = p_project_owner_user_id
              )
            )
          )
      );
    else
      return false;
  end case;
end;
$$;

revoke all on function public.novelos_story_graph_node_owner_is_live(uuid, uuid, text, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.novelos_story_graph_node_owner_is_live(uuid, uuid, text, jsonb, jsonb)
  to service_role;

commit;
