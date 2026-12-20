-- Hierarchical indexing for large creative-reference libraries.
-- Source Markdown remains authoritative; these columns are rebuildable retrieval projections.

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

alter table public.story_skills
  add column if not exists taxonomy_key text not null default 'skill.general',
  add column if not exists taxonomy_ancestors text[] not null default '{}',
  add column if not exists index_terms text[] not null default '{}',
  add column if not exists facet_keys text[] not null default '{}';

alter table public.story_ideas
  add column if not exists taxonomy_key text not null default 'idea.general',
  add column if not exists taxonomy_ancestors text[] not null default '{}',
  add column if not exists index_terms text[] not null default '{}',
  add column if not exists facet_keys text[] not null default '{}';

alter table public.story_motifs
  add column if not exists taxonomy_key text not null default 'motif.general',
  add column if not exists taxonomy_ancestors text[] not null default '{}',
  add column if not exists index_terms text[] not null default '{}',
  add column if not exists facet_keys text[] not null default '{}';

alter table public.story_styles
  add column if not exists taxonomy_key text not null default 'style.general',
  add column if not exists taxonomy_ancestors text[] not null default '{}',
  add column if not exists index_terms text[] not null default '{}',
  add column if not exists facet_keys text[] not null default '{}';

-- Conservative backfill. Resource sync can later replace these with finer leaf keys
-- declared in source Markdown without changing the schema.
update public.story_skills
set taxonomy_key = 'skill.' || lower(regexp_replace(category, '[^a-zA-Z0-9]+', '.', 'g'))
where taxonomy_key = 'skill.general';

update public.story_ideas
set taxonomy_key = case creative_scope
  when 'SCENE' then 'idea.scene'
  when 'MOTIF' then 'idea.pattern'
  when 'WORLD_INITIAL' then 'idea.world.initial'
  else 'idea.general'
end
where taxonomy_key = 'idea.general';

update public.story_motifs
set taxonomy_key = 'motif.' || lower(regexp_replace(category, '[^a-zA-Z0-9]+', '.', 'g'))
where taxonomy_key = 'motif.general';

update public.story_styles
set taxonomy_key = case resource_kind
  when 'SCENE_DESCRIPTION' then 'scene.description.general'
  else 'style.profile'
end
where taxonomy_key = 'style.general';

update public.story_skills
set taxonomy_ancestors = public.story_taxonomy_ancestors(taxonomy_key),
    index_terms = array(select distinct lower(value) from unnest(tags || array[category, slug]) value where value <> '')
where cardinality(taxonomy_ancestors) = 0 or cardinality(index_terms) = 0;

update public.story_ideas
set taxonomy_ancestors = public.story_taxonomy_ancestors(taxonomy_key),
    index_terms = array(select distinct lower(value) from unnest(tags || characters || locations || theme_refs) value where value <> '')
where cardinality(taxonomy_ancestors) = 0 or cardinality(index_terms) = 0;

update public.story_motifs
set taxonomy_ancestors = public.story_taxonomy_ancestors(taxonomy_key),
    index_terms = array(select distinct lower(value) from unnest(tags || applicable_contexts || array[category]) value where value <> '')
where cardinality(taxonomy_ancestors) = 0 or cardinality(index_terms) = 0;

update public.story_styles
set taxonomy_ancestors = public.story_taxonomy_ancestors(taxonomy_key),
    index_terms = array(select distinct lower(value) from unnest(tags || applicable_contexts || genre_refs || array[resource_kind]) value where value <> '')
where cardinality(taxonomy_ancestors) = 0 or cardinality(index_terms) = 0;

create index if not exists idx_story_skills_taxonomy
  on public.story_skills(domain, status, taxonomy_key, priority desc);
create index if not exists idx_story_skills_taxonomy_ancestors
  on public.story_skills using gin(taxonomy_ancestors);
create index if not exists idx_story_skills_index_terms
  on public.story_skills using gin(index_terms);
create index if not exists idx_story_skills_facet_keys
  on public.story_skills using gin(facet_keys);

create index if not exists idx_story_ideas_taxonomy
  on public.story_ideas(project_id, status, taxonomy_key, updated_at desc);
create index if not exists idx_story_ideas_taxonomy_ancestors
  on public.story_ideas using gin(taxonomy_ancestors);
create index if not exists idx_story_ideas_index_terms
  on public.story_ideas using gin(index_terms);
create index if not exists idx_story_ideas_facet_keys
  on public.story_ideas using gin(facet_keys);

create index if not exists idx_story_motifs_taxonomy
  on public.story_motifs(status, taxonomy_key, last_used_at);
create index if not exists idx_story_motifs_taxonomy_ancestors
  on public.story_motifs using gin(taxonomy_ancestors);
create index if not exists idx_story_motifs_index_terms
  on public.story_motifs using gin(index_terms);
create index if not exists idx_story_motifs_facet_keys
  on public.story_motifs using gin(facet_keys);

create index if not exists idx_story_styles_taxonomy
  on public.story_styles(resource_kind, status, taxonomy_key, priority desc);
create index if not exists idx_story_styles_taxonomy_ancestors
  on public.story_styles using gin(taxonomy_ancestors);
create index if not exists idx_story_styles_index_terms
  on public.story_styles using gin(index_terms);
create index if not exists idx_story_styles_facet_keys
  on public.story_styles using gin(facet_keys);

comment on column public.story_motifs.taxonomy_key is
  'Fine-grained leaf key, e.g. motif.combat.duel.reversal or motif.transaction.bargain.status-test.';
comment on column public.story_styles.taxonomy_key is
  'Fine-grained leaf key, e.g. scene.combat.duel.sword.close-quarters or scene.setting.sect.vista.mountain.';
comment on column public.story_styles.taxonomy_ancestors is
  'All tree ancestors including the leaf, used for indexed subtree retrieval without loading the whole library.';
comment on column public.story_styles.index_terms is
  'Normalized retrieval terms for DB-level candidate narrowing before semantic ranking.';
comment on column public.story_styles.facet_keys is
  'Orthogonal facet:value keys such as tone:solemn, scale:duel, setting:sect, interaction:transaction.';
