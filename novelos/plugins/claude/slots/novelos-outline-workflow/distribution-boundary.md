## Distribution boundary

**Claude Code plugin adapter only.** For outline craft, load the active GLOBAL `novelos-outline-engineering` and `novelos-living-outline-generation` skills through `getStorySkill`; for graph changes load the three GLOBAL `novelos-graph-*` capabilities. This adapter guides Claude through `prepareStoryContext`, `prepareOutlineContext`, `getStorySkill`, `validateOutlineCandidate`, and `createOutlineProposal` on the NovelOS MCP server. It is not a globally retrievable craft skill.

