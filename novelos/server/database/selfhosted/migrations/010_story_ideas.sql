-- SelfHosted-native project story ideas (accumulated Supabase schema:
-- 006 base, 010 sync, 018 rejection metadata, 042 trash index, 048 creative scope,
-- 049/050/105 taxonomy projection, 126/142 search indexes).
-- Drops RLS/service_role; ownership is enforced by the Nest API and runtime grants.

create extension if not exists pg_trgm;

create or replace function public.story_taxonomy_ancestors(p_key text)
returns text[]
language sql
immutable
as $$
  with recursive parts as (
    select string_to_array(trim(both '.' from coalesce(p_key, '')), '.') as segments
  ), indexes as (
    select generate_series(1, coalesce(array_length(segments, 1), 0)) as depth, segments
    from parts
  )
  select coalesce(array_agg(array_to_string(segments[1:depth], '.') order by depth), '{}'::text[])
  from indexes;
$$;

create or replace function public.story_resource_taxonomy_leaf(
  p_table text,
  p_payload jsonb
) returns text
language plpgsql
immutable
as $$
declare
  v_text text := lower(coalesce(p_payload::text, ''));
  v_primary_text text := lower(concat_ws(
    ' ',
    coalesce(p_payload->>'name', ''),
    coalesce(p_payload->>'summary', ''),
    coalesce(p_payload->>'category', ''),
    coalesce(p_payload->'tags', '[]'::jsonb)::text,
    coalesce(p_payload->'applicable_contexts', '[]'::jsonb)::text
  ));
  v_current text := coalesce(p_payload->>'taxonomy_key', '');
  v_kind text := upper(coalesce(p_payload->>'resource_kind', ''));
  v_category text := lower(coalesce(p_payload->>'category', 'general'));
begin
  if v_current <> '' and v_current not in (
    'skill.general', 'idea.general', 'motif.general', 'style.general',
    'scene.description.general', 'style.profile'
  ) then
    return v_current;
  end if;

  if p_table = 'story_styles' and v_kind = 'SCENE_DESCRIPTION' then
    if v_text ~ '(đánh nhau|chiến đấu|combat|fight|battle)' then
      if v_text ~ '(đấu tay đôi|đơn đấu|duel|one-on-one)' then
        if v_text ~ '(kiếm|sword|kiếm pháp)' then
          if v_text ~ '(cận chiến|close quarters|melee)' then
            return 'scene.combat.duel.sword.close-quarters';
          end if;
          return 'scene.combat.duel.sword';
        end if;
        return 'scene.combat.duel';
      end if;
      if v_text ~ '(phục kích|ambush)' then return 'scene.combat.ambush'; end if;
      return 'scene.combat.general';
    end if;
    if v_text ~ '(giao dịch|transaction|deal|trade)' then
      if v_text ~ '(mặc cả|trả giá|bargain|haggl)' then
        return 'scene.interaction.transaction.bargain';
      end if;
      if v_text ~ '(đấu giá|auction)' then
        return 'scene.interaction.transaction.auction';
      end if;
      return 'scene.interaction.transaction.general';
    end if;
    if v_text ~ '(tông môn|tông phái|sect|school)' then
      if v_text ~ '(cảnh đẹp|toàn cảnh|vista|panorama|scenic|phong cảnh)' then
        if v_text ~ '(núi|sơn môn|mountain|peak)' then
          return 'scene.setting.sect.vista.mountain';
        end if;
        return 'scene.setting.sect.vista.general';
      end if;
      return 'scene.setting.sect.general';
    end if;
    if v_text ~ '(chợ|phường thị|market|bazaar)' then
      return 'scene.setting.market.general';
    end if;
    if v_text ~ '(đối thoại|dialogue|conversation)' then
      return 'scene.interaction.dialogue.general';
    end if;
    if v_text ~ '(xã giao|social interaction|banquet|yến tiệc|tiệc)' then
      return 'scene.interaction.social.general';
    end if;
    if v_text ~ '(cảm xúc|emotional|emotion)' then
      return 'scene.expression.emotion.general';
    end if;
    if v_text ~ '(tâm lý|psychological|nội tâm|internal conflict)' then
      return 'scene.expression.psychological.general';
    end if;
    if v_text ~ '(luyện đan|alchemy|pill refining)' then
      return 'scene.craft.alchemy.general';
    end if;
    if v_text ~ '(luyện khí|forging|artifact crafting|rèn)' then
      return 'scene.craft.forging.general';
    end if;
    if v_text ~ '(trận pháp|formation|array)' then
      return 'scene.craft.formation.general';
    end if;
    return 'scene.description.general';
  end if;

  if p_table = 'story_styles' then
    return 'style.profile';
  end if;

  if p_table = 'story_motifs' then
    -- Category is curated source metadata, so it is stronger than incidental
    -- example keywords in description_md.
    if v_category = 'faction' then
      if v_primary_text ~ '(cộng đồng nhỏ|small communit|bộ lạc|tribe|nhóm săn|hunting group|phá chuẩn mực|chuẩn mực|norm enforcement|social sanction|hắt hủi|ostraci|bất chia|cô lập|reputation|uy tín)' then
        return 'motif.faction.community';
      end if;
      if v_primary_text ~ '(sect|tông môn|tông phái)' then
        return 'motif.faction.sect';
      end if;
      return 'motif.faction.general';
    end if;
    if v_category = 'war' then return 'motif.war.general'; end if;
    if v_category = 'secret_realm' then return 'motif.secret-realm.general'; end if;
    if v_category = 'market' then return 'motif.market.general'; end if;
    if v_category = 'craft' then
      if v_primary_text ~ '(alchemy|luyện đan)' then return 'motif.craft.alchemy'; end if;
      if v_primary_text ~ '(forging|luyện khí|rèn)' then return 'motif.craft.forging'; end if;
      if v_primary_text ~ '(formation|array|trận pháp)' then return 'motif.craft.formation'; end if;
      return 'motif.craft.general';
    end if;

    if v_primary_text ~ '(combat|fight|battle|chiến đấu|đánh nhau)' then
      if v_primary_text ~ '(duel|đơn đấu|đấu tay đôi)' then return 'motif.combat.duel'; end if;
      if v_primary_text ~ '(ambush|phục kích)' then return 'motif.combat.ambush'; end if;
      return 'motif.combat.general';
    end if;
    if v_primary_text ~ '(transaction|trade|giao dịch)' then
      if v_primary_text ~ '(bargain|mặc cả|trả giá)' then return 'motif.transaction.bargain'; end if;
      if v_primary_text ~ '(auction|đấu giá)' then return 'motif.transaction.auction'; end if;
      return 'motif.transaction.general';
    end if;
    if v_primary_text ~ '(market|chợ|phường thị|thị trường)' then return 'motif.market.general'; end if;
    if v_primary_text ~ '(cộng đồng nhỏ|small communit|bộ lạc|tribe|chuẩn mực|norm enforcement|hắt hủi|ostraci|cô lập)' then
      return 'motif.faction.community';
    end if;
    if v_primary_text ~ '(sect|tông môn|tông phái)' then return 'motif.faction.sect'; end if;
    if v_primary_text ~ '(war|chiến tranh|đại chiến|siege|thủ thành)' then return 'motif.war.general'; end if;
    if v_primary_text ~ '(secret realm|bí cảnh)' then return 'motif.secret-realm.general'; end if;
    if v_primary_text ~ '(pursuit|truy đuổi)' then return 'motif.pursuit.general'; end if;
    if v_primary_text ~ '(alchemy|luyện đan)' then return 'motif.craft.alchemy'; end if;
    if v_primary_text ~ '(forging|luyện khí|rèn)' then return 'motif.craft.forging'; end if;
    if v_primary_text ~ '(formation|array|trận pháp)' then return 'motif.craft.formation'; end if;
    if v_primary_text ~ '(crafting|chế tác|chế tạo|thủ công)' then return 'motif.craft.general'; end if;
    return 'motif.' || regexp_replace(v_category, '[^a-z0-9]+', '.', 'g');
  end if;

  if p_table = 'story_ideas' then
    if v_text ~ '(scene|cảnh)' then return 'idea.scene.general'; end if;
    if v_text ~ '(world|worldbuilding|thế giới)' then return 'idea.world.general'; end if;
    if v_text ~ '(motif|pattern|foreshadow|payoff|mystery)' then return 'idea.pattern.general'; end if;
    return 'idea.general';
  end if;

  if p_table = 'story_skills' then
    return 'skill.' || regexp_replace(v_category, '[^a-z0-9]+', '.', 'g');
  end if;

  return coalesce(nullif(v_current, ''), 'reference.general');
end;
$$;

create or replace function public.story_resource_taxonomy_facets(
  p_taxonomy_key text,
  p_payload jsonb
) returns text[]
language sql
immutable
as $$
  select array(
    select distinct value
    from unnest(array_cat(
      case
        when jsonb_typeof(p_payload->'facet_keys') = 'array' then
          array(select jsonb_array_elements_text(p_payload->'facet_keys'))
        else '{}'::text[]
      end,
      array_remove(array[
        case when p_taxonomy_key like 'scene.combat%' then 'scene:combat' end,
        case when p_taxonomy_key like '%.duel%' then 'scale:duel' end,
        case when p_taxonomy_key like '%.sword%' then 'weapon:sword' end,
        case when p_taxonomy_key like '%.transaction%' then 'interaction:transaction' end,
        case when p_taxonomy_key like '%.bargain%' then 'interaction:bargain' end,
        case when p_taxonomy_key like '%.auction%' then 'interaction:auction' end,
        case when p_taxonomy_key like '%.sect%' then 'setting:sect' end,
        case when p_taxonomy_key like '%.vista%' then 'description:vista' end,
        case when p_taxonomy_key like '%.market%' then 'setting:market' end,
        case when p_taxonomy_key like '%.dialogue%' then 'interaction:dialogue' end,
        case when p_taxonomy_key like '%.social%' then 'interaction:social' end,
        case when p_taxonomy_key like '%.alchemy%' then 'craft:alchemy' end,
        case when p_taxonomy_key like '%.forging%' then 'craft:forging' end,
        case when p_taxonomy_key like '%.formation%' then 'craft:formation' end,
        case when p_taxonomy_key like 'motif.faction.community%' then 'faction:community' end,
        case when p_taxonomy_key like 'motif.faction.community%' then 'governance:informal' end,
        case when p_taxonomy_key like 'motif.war%' then 'conflict:war' end,
        case when p_taxonomy_key like 'motif.secret-realm%' then 'setting:secret-realm' end,
        case when p_taxonomy_key in ('motif.craft', 'motif.craft.general') then 'craft:general' end
      ], null)
    )) value
    where value is not null and value <> ''
  );
$$;

create or replace function public.classify_story_resource_taxonomy()
returns trigger
language plpgsql
as $$
declare
  v_payload jsonb := to_jsonb(new);
  v_leaf text;
  v_terms text[];
begin
  v_leaf := public.story_resource_taxonomy_leaf(tg_table_name, v_payload);
  new.taxonomy_key := v_leaf;
  new.taxonomy_ancestors := public.story_taxonomy_ancestors(v_leaf);
  v_terms := array(
    select distinct lower(value)
    from unnest(array_cat(
      coalesce(new.index_terms, '{}'::text[]),
      array_cat(
        coalesce(new.taxonomy_ancestors, '{}'::text[]),
        case
          when jsonb_typeof(v_payload->'tags') = 'array' then
            array(select jsonb_array_elements_text(v_payload->'tags'))
          else '{}'::text[]
        end
      )
    )) value
    where value is not null and value <> ''
  );
  new.index_terms := v_terms;
  new.facet_keys := public.story_resource_taxonomy_facets(v_leaf, v_payload);
  return new;
end;
$$;

create table if not exists public.story_ideas (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  source_key text,
  title text not null,
  summary text not null default '',
  content_md text not null default '',
  status text not null default 'INBOX'
    check (status in ('INBOX','ACTIVE','CONSIDERED','USED','REJECTED','ARCHIVED')),
  priority text not null default 'MEDIUM'
    check (priority in ('LOW','MEDIUM','HIGH','CRITICAL')),
  tags text[] not null default '{}',
  characters text[] not null default '{}',
  locations text[] not null default '{}',
  arc_refs text[] not null default '{}',
  theme_refs text[] not null default '{}',
  source text,
  origin text,
  created_by_type text not null default 'IMPORT'
    check (created_by_type in ('GPT','AUTHOR','IMPORT','SYSTEM')),
  created_by_id text not null default 'import',
  source_ref text,
  source_hash text,
  source_updated_at timestamptz,
  metadata_json jsonb not null default '{}'::jsonb,
  sync_id uuid not null default gen_random_uuid(),
  sync_revision bigint not null default 1,
  sync_deleted_at timestamptz,
  rejected_reason_code text,
  rejected_reason_text text,
  rejected_at timestamptz,
  creative_scope text not null default 'GENERAL',
  taxonomy_key text not null default 'idea.general',
  taxonomy_ancestors text[] not null default '{}',
  index_terms text[] not null default '{}',
  facet_keys text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique nulls not distinct (project_id, source_key),
  constraint story_ideas_creative_scope_check
    check (creative_scope in ('GENERAL', 'WORLD_INITIAL', 'MOTIF', 'SCENE'))
);

create unique index if not exists idx_story_ideas_project_sync_id
  on public.story_ideas(project_id, sync_id);
create index if not exists idx_story_ideas_search
  on public.story_ideas(project_id, status, priority, updated_at desc);
create index if not exists idx_story_ideas_trash
  on public.story_ideas(project_id, sync_deleted_at)
  where sync_deleted_at is not null;
create index if not exists idx_story_ideas_creative_scope
  on public.story_ideas(project_id, creative_scope, status, updated_at desc);
create index if not exists idx_story_ideas_taxonomy
  on public.story_ideas(project_id, status, taxonomy_key, updated_at desc);
create index if not exists idx_story_ideas_taxonomy_ancestors
  on public.story_ideas using gin(taxonomy_ancestors);
create index if not exists idx_story_ideas_index_terms
  on public.story_ideas using gin(index_terms);
create index if not exists idx_story_ideas_facet_keys
  on public.story_ideas using gin(facet_keys);
create index if not exists story_ideas_mcp_title_trgm_idx
  on public.story_ideas using gin (title gin_trgm_ops);
create index if not exists story_ideas_mcp_summary_trgm_idx
  on public.story_ideas using gin (summary gin_trgm_ops);
create index if not exists story_ideas_mcp_content_trgm_idx
  on public.story_ideas using gin (content_md gin_trgm_ops);
create index if not exists story_ideas_mcp_tags_gin_idx
  on public.story_ideas using gin (tags);
create index if not exists idx_story_ideas_source_key_trgm
  on public.story_ideas using gin (source_key gin_trgm_ops);

-- Trigger order is alphabetical: bump, classify, touch.
drop trigger if exists touch_story_ideas_updated_at on public.story_ideas;
create trigger touch_story_ideas_updated_at
before update on public.story_ideas
for each row execute function public.selfhosted_touch_project_updated_at();

drop trigger if exists bump_story_ideas_sync_revision on public.story_ideas;
create trigger bump_story_ideas_sync_revision
before update on public.story_ideas
for each row execute function public.selfhosted_bump_project_sync_revision();

drop trigger if exists classify_story_ideas_taxonomy on public.story_ideas;
create trigger classify_story_ideas_taxonomy
before insert or update on public.story_ideas
for each row execute function public.classify_story_resource_taxonomy();

comment on column public.story_ideas.creative_scope is
  'Runtime routing scope. Distinct from the author-facing free-form Scope in metadata_json.';

revoke all on public.story_ideas from public;

do $grant_runtime$
begin
  if exists (select 1 from pg_roles where rolname = 'novelos_app') then
    execute 'revoke all on public.story_ideas from novelos_app';
    -- Removal is soft (sync_deleted_at / ARCHIVED); no hard DELETE is granted.
    execute 'grant select, insert, update on public.story_ideas to novelos_app';
  end if;
end;
$grant_runtime$;
