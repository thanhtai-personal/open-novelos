# ADR-005: Versioned Cloud story-graph snapshots

## Status

Accepted

## Date

2026-09-08

## Context

The unified node/edge graph has existed in NovelOS since commit `4a9ade23`; this
decision does not replace or fork that contract. Manual workspace sync stores
Markdown documents, entities, ideas, and motifs, but it does not store the graph
projection. Cloud Studio therefore loses
node-level foreshadow data, linked-list structure, and graph edges even while the
Local runtime still has them. Uploading nodes in place would expose partially
updated graphs and could mix generations.

## Decision

Store each complete generation of the existing graph as an immutable snapshot
with child node and edge rows. Upload bounded batches into an `UPLOADING` snapshot, validate the
complete generation, then atomically switch the project active pointer. Keep
outline and chapter ordering solely in `sequence_next` edges.

Local project sources remain authoritative. Cloud graph rows are queryable
projections and are never written back over source files without the normal
Local source-backed editor and re-index flow.

## Alternatives considered

### Add graph JSON to `story_documents`

Rejected because a large opaque document cannot enforce edge endpoint integrity,
cannot query node kinds efficiently, and encourages whole-document overwrites.

### Upsert current node and edge tables in place

Rejected because readers can observe half of a new generation during a batched
upload and stale rows require risky deletion logic.

### Make the database the graph authority

Rejected because NovelOS project filesystem and Git history are the established
source-of-truth and the local engine must be able to rebuild every projection.

## Consequences

- Graph uploads require begin, batch, and finalize operations.
- Database storage grows by snapshot generation; retention can remove old
  superseded snapshots later without affecting the active graph.
- Cloud can render exact node/edge relationships and linked lists.
- Graph edits continue through Local source-backed JSON/Markdown, avoiding
  split-brain authority.
