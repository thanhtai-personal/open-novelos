# ADR-011: First-class creative-resource loadout

## Status

Accepted

## Date

2026-09-19

## Context

NovelOS can retrieve skills, ideas and motifs, while project writing profiles are
stored as Markdown under `writing-profile/`. Style has an authoring UI but no
first-class database projection, so Cloud/GPT cannot independently select or
attribute it. Scene-description references live inside the global craft corpus
without an explicit resource kind. Ideas also have one free-form `Scope` field,
which cannot safely decide whether an idea belongs to world initialization, motif
planning or a prose scene.

Loading all of these resources for every task would waste context and blur the
fixed workflow boundary established by
[ADR-009](ADR-009-skill-runtime-stage-boundaries.md). The runtime must own routing;
resources supply bounded expertise and never create another pipeline.

## Decision

Keep project Markdown as the authority and add `story_styles` as a rebuildable
Cloud projection. It has two resource kinds:

- `STYLE_PROFILE` for project voice, register and prose constraints;
- `SCENE_DESCRIPTION` for conditional description craft material.

Do not create a separate scene-description subsystem. The two kinds share
retrieval, lifecycle, provenance, usage and review behaviour, but are returned in
separate loadout fields so a style profile cannot be confused with a scene pack.

Add `creative_scope` to `story_ideas`, with the closed values `GENERAL`,
`WORLD_INITIAL`, `MOTIF` and `SCENE`. This routing scope is independent from the
author's existing free-form `Scope` field. Local ↔ Cloud sync preserves the new
field, and older ideas receive a deterministic scope from their existing type and
role.

The runtime uses this task matrix:

| Task family | Eligible idea scopes | Additional creative resources |
|---|---|---|
| World initialization | `GENERAL`, `WORLD_INITIAL` | style profile |
| Exploration and outline | `GENERAL`, `MOTIF` | motifs, style profile |
| Chapter writing and prose revision | `GENERAL`, `SCENE` | motifs, style profile, relevant scene-description packs |

Selection remains relevance-based and bounded. A project style profile is
eligible whenever prose style matters; a scene-description pack is loaded only
when the task query/context matches it. Canon and current owner sources remain
higher authority than every creative resource.

Expose style projection management in the admin creative-resource catalog. Keep
the project Style screen as the editor for authoritative `writing-profile`
Markdown. An admin archive is a projection-level availability override: an
unchanged source stays archived, while a newly edited source revision can project
it as active again. The authoring flow shows the available routed-resource
inventory and links to the relevant management surfaces, but does not make
resource selection a new runtime stage.

Internal `novelos.syncId` metadata remains transport-owned. The chapter editor
must display the record identifier read-only and remove that field from editable
Markdown before dirty comparison or save.

## Alternatives considered

### Keep style as a skill category

Rejected because style selection, source ownership and usage attribution need a
stable contract independent from executable skill orchestration.

### Create one table and workflow for every scene-resource family

Rejected because description packs share the same lifecycle and retrieval needs
as other style resources. Separate tables would multiply management and telemetry
paths without adding authority.

### Reuse the free-form idea `Scope` text

Rejected because author prose is intentionally open-ended and cannot be used as a
closed routing predicate without fragile string inference.

### Load the full creative library for every writing task

Rejected because it dilutes higher-authority evidence, increases prompt size and
makes accidental motif/style repetition more likely.

## Consequences

- Migration `048_story_style_library_and_idea_scopes.sql` must run before the
  server version that selects `story_styles` or `creative_scope` is deployed.
- Resource sync can rebuild the style projection from global scene-description
  references and project writing profiles.
- API and admin clients gain a separate `STYLE` resource type and style inventory.
- Usage telemetry can distinguish a loaded style or scene pack from a routed
  skill, idea or motif.
- Adding a new creative-resource family should first test whether it is a subtype
  of this projection instead of introducing another pipeline or table.
