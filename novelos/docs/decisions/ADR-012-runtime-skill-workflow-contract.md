# ADR-012: Runtime skill workflow contract

- Status: Accepted
- Date: 2026-09-19

## Decision

NovelOS owns the canonical creative lifecycle: Context Compile → Scene Planner → Writer → Critic → Reviser → Writing Eval → Narrative Delta → Settlement → Packaging.

Skills are versioned capabilities selected by stage, mode and scope. Only `ACTIVE` skills may execute. Project-scoped skills must match the active project. Critic is diagnostic-only; Reviser may rewrite prose but cannot settle state; Narrative Delta and Settlement remain runtime-owned.

Every creative task receives one immutable Creative Context Package. Routing audit records the exact skill id/version, stage, mode, reasons and knowledge version. Catalog schema 1.3 retains legacy `runtimeStages` while adding `allowedStages`, `supportedModes`, `capabilityClass` and `mutationScopes`.

Reader-facing projection runs through Packaging. `PREVIEW` performs no persistence; `PUBLISH_PACKAGE` persists once, requires a fresh source version and cannot invent narrative events or mutate story semantics.

## Consequences

- Stale Delta and packaging inputs fail before mutation.
- Archived/deprecated skills remain visible for audit but cannot execute.
- Existing authoring-stage artifacts remain compatible; Context Compile and Packaging wrap that inner pipeline.
- Skill prose/content is unchanged by this implementation.
