import assert from "node:assert/strict";
import test from "node:test";
import { mergeDashboardCharacters } from "./dashboard-characters.mjs";

const sourceSections = [
  { category: "character", path: "characters/a.md", heading: "# A", startLine: 1 },
  { category: "character", path: "characters/b.md", heading: "# B", startLine: 1 },
  { category: "character", path: "characters/c.md", heading: "# C", startLine: 1 },
  { category: "character", path: "characters/d.md", heading: "# D", startLine: 1 },
];

test("fresh derived state enriches synced characters without hiding unsynced source profiles", () => {
  const storedCharacters = [
    {
      id: "a-state",
      name: "A",
      cultivation: "Luyện Khí",
      location: "Thiên Nam",
      derivedFrom: ["characters/a.md"],
      stale: false,
    },
    {
      id: "b-state",
      name: "B",
      cultivation: "Trúc Cơ",
      location: "Đại Việt",
      derivedFrom: ["characters/b.md"],
      stale: false,
    },
  ];

  const rows = mergeDashboardCharacters({
    sourceSections,
    storedCharacters,
    derivedStale: false,
  });

  assert.equal(rows.length, 4);
  assert.deepEqual(rows.map((row) => row.name), ["A", "B", "C", "D"]);
  assert.equal(rows[0].cultivation, "Luyện Khí");
  assert.equal(rows[1].cultivation, "Trúc Cơ");
  assert.equal(rows[2].stale, true);
  assert.equal(rows[3].stale, true);
});

test("stale derived state is ignored but all source profiles remain visible", () => {
  const rows = mergeDashboardCharacters({
    sourceSections,
    storedCharacters: [{
      id: "a-state",
      name: "A",
      cultivation: "Sai do stale",
      derivedFrom: ["characters/a.md"],
    }],
    derivedStale: true,
  });

  assert.equal(rows.length, 4);
  assert.equal(rows[0].name, "A");
  assert.equal(rows[0].cultivation, null);
  assert.equal(rows[0].stale, true);
});

test("derived-only characters are preserved after source profiles", () => {
  const rows = mergeDashboardCharacters({
    sourceSections: sourceSections.slice(0, 1),
    storedCharacters: [
      {
        id: "a-state",
        name: "A",
        cultivation: "Luyện Khí",
        derivedFrom: ["characters/a.md"],
      },
      {
        id: "prose-only",
        name: "Nhân vật vừa xuất hiện",
        cultivation: "Chưa xác định",
        derivedFrom: ["manuscript/ready/chapter-0001.md"],
      },
    ],
    derivedStale: false,
  });

  assert.equal(rows.length, 2);
  assert.deepEqual(rows.map((row) => row.name), ["A", "Nhân vật vừa xuất hiện"]);
});
