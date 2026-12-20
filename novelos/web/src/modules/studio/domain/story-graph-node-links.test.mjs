import assert from "node:assert/strict";
import test from "node:test";
import { embedNodeLinks, projectNodeLinks } from "./story-graph-node-links.mjs";

const node = (id, kind, data = {}) => ({ id, kind, data });
const edge = (kind, from, to, scope) => ({ id: `${kind}:${from}:${to}`, kind, from, to, ...(scope ? { scope } : {}) });

test("outline and chapter relations live on nodes and visual edges come from node IDs", () => {
  const nodes = [
    node("O1", "outline"), node("O2", "outline"),
    node("C1", "chapter"), node("C2", "chapter"),
    node("CHAR", "character"), node("CANON", "canon"), node("MOTIF", "motif"),
  ];
  const embedded = embedNodeLinks(nodes, [
    edge("sequence_next", "O1", "O2", "outline"),
    edge("sequence_next", "C1", "C2", "chapter"),
    edge("outline_character_appears", "O1", "CHAR"),
    edge("outline_links_canon", "O1", "CANON"),
    edge("outline_uses_resource", "O1", "MOTIF"),
    edge("chapter_uses_canon", "C1", "CHAR"),
  ]);
  assert.deepEqual(embedded[0].data, {
    next: "O2", characters: ["CHAR"], canons: ["CANON"], motifs: ["MOTIF"], resources: [],
  });
  assert.equal(embedded[1].data.next, null);
  assert.deepEqual(embedded[2].data, {
    next: "C2", characters: ["CHAR"], canons: [], motifs: [], resources: [],
  });
  assert.equal(embedded[3].data.next, null);
  const projected = projectNodeLinks(embedded);
  assert.ok(projected.some((row) => row.kind === "sequence_next" && row.from === "O1" && row.to === "O2" && row.scope === "outline"));
  assert.ok(projected.some((row) => row.kind === "outline_character_appears" && row.from === "O1" && row.to === "CHAR"));
  assert.ok(projected.some((row) => row.kind === "chapter_uses_canon" && row.from === "C1" && row.to === "CHAR"));
});

test("an explicit empty node relation clears a legacy visual edge", () => {
  const nodes = embedNodeLinks([node("O1", "outline"), node("O2", "outline")],
    [edge("sequence_next", "O1", "O2", "outline")]);
  nodes[0].data.next = null;
  assert.equal(projectNodeLinks(nodes).some((row) => row.kind === "sequence_next"), false);
});

test("other relation kinds are stored as ID lists on their source nodes", () => {
  const nodes = embedNodeLinks([node("F", "foreshadow"), node("O", "outline")], [
    { ...edge("foreshadow_outline_placement", "F", "O", "outline"), role: "placement", context: true },
  ]);
  assert.deepEqual(Object.values(nodes[0].data.links), [["O"]]);
  assert.equal(projectNodeLinks(nodes)[0].context, true);
});
