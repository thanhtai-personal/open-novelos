-- SQL-first NovelOS MCP resource discovery.
-- B-tree visibility/status indexes continue to constrain scope; trigram indexes
-- support substring searches without transferring whole libraries to the AI.
-- Apply with the append-only db:migrate runner before deploying the updated API.
create extension if not exists pg_trgm;

create index if not exists story_skills_mcp_slug_trgm_idx
  on public.story_skills using gin (slug gin_trgm_ops);
create index if not exists story_skills_mcp_name_trgm_idx
  on public.story_skills using gin (name gin_trgm_ops);
create index if not exists story_skills_mcp_description_trgm_idx
  on public.story_skills using gin (description gin_trgm_ops);

create index if not exists story_ideas_mcp_title_trgm_idx
  on public.story_ideas using gin (title gin_trgm_ops);
create index if not exists story_ideas_mcp_summary_trgm_idx
  on public.story_ideas using gin (summary gin_trgm_ops);
create index if not exists story_ideas_mcp_content_trgm_idx
  on public.story_ideas using gin (content_md gin_trgm_ops);

create index if not exists story_graph_nodes_mcp_label_trgm_idx
  on public.story_graph_nodes using gin (label gin_trgm_ops);
create index if not exists story_graph_nodes_mcp_stable_id_trgm_idx
  on public.story_graph_nodes using gin ((data_json ->> 'stableId') gin_trgm_ops);

create index if not exists story_skills_mcp_tags_gin_idx
  on public.story_skills using gin (tags);
create index if not exists story_ideas_mcp_tags_gin_idx
  on public.story_ideas using gin (tags);

-- Knowledge lookup: owner names and current version text candidate indexing.
create index if not exists story_documents_mcp_title_trgm_idx
  on public.story_documents using gin (title gin_trgm_ops);
create index if not exists story_documents_mcp_slug_trgm_idx
  on public.story_documents using gin (slug gin_trgm_ops);
create index if not exists story_entities_mcp_name_trgm_idx
  on public.story_entities using gin (canonical_name gin_trgm_ops);
create index if not exists story_entities_mcp_slug_trgm_idx
  on public.story_entities using gin (slug gin_trgm_ops);
create index if not exists story_document_versions_mcp_content_trgm_idx
  on public.story_document_versions using gin (content_md gin_trgm_ops);
create index if not exists story_entity_versions_mcp_content_trgm_idx
  on public.story_entity_versions using gin (content_md gin_trgm_ops);
