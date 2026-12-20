# Story Graph Integrity Audit — contract v1 (Task G0.1)

## Meaning of a result

- `StoryGraphIntegrityAudit.status` describes **the integrity check**, while legacy `auditOutlineReferences().status = ACTIVE` only means an ACTIVE snapshot exists. Callers MUST NOT treat the legacy ACTIVE flag or zero legacy issues as a Graph PASS.
- `GRAPH_UNAVAILABLE`: no ACTIVE graph snapshot. The audit reports an explicit issue, even with zero references.
- `GRAPH_STALE`: the supplied source knowledge version differs from the ACTIVE snapshot's source knowledge version. Edges in that snapshot are **not** counted as verified projections.
- `SOURCE_UNRESOLVED`: one or more declared references are unverified, missing an owner/target, or have unsupported types.
- `ISSUES`: a verified reference is missing its projected edge, uses an inactive target or points from an outline version different from the requested version.
- `PARTIAL`: reference checks may be clean, but full graph relations have **not** been audited. A missing source knowledge version also makes freshness unverified.
- `PASS` is reserved for future **all-relations** reconciliations that have a matching source knowledge version and `complete: true`; **Task G0.1 does not emit PASS**.

## Compatibility and scope

`StoryGraphReadPlannerService.auditOutlineReferences(projectId, documentId, versionId, units, sourceKnowledgeVersion?)` remains compatible with existing consumers. The return value now includes `integrity`, with counts by relation and diagnostic issues. The old `expectedCount` excludes unverified references for compatibility, while `integrity.totalExpected` includes them. `integrity.scope = OUTLINE_REFERENCES_ONLY` and `integrity.complete = false` on every outcome in this PR.

`StoryGraphReadPlan.coverageComplete` only describes the availability of selected owner paths for retrieval, **not** audit success. For GRAPH_UNAVAILABLE or ANCHOR_NOT_FOUND it is always false.

## Deferred to G0.2/G0.3

This first task does **not** audit `outline_refines_parent`, `sequence_next`, cross-L1 handoff, chapter point/version links, Character Projection, foreshadow, or World Timeline checkpoints. It does not modify stored nodes/edges or attempt to rebuild. The next PR must reconcile current authoritative sources with an ACTIVE snapshot at the exact source knowledge version before any full-Graph PASS is allowed. In particular, the existing `story-context.service.ts` consumer does not yet supply a source knowledge version: its integrity result remains PARTIAL unless there are explicit issues.

No historical SQL migration, production data, or plugin/skill Cloud state is modified.

## G0.2 relation checks (same PR #381)

A read-only manifest-based relation reconciler now checks the ACTIVE Graph for:
- direct per-unit references, exact approved L(k) -> L(k-1) refinesFrom identity/version and stale surplus refinement edges;
- same-document outline_parent vs cross-level refinement, sibling sequence order (missing/skipped/double next, wrong previous, cycle/cross-owner), and explicit cross-L1 exit/entry handoff evidence;
- stable Chapter Points, planned versus realized outline/canon/resource edges, and version drift when a prose selection is represented;
- official foreshadow placement/payoff links and missing payoff prose evidence;
- provisional/settled Character Projection and World State checkpoint source/hash/branch consistency **when supplied as authoritative records**.

`getStoryDocument(auditGraph=true)` additionally reads current outline owner versions for source-to-Graph comparison; the result is `graphAudit.relations`. This on-demand call is intentionally `PARTIAL` until the other domain authorities (chapter manuscripts, thread, Character Projection and World State) are loaded through their respective supported APIs. No implicit Graph PASS, no new edge kinds, no rebuild, no SQL changes, and no mutation of production data. Unsupported Graph projection of Character Projection/checkpoints returns `UNSUPPORTED_RELATION`, **not an invented relationship**. Future G0.3/workflow integration must provide complete current source manifests, authorize idempotent rebuild separately, and verify approve/publish sync boundaries.

### Private cross-project edges

If a supplied Graph relation contains explicit node provenance or data for a different private project, the audit emits `CROSS_PROJECT_EDGE` and refuses to count it as projected. Explicit GLOBAL scope remains eligible. If project metadata is unavailable, do not manufacture an identity from labels.
