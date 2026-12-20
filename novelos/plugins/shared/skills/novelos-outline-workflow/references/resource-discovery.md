# Outline resource discovery

Read when searching canon, characters, motifs or ideas for an outline level.

## Targeted resource discovery

Use `searchStoryKnowledge(types=['CANON'|'OUTLINE'|'CHARACTER'])` and `searchStoryGraph` with a narrow query/kind to locate existing owners or graph nodes before loading exact sources. Search skills, motifs and ideas with their dedicated search tools; do not scan `listSkills`, `listMotifs`, `listIdeas` to find a name. Keep mandatory graphReadPlan owner reads, version guards, and author review unchanged. Graph `GRAPH_NOT_SYNCHRONIZED` means the active snapshot is missing, not that an owner cannot exist.

Use `list*` only for an author-requested inventory, respecting `pagination.hasNext`. Resource lists use `payload.page/pageSize`; chapter lists use `query.page/pageSize`. A resource absent from one page is not proven absent. Read only exact returned IDs needed for the proposal.

## Independent discovery per level

**Source discovery is independent at each semantic level:** For L(n+1), `refinesFrom` must identify the exact approved L(n) parent, but the child's `outlineUnits[].references[]` is **not restricted to the parent's references**. Parent links are a prioritized starting read, not a closed catalog. As child arcs introduce concrete events, participants, powers, places, factions and consequences, deliberately search and read additional CURRENT canon and other NovelOS resources (characters, motifs, ideas, skills) relevant to those new details; link only those actually used in the child. Do not blindly inherit all parent references, and do not assume every newly found owner must first be attached to L(n). When reviewing L1, assess only L1-level claims/locks and real applied resources—**do not mark L1 incomplete just because L2 will need richer source links**. Keep narrowly scoped retrieval, source authority, review and graph verification unchanged.
