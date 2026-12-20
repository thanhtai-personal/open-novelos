import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_LANDING_AUDIO_VOLUME,
  clampLandingAudioVolume,
  normalizeLandingMusicUrl,
} from "./landing-audio-policy.mjs";

test("landing music defaults to a quiet volume", () => {
  assert.equal(DEFAULT_LANDING_AUDIO_VOLUME, 0.12);
  assert.equal(clampLandingAudioVolume(undefined), 0.12);
});

test("landing music volume stays within the user-facing range", () => {
  assert.equal(clampLandingAudioVolume(-1), 0);
  assert.equal(clampLandingAudioVolume(0.22), 0.22);
  assert.equal(clampLandingAudioVolume(1), 1);
  assert.equal(clampLandingAudioVolume(2), 1);
});

test("landing music only accepts secure remote URLs", () => {
  assert.equal(
    normalizeLandingMusicUrl(" https://cdn.example.com/immortal.mp3 "),
    "https://cdn.example.com/immortal.mp3",
  );
  assert.equal(normalizeLandingMusicUrl(""), null);
  assert.equal(normalizeLandingMusicUrl("http://cdn.example.com/a.mp3"), null);
  assert.equal(normalizeLandingMusicUrl("javascript:alert(1)"), null);
});
