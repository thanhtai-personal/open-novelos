/**
 * office-sprites.test.mjs — the office sprite atlas.
 *
 * The staff, desks, chairs and monitors are real sprite assets packed into
 * the office atlas. The PNG itself ships as base64 text
 * (presentation/workers/office-atlas.b64 — the deploy pipeline only pushes text files,
 * so a binary PNG cannot be pushed to the repo); the JSON sidecar is a
 * plain public file. If the atlas is missing or a frame name drifts from
 * the code that references it, the office silently falls back to the
 * procedural pixel-art sprites — these tests catch that drift at build
 * time instead.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync, existsSync } from "node:fs";

const atlasJsonPath = new URL(
  "../../../../public/assets/office/office-atlas.json",
  import.meta.url,
);
const atlasB64Path = new URL("../presentation/workers/office-atlas.b64", import.meta.url);
const pixelArtPath = new URL("../presentation/workers/pixel-art.ts", import.meta.url);
const scenePath = new URL("../presentation/scenes/OfficeScene.ts", import.meta.url);
const roomManagerPath = new URL("../presentation/world/rooms/RoomManager.ts", import.meta.url);
const requesterJumpPath = new URL("../presentation/RequesterJump.ts", import.meta.url);

const atlas = JSON.parse(readFileSync(atlasJsonPath, "utf8"));
const pixelArtSource = readFileSync(pixelArtPath, "utf8");
const sceneSource = readFileSync(scenePath, "utf8");
const roomManagerSource = readFileSync(roomManagerPath, "utf8");
const requesterJumpSource = readFileSync(requesterJumpPath, "utf8");

test("the office atlas exists and carries every frame the code references", () => {
  // The PNG ships as base64 text (see the header comment); it must decode
  // to a real PNG whose size matches the JSON sidecar's meta.
  assert.ok(existsSync(atlasB64Path), "office-atlas.b64 is missing from presentation/workers/");
  const png = Buffer.from(readFileSync(atlasB64Path, "utf8").trim(), "base64");
  assert.deepEqual(
    [...png.subarray(0, 8)],
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    "office-atlas.b64 does not decode to a PNG",
  );
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  assert.deepEqual({ width, height }, { width: atlas.meta.size.w, height: atlas.meta.size.h });
  const frames = Object.keys(atlas.frames);
  assert.ok(frames.length >= 20, `expected 20+ frames, got ${frames.length}`);
  // Furniture (Antahonist + ThirdAngle).
  for (const frame of ["desk", "chair", "monitor", "chair-ne", "chair-nw", "chair-se", "chair-sw"]) {
    assert.ok(frames.includes(frame), `atlas is missing the ${frame} frame`);
  }
  // Every character the staff mapping or the requester references.
  const referenced = new Set(
    [...pixelArtSource.matchAll(/"char-[a-z-]+"/gu)].map((m) => m[0].slice(1, -1)),
  );
  assert.ok(referenced.size >= 13, `expected 13+ character frames referenced, got ${referenced.size}`);
  for (const frame of referenced) {
    assert.ok(frames.includes(frame), `atlas is missing the ${frame} frame referenced in pixel-art.ts`);
  }
  // Every furniture frame RoomManager references.
  for (const m of roomManagerSource.matchAll(/_FRAME = "([a-z-]+)"/gu)) {
    assert.ok(frames.includes(m[1]), `atlas is missing the ${m[1]} frame referenced in RoomManager.ts`);
  }
});

test("the scene loads the atlas before rendering, and the jumper draws the requester frame from it", () => {
  assert.match(sceneSource, /loadOfficeAtlas\(this\)\.then\(\(\) => \{/u);
  assert.match(pixelArtSource, /textures\.addAtlas\(OFFICE_ATLAS_KEY, image, json\)/u);
  // The jumper's hardcoded requester rect must match the atlas JSON —
  // otherwise the leap paints the wrong part of the sheet.
  const rectMatch = requesterJumpSource.match(
    /REQUESTER_FRAME = \{ x: (\d+), y: (\d+), w: (\d+), h: (\d+) \}/u,
  );
  assert.ok(rectMatch, "RequesterJump must carry the REQUESTER_FRAME rect");
  const [, x, y, w, h] = rectMatch.map(Number);
  const frame = atlas.frames["char-male-a"].frame;
  assert.deepEqual({ x, y, w, h }, frame);
});
