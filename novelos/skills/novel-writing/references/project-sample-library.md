# Project Prose Sample Library

## Purpose

Use this reference when a project has a writing-profile sample library, approved prose examples, gold scene examples, or bad-to-good contrasts. It explains how to learn craft from project material without confusing a sample with the active narrator voice, canon, or permission to reuse its wording.

## Keep the resource types separate

A project may contain several different kinds of writing material:

- **Selected project Style Profile:** the author's chosen primary voice for the current work. This guides diction, cadence, narrator distance, emotional range and other voice decisions.
- **Gold prose or scene sample:** a reference example showing a successful passage, scene technique, choreography, reveal order, emotional beat or description pattern.
- **Bad-to-good contrast:** a failed passage, why it failed, and an author-accepted correction. Use the contrast to understand the specific lesson, not to generalize one correction into a universal ban.
- **Scene-description or visual-derived sample:** a literary treatment of a visual or other source, sometimes with craft extrapolation. It demonstrates a scene mechanism; it does not establish project events or canon.
- **External style or novel study:** comparative research, not an additional project voice and not an instruction to imitate distinctive expression.

The selected Style Profile remains the primary project voice. A sample library is supporting craft evidence, not a second or competing voice profile.

## Retrieval workflow

1. Prepare the exact project writing context first. Use the references already returned in the prepared context when they are relevant.
2. Inspect the reference type. Use project scene samples classified as SCENE_DESCRIPTION for scene-specific technique; do not treat them as STYLE_PROFILE.
3. Select only the most relevant one to three examples by scene type, search terms, facets and use case. Examples may be retrieved for scenery, dialogue, combat, breakthrough, relationship, revelation, progression or other scene needs.
4. Read the selected sample body and its metadata. Distinguish what the source visibly demonstrates from the literary extrapolation added to make a complete scene.
5. Extract a small number of transferable techniques: spatial orientation, action-reaction chain, reveal order, sensory anchors, dialogue rhythm, emotional subtext, payoff placement or aftermath.
6. Draft an original scene using the current project's canon, POV, characters, selected Style Profile and author direction.
7. Compare the final prose against the sample only for the selected techniques. Do not copy recognizable phrases, sentence sequences, character settings, plot events or source-world facts.

The reference retrieval layer labels library results as reference-only and instructs the model to transform, combine or discard them rather than reproduce long passages verbatim. Preserve that boundary.

## Adding a sample

When the author asks for a new sample for the current project, draft original prose for one scene type, using the project's canon, characters and selected Style Profile, or take text the author supplied. Save it through NovelOS (`createProjectSceneSample` in Author MCP) as a `SCENE_DESCRIPTION` with a scene type, Vietnamese search terms, facets and use cases, so retrieval can match it to future scenes. Prefer scene types the library lacks (dialogue, daily life, humor, relationship, payoff, opening) over adding more of a type already well covered. A saved sample is craft reference only; it never becomes the primary voice or canon.

## What to learn from a sample

Ask a precise question before reading:

- **Scenery:** How does the sample reveal scale through a person's viewpoint? How do terrain, architecture and signs of habitation work together?
- **Combat:** Can the reader track location, intent, action, counterplay and changed advantage?
- **Dialogue:** What does each speaker want? What does a pause, gesture or withheld answer change?
- **Relationship:** Which repeated behavior or costly choice makes trust believable?
- **Breakthrough / progression:** What changes inside the character, and how does the outer world show evidence of that change?
- **Mystery / reveal:** Which clues are available before the answer, and in what order does the reader reinterpret them?
- **Payoff:** What expectation was prepared, what event satisfies it, and what remains afterward?

Do not read an entire corpus when one scene sample can answer the craft question. Do not choose samples only because their titles sound impressive.

## Quality and provenance

Treat source status and provenance carefully:

- An author-accepted manuscript excerpt is stronger evidence of the author's preferred execution than a starter illustration or a technique derived from visual media.
- A gold label can include both accepted prose and curated demonstrations. Check each sample's own provenance before calling it author-approved.
- Bad examples are evidence of what failed in one context. Preserve the reason and the accepted replacement together.
- A visual-derived sample can include reasonable additions such as connective motion, sound, tactical intent or aftermath. Those additions are craft extrapolation, not facts directly visible in the source and not story canon.
- Historical snapshots, exported documents and old project files may be stale. Confirm the current project owner and source path before using project preferences as current authority.

When an exported snapshot is the only available source, label its date and limitations. Do not silently promote it into the current Cloud library.

## Project-specific safeguards

- Use only samples belonging to the active project. Never mix a different author's private sample corpus into another project.
- A project sample may use legacy names, places, powers or fictional settings. Borrow only the technique unless the current project's owner explicitly establishes otherwise.
- Do not activate a sample as a narrator voice. Use selectProjectStyle only for an explicit author choice of a STYLE_PROFILE.
- If no sample matches, continue from the selected voice and current manuscript. Do not force an unrelated sample into the scene.
- Human authors may quote or reuse their own material at their discretion. The AI should not reproduce long sample passages as a shortcut to style matching.

## Review questions

After writing, ask:

1. Did the sample solve the same craft problem as the current scene?
2. Which exact technique was transferred?
3. Did the new prose remain original and consistent with the current project?
4. Did the sample accidentally introduce an outdated character, world fact, genre assumption or voice?
5. Would the scene still work if the reader had never seen the reference sample?

A good use of a sample improves the scene while making the reference itself unnecessary to the reader.
