# Xianxia specialist skill provenance — 2026-10-13

## Scope / decision

This audit covers the first-party NovelOS `xianxia-world-system-design` and `xianxia-power-consistency` skills and the narrow edits to `outline-engineering`, `fiction-critic` and `genre-xianxia-vi`. We studied mechanisms only, **did not copy third-party skill text, named fictional entities, examples, templates or datasets**. Original prompts, checks and synthetic cases were written for NovelOS. No source enters project canon on retrieval.

| Research source (pinned Git revision) | Licensing evidence | Use / incorporation |
| --- | --- | --- |
| [liujunxibaba/xianxia-cultivation-agent-skills](https://github.com/liujunxibaba/xianxia-cultivation-agent-skills/tree/bb6de4fcbc190e5bd6c0727d909d67c4ba6095b4) | MIT `LICENSE` observed; GitHub metadata MIT | Concepts only: pressure-testing cultivation rules, power consistency categories; no copied text |
| [woanderingboy/novel-writing-pipeline](https://github.com/woanderingboy/novel-writing-pipeline/tree/624aa0cea1bde9f3657b5d5f3dec01f3f0842574) | MIT `LICENSE` observed; GitHub metadata MIT | Style-analysis ideas only; current NovelOS style fingerprint is reused; no external corpus or wording |
| [xindoo/sumeru](https://github.com/xindoo/sumeru/tree/334d8bc8d2ad6548a7c834a811f679378d7bf3bc) | No `LICENSE` observed at repository root; README assertion alone is not sufficient | Research **idea-only**, absolutely no text, data or code import |
| [XINGANLIU/web-novel-writing-skill](https://github.com/XINGANLIU/web-novel-writing-skill/tree/308ae728abf1c5526cfc533cde47904ff1f63584) | GitHub repository metadata identifies MIT; no license text imported | General serialized-fiction review concepts only |

## Authority / rights / implementation

- Contents of the new `SKILL.md`, `skill.index.json`, references and test cases are **first-party NovelOS authoring**. There is **no third-party code or data redistribution** and therefore no required imported third-party license notice for this change.
- If any future implementation copies nontrivial upstream material, first verify the exact revision and license, retain all required attribution/notice files and update this manifest and `THIRD_PARTY_NOTICES.md`; otherwise keep research-only.
- Do not sample copyrighted novel text into a style fingerprint or present an external project's example world as NovelOS canon.
- `author instruction > project canon/source owner > project style/voice > NovelOS system craft > outside sources`.
- Neither skill may edit canon, chapter state, `nodeUsage`, approval, Delta, Settle or graph reconciliation. Any future behavior change requires ADR-009/010 and runtime tests.
