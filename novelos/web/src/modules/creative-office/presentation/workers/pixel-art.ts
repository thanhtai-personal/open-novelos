/**
 * pixel-art (spec §6.1, §7).
 *
 * Office character sprites. The characters are real sprite assets now,
 * not procedural pixels: the Kenney Mini Characters (CC0) packed into the
 * office atlas (`public/assets/office/office-atlas.png`, loaded in
 * OfficeScene.preload). One character per role for the requester, and one
 * per staff position (two different characters per room, so no room has
 * identical twins). Seated staff use the standing sprite scaled to seated
 * height — the desk in front of them hides the legs (the desk-occlusion
 * trick), so they read as seated.
 *
 * The old procedural 16x24 pixel-art generator is kept as a FALLBACK:
 * if the atlas failed to load (a missing file, a bad push), the office
 * still renders with the generated sprites instead of invisible staff.
 * `resolveWorkerSprite` picks the path; callers never branch.
 * The DOM jump-in effect (presentation/RequesterJump.ts) draws the same
 * Kenney requester from the atlas PNG, falling back to `paintWorkerSprite`.
 */
import { Phaser } from "../../infrastructure/phaser-runtime";
import type { WorkerRole } from "../../domain/workflow-types.mjs";
import officeAtlasPngBase64 from "./office-atlas.b64?raw";

/**
 * Shirt/robe color per role. Kept for the procedural fallback and for
 * labels/auras; the atlas sprites carry their own outfits.
 */
export const ROLE_COLORS: Readonly<Record<WorkerRole, number>> = Object.freeze({
  requester: 0x1f7a6d,
  coordinator: 0x82b9c4,
  librarian: 0xb3a0e2,
  researcher: 0x9d8bd1,
  architect: 0xc0a5ec,
  planner: 0xd4b477,
  writer: 0xe2b56d,
  critic: 0xe2a27b,
  reviser: 0x8fc29d,
  evaluator: 0x9cc7a7,
  continuity: 0x7fb98e,
});

export const ROLE_NAMES: Readonly<Record<WorkerRole, string>> = Object.freeze({
  requester: "Tín",
  coordinator: "An",
  librarian: "Lam",
  researcher: "Minh",
  architect: "Vy",
  planner: "Hạ",
  writer: "Kha",
  critic: "Nhi",
  reviser: "Quân",
  evaluator: "Bình",
  continuity: "Trúc",
});

/** The office sprite atlas (Phaser JSON Hash atlas). */
export const OFFICE_ATLAS_KEY = "office-atlas";
export const OFFICE_ATLAS_JSON_URL = "/assets/office/office-atlas.json";
/** The atlas PNG as a data URL, embedded at build time (see loadOfficeAtlas). */
export const OFFICE_ATLAS_PNG_DATA_URL = `data:image/png;base64,${officeAtlasPngBase64}`;

/**
 * Load the office sprite atlas into the scene's texture manager.
 *
 * Why embedded base64, not a plain PNG in public/? Two reasons. First,
 * the deploy pipeline (the MCP GitHub tools) only pushes text files, so a
 * binary PNG cannot be pushed to the repo at all — the base64 text file
 * (office-atlas.b64) is the shippable form. Second, Phaser's loader
 * fetches images via XHR and decodes them through a blob: object URL,
 * which the app's CSP blocked until `blob:` was added to img-src; a data
 * URL image loads directly with no XHR and no blob. The JSON sidecar
 * stays a plain public file (fetched, not loader-parsed).
 *
 * Resolves true when the atlas is ready, false when anything failed
 * (the office then renders with the procedural fallback sprites).
 */
export async function loadOfficeAtlas(scene: Phaser.Scene): Promise<boolean> {
  if (scene.textures.exists(OFFICE_ATLAS_KEY)) return true;
  try {
    const [image, json] = await Promise.all([
      loadImage(OFFICE_ATLAS_PNG_DATA_URL),
      fetch(OFFICE_ATLAS_JSON_URL).then((response) => {
        if (!response.ok) throw new Error(`atlas JSON ${response.status}`);
        return response.json();
      }),
    ]);
    scene.textures.addAtlas(OFFICE_ATLAS_KEY, image, json);
    return scene.textures.exists(OFFICE_ATLAS_KEY);
  } catch {
    return false;
  }
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("atlas image failed to load"));
    image.src = src;
  });
}

/** The requester (Tín) is Kenney's male-a: glasses, green shirt. */
export const REQUESTER_FRAME = "char-male-a";

/**
 * Which Kenney character staffs each staff position, in the order
 * getStaffTiles returns them (receptionist first for the hall, then the
 * four canteen staff). Two different characters per room; a character may
 * repeat in a far-apart room (14 human characters, 25 staff positions).
 */
export const STAFF_FRAMES: Readonly<Record<string, readonly string[]>> = Object.freeze({
  hall: ["char-female-b", "char-male-c", "char-female-a", "char-male-e", "char-female-d"],
  "02": ["char-female-a", "char-male-b"],
  "03": ["char-female-d", "char-male-e"],
  "04": ["char-worker", "char-female-c"],
  "05": ["char-male-d", "char-female-e"],
  "06": ["char-female-f", "char-male-g"],
  "07": ["char-male-f", "char-female-a"],
  "08": ["char-male-b", "char-female-c"],
  "09": ["char-female-d", "char-male-f"],
  "10": ["char-male-d", "char-female-e"],
  "12": ["char-female-f", "char-male-g"],
});

/** Visible height of a character sprite, in px. A seated figure is visibly shorter than a standing one. */
export const STANDING_HEIGHT = 48;
export const SEATED_HEIGHT = 40;

export const SPRITE_W = 16;
export const SPRITE_H = 24;
export const SPRITE_SCALE = 2;
/** Sprite y offset inside its container: feet at the container origin (origin 0.5, 1). */
export const SPRITE_BASE_Y = 0;

/** 16x24 pixel character. S = shirt (role color), H = hair, s = skin, E = eye, P = pants, B = shoes. */
const BODY_ROWS: readonly string[] = [
  "................",
  ".....HHHHH......",
  "....HHHHHHH.....",
  "....HsssssH.....",
  "....sssssss.....",
  "....sEs.sEs.....",
  "....sssssss.....",
  ".....SSSSS......",
  "...SSSSSSSSS....",
  "..SSSSSSSSSSS...",
  "..S.SSSSSSS.S...",
  "..S.SSSSSSS.S...",
  "..S.SSSSSSS.S...",
  "..S.SSSSSSS.S...",
  "...SSSSSSSSS....",
  "....SSSSSSS.....",
];

/**
 * The requester (Tín): same silhouette, but with a gold headband (G),
 * gold collar and hem, and a scroll (W, parchment with a gold tie) carried
 * in the right hand. G = gold trim, W = parchment scroll.
 */
const REQUESTER_BODY_ROWS: readonly string[] = [
  "................",
  ".....HHHHH......",
  "....HHHHHHH.....",
  "....HGGGGGH.....",
  "....sssssss.....",
  "....sEs.sEs.....",
  "....sssssss.....",
  ".....GGGGG......",
  "...SSSSSSSSS....",
  "..SSSSSSSSSSS...",
  "..S.SSSSSSS.SW..",
  "..S.SSSSSSS.SW..",
  "..S.SSSSSSS.SW..",
  "..S.SSSSSSS.SG..",
  "...SSSSSSSSS....",
  "....GGGGGGG.....",
];

const LEGS_STANDING: readonly string[] = [
  "....PPP.PPP.....",
  "....PPP.PPP.....",
  "....PPP.PPP.....",
  "....PPP.PPP.....",
  "....PPP.PPP.....",
  "....PPP.PPP.....",
  "....PPP.PPP.....",
  "...BBBB.BBBB....",
];

/**
 * Seated legs: thighs forward (a horizontal band under the robe), shins
 * down, shoes flat. The seated BODY is also compressed (see
 * SEATED_BODY_ROWS): a seated figure must be visibly SHORTER than a
 * standing one, or they read as standing on a platform. The head sits
 * 4 rows (8px) lower and the torso is 5 rows instead of 8; the feet keep
 * the same baseline, so the sitter's head ends well below the chair back.
 */
const LEGS_SEATED: readonly string[] = [
  "....PPPPPPPP....",
  "....PPPPPPPP....",
  "....PPP..PPP....",
  "....PPP..PPP....",
  "....PPP..PPP....",
  "....PPP..PPP....",
  "...BBBB..BBBB...",
  "...BBBB..BBBB...",
];

/**
 * The seated body: the same head and robe, but the head starts 4 rows
 * lower and the torso is compressed to 5 rows (a sitter's robe bunches
 * above the thighs). Rows 0-3 stay empty — the figure's visible height
 * is 20 rows (40px) against 24 (48px) standing.
 */
const SEATED_BODY_ROWS: readonly string[] = [
  "................",
  "................",
  "................",
  "................",
  ".....HHHHH......",
  "....HHHHHHH.....",
  "....HsssssH.....",
  "....sssssss.....",
  "....sEs.sEs.....",
  "....sssssss.....",
  ".....SSSSS......",
  "...SSSSSSSSS....",
  "..SSSSSSSSSSS...",
  "..S.SSSSSSS.S...",
  "..S.SSSSSSS.S...",
  "...SSSSSSSSS....",
];

/** The seated requester: same compression, gold headband, collar, hem, scroll. */
const SEATED_REQUESTER_BODY_ROWS: readonly string[] = [
  "................",
  "................",
  "................",
  "................",
  ".....HHHHH......",
  "....HHHHHHH.....",
  "....HGGGGGH.....",
  "....sssssss.....",
  "....sEs.sEs.....",
  "....sssssss.....",
  ".....GGGGG......",
  "...SSSSSSSSS....",
  "..SSSSSSSSSSS...",
  "..S.SSSSSSS.SW..",
  "..S.SSSSSSS.SW..",
  "....GGGGGGG.....",
];

export type WorkerPose = "standing" | "seated";

const PIXEL_COLORS: Readonly<Record<string, string>> = Object.freeze({
  H: "#4a3525",
  s: "#e9c7a3",
  E: "#1f2428",
  P: "#2e3842",
  B: "#1c2126",
  G: "#e8b93e",
  W: "#f5eeda",
});

function colorToCss(color: number): string {
  return `#${color.toString(16).padStart(6, "0")}`;
}

/** Lighten a color toward white (amount 0-1) for the bright variant. */
function lighten(color: number, amount: number): number {
  const mix = (channel: number): number => Math.round(channel + (255 - channel) * amount);
  return (
    (mix((color >> 16) & 0xff) << 16) |
    (mix((color >> 8) & 0xff) << 8) |
    mix(color & 0xff)
  );
}

/** Bright gold trim for the bright variant (the spotlight requester). */
const BRIGHT_GOLD = "#ffd95e";

export function workerTextureKey(role: WorkerRole, bright = false): string {
  return bright ? `office-worker-${role}-bright` : `office-worker-${role}`;
}

export function seatedTextureKey(role: WorkerRole, bright = false): string {
  return bright
    ? `office-worker-${role}-seated-bright`
    : `office-worker-${role}-seated`;
}

/**
 * Paint one character (body + legs for the pose) onto any 2D context —
 * a Phaser canvas texture or a plain DOM canvas. The procedural fallback
 * for what a character looks like when the atlas is unavailable.
 */
export function paintWorkerSprite(
  ctx: CanvasRenderingContext2D,
  role: WorkerRole,
  pose: WorkerPose,
  bright = false,
): void {
  const body =
    pose === "seated"
      ? role === "requester"
        ? SEATED_REQUESTER_BODY_ROWS
        : SEATED_BODY_ROWS
      : role === "requester"
        ? REQUESTER_BODY_ROWS
        : BODY_ROWS;
  const legs = pose === "seated" ? LEGS_SEATED : LEGS_STANDING;
  const rows = [...body, ...legs];
  const shirt = colorToCss(bright ? lighten(ROLE_COLORS[role], 0.35) : ROLE_COLORS[role]);
  for (let y = 0; y < rows.length; y += 1) {
    const row = rows[y];
    for (let x = 0; x < row.length; x += 1) {
      const pixel = row[x];
      if (pixel === ".") continue;
      if (pixel === "S") ctx.fillStyle = shirt;
      else if (pixel === "G" && bright) ctx.fillStyle = BRIGHT_GOLD;
      else ctx.fillStyle = PIXEL_COLORS[pixel] ?? "#ff00ff";
      ctx.fillRect(x, y, 1, 1);
    }
  }
  // No Santa hats: Tran's Christmas is in the PLACE (snow on the
  // corridors, a tree in the great hall), not on the workers' heads.
}

/**
 * Generate the standing texture for a role (once per role+variant).
 * The bright variant is the spotlight requester: a lighter robe and
 * brighter gold trim, so the visitor's request stands out among the
 * ambient ones. Returns the texture key.
 */
export function ensureWorkerTextures(
  scene: Phaser.Scene,
  role: WorkerRole,
  bright = false,
): string {
  const key = workerTextureKey(role, bright);
  if (!scene.textures.exists(key)) {
    paintTexture(scene, key, role, "standing", bright);
  }
  return key;
}

/** Generate the seated texture for a role (once per role+variant). */
export function ensureSeatedTexture(
  scene: Phaser.Scene,
  role: WorkerRole,
  bright = false,
): string {
  const key = seatedTextureKey(role, bright);
  if (!scene.textures.exists(key)) {
    paintTexture(scene, key, role, "seated", bright);
  }
  return key;
}

function paintTexture(
  scene: Phaser.Scene,
  key: string,
  role: WorkerRole,
  pose: WorkerPose,
  bright = false,
): void {
  const texture = scene.textures.createCanvas(key, SPRITE_W, SPRITE_H);
  // createCanvas returns null when the key is already taken (a second caller
  // raced the exists() check in ensureWorkerTextures); the texture is then
  // already painted, so there is nothing to do.
  if (!texture) return;
  paintWorkerSprite(texture.getContext(), role, pose, bright);
  texture.refresh();
}

export interface ResolvedWorkerSprite {
  /** Texture key: the atlas key, or a procedural texture key (fallback). */
  key: string;
  /** Atlas frame name; undefined for a procedural texture. */
  frame?: string;
  /** Scale that renders the sprite at the pose's target height. */
  scale: number;
}

function atlasFrameHeight(scene: Phaser.Scene, frame: string): number | null {
  if (!scene.textures.exists(OFFICE_ATLAS_KEY)) return null;
  const texture = scene.textures.get(OFFICE_ATLAS_KEY);
  if (!texture.has(frame)) return null;
  return texture.get(frame).height;
}

/**
 * Resolve a worker's sprite: the atlas frame when the atlas loaded,
 * the procedural texture otherwise. Callers pass the result straight to
 * `scene.add.image(x, y, key, frame).setScale(scale)` (and
 * `sprite.setTexture(key, frame)` + `setScale` on a pose switch).
 * The bright flag only affects the procedural fallback — the atlas
 * requester is one character (Tín), bright or not; the spotlight is
 * marked by the aura, the jump and the gold trail instead.
 */
export function resolveWorkerSprite(
  scene: Phaser.Scene,
  role: WorkerRole,
  pose: WorkerPose,
  bright = false,
): ResolvedWorkerSprite {
  const targetHeight = pose === "seated" ? SEATED_HEIGHT : STANDING_HEIGHT;
  if (role === "requester") {
    const frameHeight = atlasFrameHeight(scene, REQUESTER_FRAME);
    if (frameHeight !== null) {
      return { key: OFFICE_ATLAS_KEY, frame: REQUESTER_FRAME, scale: targetHeight / frameHeight };
    }
  }
  const key =
    pose === "seated"
      ? ensureSeatedTexture(scene, role, bright)
      : ensureWorkerTextures(scene, role, bright);
  return { key, scale: SPRITE_SCALE };
}

/**
 * Resolve a department staff member's sprite: the atlas character for
 * this staff position (index into the room's STAFF_FRAMES entry, in
 * getStaffTiles order), seated. Falls back to the role's procedural
 * seated texture when the atlas is unavailable.
 */
export function resolveStaffSprite(
  scene: Phaser.Scene,
  roomId: string,
  index: number,
  role: WorkerRole,
): ResolvedWorkerSprite {
  const frames = STAFF_FRAMES[roomId];
  const frame = frames?.[index];
  if (frame) {
    const frameHeight = atlasFrameHeight(scene, frame);
    if (frameHeight !== null) {
      return { key: OFFICE_ATLAS_KEY, frame, scale: SEATED_HEIGHT / frameHeight };
    }
  }
  return { key: ensureSeatedTexture(scene, role), scale: SPRITE_SCALE };
}
