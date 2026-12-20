-- Public readers consume publication-safe Nest endpoints only. Prevent direct
-- PostgREST reads from authoring tables, where a table grant could expose fields
-- that are not part of the public story/chapter response contract.

revoke all on table
  public.stories,
  public.chapters,
  public.chapter_versions,
  public.chapter_translations,
  public.projects,
  public.story_documents,
  public.story_document_versions,
  public.story_entities,
  public.story_entity_versions,
  public.review_items,
  public.knowledge_versions,
  public.story_skills,
  public.story_ideas,
  public.story_motifs,
  public.story_resource_usage,
  public.story_artifact_decisions,
  public.story_resource_feedback,
  public.story_resource_events,
  public.story_graph_snapshots,
  public.story_graph_nodes,
  public.story_graph_edges,
  public.workspace_sync_upload_chunks,
  public.gpt_access_credentials,
  public.gpt_action_idempotency,
  public.author_access_requests
from public, anon, authenticated;

drop policy if exists stories_public_read on public.stories;

comment on table public.stories is
  'Service-only story source. Public metadata is returned by publication-safe Nest endpoints.';
comment on table public.chapters is
  'Service-only chapter source. Public lists and readable published chapters are returned by Nest endpoints.';
