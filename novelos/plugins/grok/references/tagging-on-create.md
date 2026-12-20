# Tagging on create

Tag every new canon document, character entity or idea at creation so records group together for later use. Tags are a soft index for reasoning and search — never a hard filter that hides records from other stages.

## Procedure

1. Read the tag taxonomy first: the canon INDEX doc `canon/INDEX_TAG_CANON.md` ("INDEX TAG CANON — Chỉ mục phân loại canon Thiên đạo chi lộ", 11 dimensions, closed vocabulary). If that doc is not approved/available yet, use the dimension names in step 3 as the fallback and ask the author for the INDEX doc — never invent a value.
2. Decide which dimensions apply to this record. A record may carry several values on one dimension (join with `+`, e.g. `U1+U4`). A dimension that does not apply, or that cannot be determined from what you have read, is omitted — never send `—` or `[CHƯA XÁC MINH]` as a tag value. The one exception is the lock level: `khoa:CHUA-XAC-MINH` records a lock level assessed as unverified.
3. Pick values per dimension (closed vocabulary — see taxonomy doc):
   - `he` — system: Chân / Hư / Hỗn Nguyên (Tiên Chủng) / Thánh Đạo / several systems.
   - `band` + `stage` — cultivation band (T3 B0–B7) and the exact stage name(s) this record is about. Never hard-map a stage from one system to a stage of another (024B §9).
   - `nap` — when to read this record (band range, from the start, by story arc, or on a condition such as death/rebirth or the consciousness state).
   - `vung` — geography; `phe` — faction; `chang` — story arc (U1–U8) or `nen` (background for all arcs).
   - `loai` — document type (cultivation system, history, geography, faction, character, treasure, elixir, technique, event, rule/mechanism, timeline, router).
   - `khoa` — governing lock level ([KHÓA] / [ĐỀ XUẤT] / [DÂN GIAN] / [GIẢ THUYẾT] / [CHƯA XÁC MINH]); this is the lock level of the content, not the API approval status.
   - `era` — era (026C §4); `biet` — knowledge tier, i.e. who may know this (026C §5).
4. Attach the tags in the proposal metadata: pass them as the `tags` field — flat `dimension:value` strings (e.g. `chang:U1+U4`, `he:chan`) — on the canon document, entity or idea proposal. Never write tags into the document body. A revision that omits `tags` keeps the record's current tags; passing an empty list clears them.
5. If a dimension cannot be determined from what you have read, omit it — never guess a tag. A record with unverified dimensions is still usable (most canon records are partial); a wrongly guessed tag misleads every later search.

## Rules

- Tag at creation, not later: the author of a record knows its context best at the moment of writing.
- Search before tagging: check whether a sibling record (same faction, place or arc) already carries the tag you need, and reuse its exact value.
- Keep the tag list short: one value list per dimension, in the taxonomy's fixed dimension order.
- When a revision changes what a record is about (new faction, new arc, new lock level), update its tags in the same revision.
- When converting the canon tag table to flat tags, drop `[CHƯA XÁC MINH]` and `—` cells (no tag for that dimension).
