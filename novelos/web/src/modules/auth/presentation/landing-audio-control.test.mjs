import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(
  new URL("./components/LandingAudioControl.tsx", import.meta.url),
  "utf8",
);

test("landing header exposes an accessible audio toggle and hover volume control", () => {
  assert.match(source, /LandingAudioControl/u);
  assert.match(source, /aria-pressed/u);
  assert.match(source, /type="range"/u);
  assert.match(source, /onChange=.*setVolume/u);
});
