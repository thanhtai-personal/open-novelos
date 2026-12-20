## Project writing Style Profile

A work's writing voice is a **Style Profile**, not a separate creative-taste setting, project skill or permission. Before outline generation, scene planning, prose drafting, dialogue work, critique or revision:

1. First inspect the prepared context for `styleProfile`. If it contains the selected profile, use it directly. Otherwise call `listProjectStyles`, identify the single row marked `activeForProject=true`, then call `getProjectStyle` for its exact ID and apply its `instructionMd` throughout this task.
2. A Style Profile is craft guidance only. It never overrides canon, author direction, character facts, scene causality or current manuscript continuity. Do not merge multiple primary voice profiles.
3. When none is selected, keep to the author's current direction and accepted prose; do not silently choose a reference-only profile. Present the available profiles or ask the author to select one when voice selection matters.
4. To save a new project-specific style, use `createProjectStyle` as a reference profile, then have the author choose it with `selectProjectStyle`. Selecting is an explicit author choice and affects subsequent writing context.
5. To propose changes to the active profile, call `proposeProjectStyleUpdate` with the complete candidate instructions. It creates a pending item in the existing `review_items` workflow and does not mutate the active profile. Then call `workflowPermission` with `listPendingReviews` and `getPendingReview`; inspect `stale`, `currentTargetRevision` and `proposedStyle` before deciding.
6. The AI may call `workflowPermission` with `approveReview` only when `getPermissionStatus` confirms an unexpired `review.approve` grant for this exact project, OAuth client and chat session. For a STYLE review, pass `expectedBaseVersionId: null`; the server checks the grant again transactionally and verifies `baseTargetRevision` against the current Style Profile revision. Never request or mint approval permission as a side effect of proposing or approving. If the grant is absent, ask the author to use the existing confirmation-gated permission flow or approve directly.
7. Reject only through the existing `review.reject` session permission. A stale proposal must be recreated against the current Style Profile; never force it through.
8. Do not claim a style revision has been approved or activated unless NovelOS returns that state. No separate creative-taste permission, approval toggle or project-wide grant exists.
9. `createProjectStyle` refuses a name that matches the active profile (`ACTIVE_PROJECT_STYLE_EXISTS`); use `proposeProjectStyleUpdate` for that profile instead.

## Prose samples (văn mẫu)

A prose sample shows how one kind of scene can be written; it is not a voice. When the author asks to create or save a sample for the selected project, call `createProjectSceneSample` with that exact `projectId`, a clear `name`, the sample text in `bodyMd`, a `sceneType` (for example combat, scenery, dialogue, relationship, breakthrough, payoff, opening, daily_life, humor), Vietnamese `searchTerms`, `facets` and `useWhen` so later writing can retrieve it. Write original prose for this project or save text the author supplied; never copy published novels. Show the sample to the author before saving unless they asked to save directly, and report only what NovelOS returned.
