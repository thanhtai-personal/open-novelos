import test from "node:test";
import assert from "node:assert/strict";
import {
  clampFloatingPosition,
  readFloatingPosition,
} from "./floating-position.mjs";

test("clamps a dragged button inside the viewport", () => {
  assert.deepEqual(
    clampFloatingPosition(
      { left: 900, top: -20 },
      { width: 1000, height: 700 },
      { width: 180, height: 48 },
      16,
    ),
    { left: 804, top: 16 },
  );
});

test("rejects malformed persisted positions", () => {
  const storage = {
    getItem() {
      return JSON.stringify({ left: "not-a-number", top: 20 });
    },
  };

  assert.equal(readFloatingPosition(storage, "novelos.help-assistant.position"), null);
});
