---
name: novelos-vietnamese-native-prose
description: LAST craft skill for Vietnamese prose; POLISH wording, punctuation, rhythm and forms of address without changing narrative semantics.
---

# NovelOS Vietnamese Native Prose v4 — VIETNAMESE_FINAL

## Runtime placement

This skill is hydrated ONLY at `VIETNAMESE_FINAL / POLISH` after Writer, Critic (optional), Reviser (if real issues) and Writing Eval; before runtime source-integrity check, worldDelta/nodeUsage/Delta and Settle. It is the **last content-mutating skill**. It does not run as a rewrite specialist inside Writer/Critic/Reviser. Writer still writes naturally in the selected output language and respects PROJECT voice.

## Authority and evidence

Author direction and CURRENT owner/canon, POV knowledge, chronology, character motivations, power hierarchy, resources, relationships, required outcome and PROJECT register outrank Vietnamese polish. Do not change them, add/erase events, rewrite dialogue intent, or infer a new scene. Choose at most two targeted micro-skills for the actual error: `novelos-vietnamese-addressing` for relationship-sensitive forms of address, `novelos-prose-rhythm-vi` for rhythm, `novelos-translationese-cleaner-vi` for translated phrasing, or `novelos-vietnamese-word-choice` for diction. Do NOT hydrate them all for every chapter.

## Mode: POLISH

Input: final pre-polish prose, selected source version and project voice/locked facts.
Output: complete prose or **the exact unchanged prose** if no material issue. No automatic second rewrite after this pass. Runtime must compare before/after, preserve identity/locked facts, produce inputHash/outputHash/changeSummary/changedSpans/semanticInvariantsChecked, and rollback suspicious semantic changes. Runtime check is conservative, not proof of full semantic equivalence.

Improve Vietnamese register, natural phrasing, punctuation, cadence, xưng hô and avoid word-for-word translation or empty Hán-Việt. Do not replace words mechanically or overcorrect author style. `mép vực` is geometry-sensitive: `bờ vực`, `vách vực`, `ven vực` mean different spatial relations; change only when physically correct.

After POLISH, runtime builds worldDelta, Character Projection, foreshadow evidence, nodeUsage from final prose. No later craft skill may mutate that prose. English output and author-skipped craft bypass this stage without changing text. SOURCE/permission/settlement guards are never bypassed by an optional craft skip.
