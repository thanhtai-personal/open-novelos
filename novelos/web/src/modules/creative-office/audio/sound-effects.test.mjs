/**
 * Sound effects tests (node --test).
 *
 * The event -> sound mapping is pure and runs in node; the manager must
 * no-op safely without a browser AudioContext or localStorage.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { WORKFLOW_EVENT } from "../domain/workflow-types.mjs";
import {
  SOUND_STORAGE_KEY,
  createSoundManager,
  soundForEvent,
} from "../presentation/audio/sound-effects.ts";

test("soundForEvent maps every workflow event to its gamified sound", () => {
  const expected = {
    [WORKFLOW_EVENT.STEP_STARTED]: "start",
    [WORKFLOW_EVENT.STEP_COMPLETED]: "complete",
    [WORKFLOW_EVENT.STEP_SKIPPED]: "skip",
    [WORKFLOW_EVENT.STEP_BLOCKED]: "blocked",
    [WORKFLOW_EVENT.STEP_FAILED]: "blocked",
    [WORKFLOW_EVENT.AUTHOR_REVIEW_REQUIRED]: "gate",
    [WORKFLOW_EVENT.WORKFLOW_COMPLETED]: "fanfare",
    [WORKFLOW_EVENT.ARTIFACT_SAVED]: "save",
    [WORKFLOW_EVENT.WORKFLOW_CREATED]: null,
    [WORKFLOW_EVENT.STEP_READY]: null,
    [WORKFLOW_EVENT.AUTHOR_DECISION_RECEIVED]: null,
  };
  // Every event type has an explicit expectation — no silent gaps.
  assert.deepEqual(
    Object.keys(expected).sort(),
    Object.values(WORKFLOW_EVENT).sort(),
  );
  for (const [eventType, sound] of Object.entries(expected)) {
    assert.equal(soundForEvent(eventType), sound, eventType);
  }
});

test("soundForEvent returns null for unknown events", () => {
  assert.equal(soundForEvent("NOT_A_REAL_EVENT"), null);
  assert.equal(soundForEvent(""), null);
});

test("sound preference defaults to off and uses the documented storage key", () => {
  assert.equal(SOUND_STORAGE_KEY, "novelos-office-sound");
  assert.equal(createSoundManager().isEnabled(), false);
});

test("the manager no-ops safely without a browser AudioContext", () => {
  const manager = createSoundManager();
  assert.doesNotThrow(() => manager.play("start"));
  assert.doesNotThrow(() => manager.play("complete"));
  assert.doesNotThrow(() => manager.play("skip"));
  assert.doesNotThrow(() => manager.play("blocked"));
  assert.doesNotThrow(() => manager.play("gate"));
  assert.doesNotThrow(() => manager.play("fanfare"));
  assert.doesNotThrow(() => manager.play("save"));
  // Enabling without audio still works (in-memory preference, no crash).
  assert.doesNotThrow(() => manager.setEnabled(true));
  assert.equal(manager.isEnabled(), true);
  assert.doesNotThrow(() => manager.play("fanfare"));
  assert.doesNotThrow(() => manager.setEnabled(false));
  assert.equal(manager.isEnabled(), false);
});
