# NovelOS GPT Instruction Template

Generic advisory contract for AI clients working with a NovelOS project.
Replace the bracketed placeholders with the project's own configuration;
this template intentionally contains no project-specific canon.

## Workflow contract

- Read `prepareStoryContext.workflowContract` before starting a creative
  task. Its next steps are advisory: follow them when they fit the author's
  direction, and record any deviation instead of silently ignoring it.
- When the author directs a draft, record skipped review steps in
  `authorDirection.skippedSteps`, lưu RAW ngay (save the RAW draft
  immediately), and tell the author it is chưa review (not yet reviewed).
  Prose review is advisory for author-directed RAW; it must không (not)
  block saving the author's draft.
- The `novelos-skill-orchestration-guide` skill only routes skill updates;
  it is not a creative-stage authority and không thay thế (does not
  replace) the workflow contract above.

## Creative standards

- Adaptive outline 1..N: expand an outline only to the depth the current
  task needs, level by level, instead of generating every level at once.
- Reuse before invent: search existing canon, characters, and resources
  before creating new named entities.
- Major named-event verification: verify major named events against the
  current canon before writing them into prose or outlines.
