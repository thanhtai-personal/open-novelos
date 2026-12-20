-- Entity counterpart of document save policy: ordinary saves replace the
-- current working state; explicit upgrade is the only append-only operation.

create or replace function public.sync_story_entity_from_author(
  p_project_id uuid, p_author_id uuid, p_sync_id uuid, p_entity_type text,
  p_slug text, p_title text, p_source_ref text, p_source_status text,
  p_content_md text, p_data_json jsonb, p_expected_revision bigint default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_entity public.story_entities; v_version public.story_entity_versions; v_knowledge bigint;
begin
  if not public.can_manage_story_project(p_project_id, p_author_id) then raise exception 'PROJECT_ACCESS_DENIED'; end if;
  select * into v_entity from public.story_entities where project_id=p_project_id and sync_id=p_sync_id for update;
  if v_entity.id is null then
    insert into public.story_entities (project_id,sync_id,entity_type,canonical_name,slug,metadata_json)
    values (p_project_id,p_sync_id,p_entity_type,p_title,p_slug,jsonb_build_object('sourcePath',p_source_ref,'sourceLifecycle',coalesce(p_source_status,'APPROVED')))
    returning * into v_entity;
  elsif p_expected_revision is not null and v_entity.sync_revision <> p_expected_revision then raise exception 'SYNC_CONFLICT'; end if;
  select active_knowledge_version into v_knowledge from public.projects where id=p_project_id;
  select * into v_version from public.story_entity_versions where id=v_entity.active_version_id and entity_id=v_entity.id for update;
  if v_version.id is null then
    select * into v_version from public.story_entity_versions where entity_id=v_entity.id order by version_number desc,created_at desc,id desc limit 1 for update;
  end if;
  if v_version.id is null then
    insert into public.story_entity_versions (entity_id,version_number,status,data_json,content_md,knowledge_version,created_by_type,created_by_id,change_summary,reviewed_by,reviewed_at)
    values (v_entity.id,1,'APPROVED',coalesce(p_data_json,'{}'::jsonb),coalesce(p_content_md,''),v_knowledge,'AUTHOR',p_author_id::text,'Initial working state',p_author_id,now()) returning * into v_version;
  else
    update public.story_entity_versions set status='APPROVED',data_json=coalesce(p_data_json,'{}'::jsonb),content_md=coalesce(p_content_md,''),knowledge_version=v_knowledge,change_summary='Manual Local/Cloud workspace save',reviewed_by=p_author_id,reviewed_at=now() where id=v_version.id returning * into v_version;
  end if;
  update public.story_entities set entity_type=p_entity_type,canonical_name=p_title,active_version_id=v_version.id,metadata_json=coalesce(metadata_json,'{}'::jsonb)||jsonb_build_object('sourcePath',p_source_ref,'sourceLifecycle',coalesce(p_source_status,'APPROVED')),sync_deleted_at=null where id=v_entity.id returning * into v_entity;
  return jsonb_build_object('id',v_entity.id,'syncId',v_entity.sync_id,'revision',v_entity.sync_revision,'versionId',v_version.id,'versionNumber',v_version.version_number);
end $$;

create or replace function public.create_story_entity_version_from_author(
  p_project_id uuid, p_author_id uuid, p_sync_id uuid, p_entity_type text,
  p_slug text, p_title text, p_source_ref text, p_source_status text,
  p_content_md text, p_data_json jsonb, p_expected_revision bigint default null
) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_entity public.story_entities; v_current public.story_entity_versions; v_version public.story_entity_versions; v_next integer; v_knowledge bigint;
begin
  if not public.can_manage_story_project(p_project_id,p_author_id) then raise exception 'PROJECT_ACCESS_DENIED'; end if;
  select * into v_entity from public.story_entities where project_id=p_project_id and sync_id=p_sync_id for update;
  if v_entity.id is null then raise exception 'ENTITY_NOT_FOUND'; end if;
  if p_expected_revision is not null and v_entity.sync_revision<>p_expected_revision then raise exception 'SYNC_CONFLICT'; end if;
  select * into v_current from public.story_entity_versions where id=v_entity.active_version_id for update;
  select coalesce(max(version_number),0)+1 into v_next from public.story_entity_versions where entity_id=v_entity.id;
  select active_knowledge_version into v_knowledge from public.projects where id=p_project_id;
  insert into public.story_entity_versions (entity_id,version_number,status,data_json,content_md,base_version_id,knowledge_version,created_by_type,created_by_id,change_summary,reviewed_by,reviewed_at)
  values(v_entity.id,v_next,'APPROVED',coalesce(p_data_json,v_current.data_json,'{}'::jsonb),coalesce(p_content_md,v_current.content_md,''),v_current.id,v_knowledge,'AUTHOR',p_author_id::text,'Explicit entity version upgrade',p_author_id,now()) returning * into v_version;
  update public.story_entity_versions set status='SUPERSEDED' where id=v_current.id and status in ('APPROVED','PUBLISHED');
  update public.story_entities set entity_type=p_entity_type,canonical_name=p_title,active_version_id=v_version.id,metadata_json=coalesce(metadata_json,'{}'::jsonb)||jsonb_build_object('sourcePath',p_source_ref,'sourceLifecycle',coalesce(p_source_status,'APPROVED')) where id=v_entity.id returning * into v_entity;
  insert into public.audit_logs(actor_id,action,entity_type,entity_id,project_id,actor_type,actor_external_id,story_target_type,story_target_id,payload_json)
  values(p_author_id,'story.entity.version.upgraded','story_entity',v_entity.id,p_project_id,'AUTHOR',p_author_id::text,'ENTITY_VERSION',v_version.id::text,jsonb_build_object('versionNumber',v_next));
  return jsonb_build_object('id',v_entity.id,'syncId',v_entity.sync_id,'revision',v_entity.sync_revision,'versionId',v_version.id,'versionNumber',v_version.version_number);
end $$;

revoke execute on function public.create_story_entity_version_from_author(uuid,uuid,uuid,text,text,text,text,text,text,jsonb,bigint) from public,anon,authenticated;
do $$ begin if exists(select 1 from pg_roles where rolname='service_role') then grant execute on function public.create_story_entity_version_from_author(uuid,uuid,uuid,text,text,text,text,text,text,jsonb,bigint) to service_role; end if; end $$;
notify pgrst, 'reload schema';
