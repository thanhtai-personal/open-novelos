/**
 * RequesterJump — the button-to-gate leap.
 *
 * When the visitor clicks a request button on the landing showcase, the
 * requester (the spotlight requester) leaps from the button into the
 * canvas and lands at the main gate; only then does the run spawn and the
 * in-game requester take over at the gate. The jumper is a DOM overlay
 * painted with the same Kenney character as the in-game sprite (drawn
 * from the office atlas PNG), so the two are visibly the same character.
 *
 * The leap is deliberately BIG and slow (2x sprite, 1.1s) with a gold
 * trail and a landing pulse: at 3x and 750ms, a real-browser review
 * could not see the effect at all.
 *
 * Pure DOM + rAF; no Phaser involved. Reduced motion skips the leap and
 * spawns immediately.
 */
import {
  OFFICE_ATLAS_PNG_DATA_URL,
  SPRITE_H,
  SPRITE_W,
  paintWorkerSprite,
} from "../workers/pixel-art";

export interface JumpPoint {
  x: number;
  y: number;
}

export const JUMP_DURATION_MS = 1100;
const JUMP_HEIGHT_PX = 90;
/** The requester's frame in the office atlas (char-male-a; keep in sync with office-atlas.json). */
const REQUESTER_FRAME = { x: 46, y: 66, w: 40, h: 46 };
const JUMPER_W = REQUESTER_FRAME.w * 2;
const JUMPER_H = REQUESTER_FRAME.h * 2;
/** A gold trail dot every ~70ms; each fades out over 450ms. */
const TRAIL_EVERY_MS = 70;
const TRAIL_FADE_MS = 450;

/** Cached atlas image for the jumper; loaded lazily on the first leap. */
let atlasImage: HTMLImageElement | null = null;
let atlasImageFailed = false;

function loadAtlasImage(): void {
  if (atlasImage || atlasImageFailed || typeof Image === "undefined") return;
  const img = new Image();
  img.onload = () => {
    atlasImage = img;
  };
  img.onerror = () => {
    atlasImageFailed = true;
  };
  img.src = OFFICE_ATLAS_PNG_DATA_URL;
}

/**
 * Position along the leap at progress t (0..1): a straight line plus a
 * parabolic hop. Pure, so it is unit-testable without a DOM.
 */
export function jumpPosition(
  t: number,
  from: JumpPoint,
  to: JumpPoint,
  height: number,
): JumpPoint {
  const clamped = Math.min(1, Math.max(0, t));
  return {
    x: from.x + (to.x - from.x) * clamped,
    y: from.y + (to.y - from.y) * clamped - height * Math.sin(Math.PI * clamped),
  };
}

export interface PlayRequesterJumpOptions {
  /** Viewport coords of the button the leap starts from (its center). */
  from: JumpPoint;
  /** Viewport coords of the gate the leap lands on (feet position). */
  to: JumpPoint;
  /** Called when the jumper lands (the run spawns then). */
  onLand: () => void;
  reducedMotion?: boolean;
}

/**
 * Play one leap. Returns a cancel function (removes the overlay; onLand
 * does not fire). Safe before the DOM exists (SSR): onLand fires
 * immediately.
 */
export function playRequesterJump(options: PlayRequesterJumpOptions): () => void {
  const { from, to, onLand } = options;
  if (
    options.reducedMotion ||
    typeof document === "undefined" ||
    typeof requestAnimationFrame === "undefined"
  ) {
    onLand();
    return () => {};
  }
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    onLand();
    return () => {};
  }
  // The jumper is the same Kenney character as the in-game requester.
  // On the very first leap the atlas image may not be loaded yet — paint
  // the procedural fallback then, and the atlas from the second leap on.
  // The display size follows the painted content (atlas 2x, fallback 4x).
  loadAtlasImage();
  let jumperW = JUMPER_W;
  let jumperH = JUMPER_H;
  if (atlasImage) {
    canvas.width = REQUESTER_FRAME.w;
    canvas.height = REQUESTER_FRAME.h;
    ctx.drawImage(
      atlasImage,
      REQUESTER_FRAME.x,
      REQUESTER_FRAME.y,
      REQUESTER_FRAME.w,
      REQUESTER_FRAME.h,
      0,
      0,
      REQUESTER_FRAME.w,
      REQUESTER_FRAME.h,
    );
  } else {
    canvas.width = SPRITE_W;
    canvas.height = SPRITE_H;
    jumperW = SPRITE_W * 4;
    jumperH = SPRITE_H * 4;
    paintWorkerSprite(ctx, "requester", "standing", true);
  }
  canvas.style.display = "block";
  canvas.style.width = `${jumperW}px`;
  canvas.style.height = `${jumperH}px`;
  canvas.style.imageRendering = "pixelated";
  canvas.style.transformOrigin = "50% 100%";

  const shadow = document.createElement("div");
  shadow.style.position = "absolute";
  shadow.style.left = "50%";
  shadow.style.bottom = "-4px";
  shadow.style.width = "48px";
  shadow.style.height = "12px";
  shadow.style.marginLeft = "-24px";
  shadow.style.borderRadius = "50%";
  shadow.style.background = "rgba(0, 0, 0, 0.32)";

  // Gold trail dots and the landing pulse are separate fixed overlays so
  // they keep fading after the jumper itself is removed.
  const trail: HTMLDivElement[] = [];
  const addTrailDot = (x: number, y: number): void => {
    const dot = document.createElement("div");
    dot.style.position = "fixed";
    dot.style.left = `${x - 5}px`;
    dot.style.top = `${y - 5}px`;
    dot.style.width = "10px";
    dot.style.height = "10px";
    dot.style.borderRadius = "50%";
    dot.style.background = "radial-gradient(circle, #ffd95e 0%, rgba(236, 192, 121, 0.4) 70%)";
    dot.style.pointerEvents = "none";
    dot.style.zIndex = "59";
    dot.style.opacity = "0.9";
    dot.style.transition = `opacity ${TRAIL_FADE_MS}ms ease-out`;
    document.body.appendChild(dot);
    trail.push(dot);
    requestAnimationFrame(() => {
      dot.style.opacity = "0";
    });
    window.setTimeout(() => dot.remove(), TRAIL_FADE_MS + 50);
  };
  const addLandingPulse = (): void => {
    const ring = document.createElement("div");
    ring.style.position = "fixed";
    ring.style.left = `${to.x - 30}px`;
    ring.style.top = `${to.y - 30}px`;
    ring.style.width = "60px";
    ring.style.height = "60px";
    ring.style.borderRadius = "50%";
    ring.style.border = "2px solid rgba(255, 217, 94, 0.9)";
    ring.style.pointerEvents = "none";
    ring.style.zIndex = "59";
    ring.style.transform = "scale(0.5)";
    ring.style.opacity = "0.9";
    ring.style.transition = "transform 500ms ease-out, opacity 500ms ease-out";
    document.body.appendChild(ring);
    trail.push(ring);
    requestAnimationFrame(() => {
      ring.style.transform = "scale(1.7)";
      ring.style.opacity = "0";
    });
    window.setTimeout(() => ring.remove(), 550);
  };

  const wrapper = document.createElement("div");
  wrapper.style.position = "fixed";
  wrapper.style.left = "0";
  wrapper.style.top = "0";
  wrapper.style.width = `${jumperW}px`;
  wrapper.style.height = `${jumperH}px`;
  wrapper.style.pointerEvents = "none";
  wrapper.style.zIndex = "60";
  wrapper.style.willChange = "transform";
  wrapper.appendChild(shadow);
  wrapper.appendChild(canvas);
  // Place at the start point before appending, so there is no flash at 0,0.
  wrapper.style.transform = `translate(${from.x - jumperW / 2}px, ${from.y - jumperH}px)`;
  document.body.appendChild(wrapper);

  let raf = 0;
  let timeout = 0;
  let cancelled = false;
  let lastTrailAt = 0;
  const cleanup = (): void => {
    cancelAnimationFrame(raf);
    window.clearTimeout(timeout);
    wrapper.remove();
    for (const el of trail) el.remove();
  };
  const cancel = (): void => {
    if (cancelled) return;
    cancelled = true;
    cleanup();
  };
  const start = performance.now();
  const tick = (now: number): void => {
    if (cancelled) return;
    const t = Math.min(1, (now - start) / JUMP_DURATION_MS);
    const pos = jumpPosition(t, from, to, JUMP_HEIGHT_PX);
    wrapper.style.transform = `translate(${pos.x - jumperW / 2}px, ${pos.y - jumperH}px)`;
    // Gold trail: a dot every ~70ms along the arc.
    if (now - lastTrailAt >= TRAIL_EVERY_MS) {
      lastTrailAt = now;
      addTrailDot(pos.x, pos.y - jumperH / 2);
    }
    // The shadow stays on the ground line: it shrinks and fades at the hop's peak.
    const hop = Math.sin(Math.PI * t);
    shadow.style.transform = `scale(${(1 - 0.45 * hop).toFixed(3)})`;
    shadow.style.opacity = (0.32 - 0.18 * hop).toFixed(3);
    if (t < 1) {
      raf = requestAnimationFrame(tick);
      return;
    }
    // Land: a gold pulse at the gate, a quick squash, then hand over to
    // the in-game requester.
    addLandingPulse();
    canvas.style.transition = "transform 120ms ease-out";
    canvas.style.transform = "scaleY(0.82)";
    timeout = window.setTimeout(() => {
      if (cancelled) return;
      cleanup();
      onLand();
    }, 120);
  };
  raf = requestAnimationFrame(tick);
  return cancel;
}
