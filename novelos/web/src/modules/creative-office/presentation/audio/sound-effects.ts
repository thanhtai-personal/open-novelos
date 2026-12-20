/**
 * Gamified sound effects for the Creative Office Simulator.
 *
 * All sounds are synthesized with the Web Audio API (oscillators + gain
 * envelopes) — no audio files or assets. The event -> sound mapping is pure
 * and node-testable; the manager guards every browser API so it no-ops
 * safely outside a browser (SSR, node --test).
 *
 * Sounds are decorative only: they never decide workflow state, and every
 * audio call is wrapped so a failure can never break the office.
 *
 * NOTE: this file uses only erasable TypeScript (no enums, namespaces or
 * parameter properties) so node --test can import it directly via type
 * stripping.
 */
import type { WorkflowEventType } from "../../domain/workflow-types.mjs";

/** localStorage key for the sound preference. Sounds are OFF by default. */
export const SOUND_STORAGE_KEY = "novelos-office-sound";

export type SoundName =
  | "start"
  | "complete"
  | "skip"
  | "blocked"
  | "gate"
  | "fanfare"
  | "save";

const EVENT_SOUND: Record<string, SoundName | null> = {
  STEP_STARTED: "start",
  STEP_COMPLETED: "complete",
  STEP_SKIPPED: "skip",
  STEP_BLOCKED: "blocked",
  STEP_FAILED: "blocked",
  AUTHOR_REVIEW_REQUIRED: "gate",
  WORKFLOW_COMPLETED: "fanfare",
  ARTIFACT_SAVED: "save",
  WORKFLOW_CREATED: null,
  STEP_READY: null,
  AUTHOR_DECISION_RECEIVED: null,
};

/**
 * Pure mapping from a workflow event to the sound it plays (null = silent).
 * `payload` is accepted for future per-event variation; it is not used yet.
 */
export function soundForEvent(
  eventType: WorkflowEventType | string,
  _payload?: unknown,
): SoundName | null {
  return EVENT_SOUND[eventType] ?? null;
}

type Note = {
  /** Frequency in Hz. */
  freq: number;
  /** Start offset in seconds from the sound's start. */
  at: number;
  /** Note length in seconds. */
  duration: number;
  type: OscillatorType;
  /** Per-note gain multiplier (0..1), scaled by the master gain. */
  gain: number;
};

/** Low master volume: pleasant, never startling. */
const MASTER_GAIN = 0.15;

const SOUND_SEQUENCES: Record<SoundName, Note[]> = {
  /** Soft blip when a step starts. */
  start: [{ freq: 660, at: 0, duration: 0.09, type: "sine", gain: 1 }],
  /** Two-note chime when a step completes. */
  complete: [
    { freq: 659.25, at: 0, duration: 0.1, type: "sine", gain: 1 },
    { freq: 880, at: 0.09, duration: 0.14, type: "sine", gain: 0.9 },
  ],
  /** Low blip when a step is skipped. */
  skip: [{ freq: 220, at: 0, duration: 0.08, type: "sine", gain: 0.8 }],
  /** Muted buzz for a blocked or failed step. */
  blocked: [{ freq: 140, at: 0, duration: 0.16, type: "triangle", gain: 0.7 }],
  /** Gentle bell (fundamental + harmonic) when the author gate opens. */
  gate: [
    { freq: 880, at: 0, duration: 0.3, type: "sine", gain: 0.9 },
    { freq: 1318.5, at: 0, duration: 0.22, type: "sine", gain: 0.4 },
  ],
  /** Three-note arpeggio when a workflow completes. */
  fanfare: [
    { freq: 523.25, at: 0, duration: 0.12, type: "triangle", gain: 1 },
    { freq: 659.25, at: 0.1, duration: 0.12, type: "triangle", gain: 1 },
    { freq: 783.99, at: 0.2, duration: 0.22, type: "triangle", gain: 1 },
  ],
  /** Soft tick when an artifact is saved. */
  save: [{ freq: 1200, at: 0, duration: 0.05, type: "sine", gain: 0.6 }],
};

export interface SoundManager {
  isEnabled(): boolean;
  /** Persists the preference; enabling resumes the AudioContext (call from a user gesture). */
  setEnabled(enabled: boolean): void;
  /** Plays a sound; no-ops when disabled or when audio is unavailable. */
  play(name: SoundName): void;
}

function readStoredEnabled(): boolean {
  try {
    if (typeof localStorage === "undefined") return false;
    return localStorage.getItem(SOUND_STORAGE_KEY) === "on";
  } catch {
    return false;
  }
}

export function createSoundManager(): SoundManager {
  let enabled = readStoredEnabled();
  let audioContext: AudioContext | null = null;

  function ensureContext(): AudioContext | null {
    if (audioContext) return audioContext;
    try {
      if (typeof window === "undefined") return null;
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      audioContext = new Ctor();
      return audioContext;
    } catch {
      return null;
    }
  }

  function resumeContext(): void {
    try {
      const ctx = ensureContext();
      if (ctx && ctx.state === "suspended") {
        void ctx.resume().catch(() => undefined);
      }
    } catch {
      // Ignore: sounds stay silent when audio cannot start.
    }
  }

  function play(name: SoundName): void {
    if (!enabled) return;
    try {
      const ctx = ensureContext();
      if (!ctx) return;
      if (ctx.state === "suspended") {
        void ctx.resume().catch(() => undefined);
      }
      const sequence = SOUND_SEQUENCES[name];
      if (!sequence) return;
      const now = ctx.currentTime;
      for (const note of sequence) {
        const startAt = now + note.at;
        const oscillator = ctx.createOscillator();
        const gainNode = ctx.createGain();
        oscillator.type = note.type;
        oscillator.frequency.setValueAtTime(note.freq, startAt);
        // Short attack + exponential decay: a soft envelope, no clicks.
        gainNode.gain.setValueAtTime(0.0001, startAt);
        gainNode.gain.exponentialRampToValueAtTime(
          MASTER_GAIN * note.gain,
          startAt + 0.012,
        );
        gainNode.gain.exponentialRampToValueAtTime(0.0001, startAt + note.duration);
        oscillator.connect(gainNode);
        gainNode.connect(ctx.destination);
        oscillator.start(startAt);
        oscillator.stop(startAt + note.duration + 0.05);
      }
    } catch {
      // Sounds are decorative: never let audio break the office.
    }
  }

  function setEnabled(next: boolean): void {
    enabled = next;
    try {
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(SOUND_STORAGE_KEY, next ? "on" : "off");
      }
    } catch {
      // Private mode / unavailable storage: keep the in-memory preference.
    }
    if (next) resumeContext();
  }

  function isEnabled(): boolean {
    return enabled;
  }

  return { isEnabled, setEnabled, play };
}
