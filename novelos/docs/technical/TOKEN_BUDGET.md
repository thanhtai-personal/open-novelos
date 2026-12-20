# Author MCP token budget

Budget for what an MCP client loads before and around story content, enforced
by `server/src/modules/author-mcp/author-mcp-token-budget.spec.ts`.

## How sizes are measured

- Tokens are estimated as UTF-8 bytes / 4.
- `tools/list` size is the UTF-8 byte length of the JSON-serialized tool
  list returned to the client (names, descriptions, input/output schemas,
  annotations and metadata included).
- Thresholds are the measured post-optimization sizes plus roughly 10%
  headroom. Raise a threshold only with a recorded reason in this file and
  in the spec comment next to the constant.

## Thresholds

| Surface | Cap (bytes) |
| --- | ---: |
| Full toolset `tools/list` | 225,000 |
| Core toolset `tools/list` (`CORE_TOOLS_LIST_MAX_BYTES`) | 112,500 |
| Server instructions | 5,420 |
| `getStoryProgress` tool entry | 1,320 |
| `listStoryChapters` tool entry | 1,800 |
| `searchStoryKnowledge` tool entry | 2,030 |
| `searchStoryGraph` tool entry | 3,210 |
| `getOutlineTree` tool entry | 3,220 |
| `createChapterDraft` tool entry | 7,980 |
| `createOutlineProposal` tool entry | 13,680 |

Set `NOVELOS_TOKEN_BUDGET_REPORT=1` when running the spec to print the
measured tool count, `tools/list` bytes, instructions bytes and per-tool
sizes.

## Core toolset

The opt-in `core` toolset defers most tools behind gateway capabilities,
but permission, destructive and app-only tools are always listed: hosts
must see their annotations and app visibility to ask for confirmation and
to render app-only entrypoints. Those tools must not be deferred to fit
the budget.

### Recorded raise: 98,500 → 112,500 bytes

The core `tools/list` measured 102,122 bytes, above the previous 98,500
cap, after four new always-listed tools were added. Because destructive
and app-only tools cannot be deferred (see above), the cap was raised to
112,500 bytes — the measured size plus roughly 10% headroom — instead of
hiding those tools from core clients.
