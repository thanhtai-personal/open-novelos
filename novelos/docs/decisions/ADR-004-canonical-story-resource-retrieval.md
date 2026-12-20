# ADR-004: Canonical story-resource identity and bounded retrieval

## Status

Accepted

## Date

2026-09-08

## Context

NovelOS imports ideas and motifs through both a source-resource importer and Local ↔
Cloud workspace sync. The importer keyed an idea by `IDEA-xxxx`, while workspace
sync keyed the same idea by its path. Search then returned duplicate creative
signals and hid provenance. Search endpoints were also asked to act as complete
inventories despite hard row caps. Usage was attached to proposals, but rejection
outcomes and actual `usedIn` data were not fed back into ranking.

## Decision

Use the author-controlled source identifier as canonical `source_key` and keep
`sync_id` as transport identity. Resolve sync rows by transport identity first and
canonical identity second. Collapse legacy duplicates at read time without deleting
them automatically.

Separate bounded paginated list operations from relevance search. Ranking may use
explicit task context, freshness, approved usage, rejected usage, and curated motif
relationships, but these remain advisory signals. Canon authority is unchanged.

Record review outcomes on resource-usage rows with an append-only migration. Keep
all story-resource tables behind their existing RLS and keep privileged access in
the authenticated NovelOS server.

## Alternatives considered

### Use source path as the only identity

Rejected because a rename would create a second creative object and because the
source already supplies stable `Idea ID`/`Motif ID` fields.

### Delete legacy duplicates automatically

Rejected because usage and review references may point at either row. Read-time
collapse plus future sync convergence is reversible and avoids silent data loss.

### Let ranking load broad canon automatically

Rejected because it obscures authority and increases context size. Callers already
retrieve current owner sources first and can pass a small set of explicit context
references to the toolset operation.

### Promote repeatedly approved ideas or motifs to rules

Rejected because approval is evidence of usefulness, not canon authority. Feedback
changes ranking only within strict bounds.

## Consequences

- API clients gain explicit inventory operations and richer provenance/usage fields.
- Workspace sync converges with resource import after the next source sync.
- Existing legacy duplicates remain in storage until a separately reviewed cleanup.
- The database needs the new migration before servers selecting the new columns are
  deployed.
