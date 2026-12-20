/**
 * Creative Office presentation test (spec §6, §9 AC-10).
 *
 * The Workflow Engine is tested directly (domain/*.test.mjs); this file pins
 * the presentation layer's structural guarantees by reading source, following
 * the repo's convention for .tsx files:
 * - OfficeCanvas is a thin shell: no hardcoded simulation plans, no business rules.
 * - The scene uses real pathfinding and pixel art, not circles on a flat grid.
 * - Everything stays local and DEMO-labelled: no fetch, no chapter mutations.
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const canvasSource = await readFile(new URL("./OfficeCanvas.tsx", import.meta.url), "utf8");
const dashboardSource = await readFile(
  new URL("./ui/OfficeDashboard.tsx", import.meta.url),
  "utf8",
);
const sceneSource = await readFile(new URL("./scenes/OfficeScene.ts", import.meta.url), "utf8");
const workerManagerSource = await readFile(
  new URL("./workers/WorkerManager.ts", import.meta.url),
  "utf8",
);
const pixelArtSource = await readFile(
  new URL("./workers/pixel-art.ts", import.meta.url),
  "utf8",
);
const roomManagerSource = await readFile(
  new URL("./world/rooms/RoomManager.ts", import.meta.url),
  "utf8",
);
const staffManagerSource = await readFile(
  new URL("./workers/StaffManager.ts", import.meta.url),
  "utf8",
);
const animationSource = await readFile(
  new URL("./workers/AnimationController.ts", import.meta.url),
  "utf8",
);
const requesterJumpSource = await readFile(
  new URL("./RequesterJump.ts", import.meta.url),
  "utf8",
);
const roomLabelsCss = await readFile(
  new URL("./office-room-labels.css", import.meta.url),
  "utf8",
);
const effectsSource = await readFile(
  new URL("./scenes/EffectsManager.ts", import.meta.url),
  "utf8",
);
const sceneTypesSource = await readFile(
  new URL("./scenes/office-scene-types.ts", import.meta.url),
  "utf8",
);
const officeRoomsSource = await readFile(
  new URL("../domain/office-rooms.mjs", import.meta.url),
  "utf8",
);
const specSource = await readFile(
  new URL("../../../../../spec.md", import.meta.url),
  "utf8",
);

test("OfficeCanvas is a thin shell over the engine, not a scripted simulation", () => {
  assert.doesNotMatch(canvasSource, /SIMULATION_PLANS/u);
  assert.doesNotMatch(canvasSource, /SIMULATION_DELAY_MS|runSimulation/u);
  assert.match(canvasSource, /createWorkflowEngine/u);
  assert.match(canvasSource, /createWorkflowStore/u);
  assert.match(canvasSource, /createDemoRunner/u);
  // Phaser stays out of the SSR bundle: the scene is loaded dynamically.
  assert.match(canvasSource, /import\("@\/modules\/creative-office\/presentation\/scenes\/OfficeScene"\)/u);
  // Engine events flow into the scene; the shell never invents state.
  assert.match(canvasSource, /applyEvent\(event, run\)/u);
});

test("the office stays local and DEMO-labelled (full variant only)", () => {
  assert.match(canvasSource, /DEMO · Dữ liệu minh họa/u);
  assert.match(canvasSource, /không tạo hoặc sửa dữ liệu dự án/u);
  assert.match(canvasSource, /không gọi API, không gọi AI/u);
  // The landing showcase shows no banner; the label stays on the full variant.
  assert.match(canvasSource, /\{!isLanding && \(\s*<div className="border-b border-amber-300\/30/u);
  assert.doesNotMatch(canvasSource, /fetch\(/u);
  assert.doesNotMatch(canvasSource, /createChapter|saveChapter|mutateAsync/u);
});

test("the dashboard exposes the author gate and playback controls", () => {
  assert.match(dashboardSource, /pendingGate/u);
  assert.match(dashboardSource, /submitAuthorDecision/u);
  assert.match(dashboardSource, /Duyệt/u);
  assert.match(dashboardSource, /Yêu cầu sửa/u);
  assert.match(dashboardSource, /Từ chối/u);
  assert.match(dashboardSource, /pause|resume/u);
  assert.match(dashboardSource, /setSpeed/u);
  // RAW / EDIT / PUBLIC are reported as separate columns, never merged.
  assert.match(dashboardSource, /RAW/u);
  assert.match(dashboardSource, /EDIT/u);
  assert.match(dashboardSource, /PUBLIC/u);
});

test("the scene uses real pathfinding and pixel art", () => {
  assert.match(sceneSource, /findPath/u);
  assert.match(sceneSource, /pixelArt: true/u);
  assert.match(sceneSource, /syncRun/u);
  assert.match(sceneSource, /AUTHOR_REVIEW_REQUIRED/u);
  // No circle workers and no hardcoded spine waypoints from the old design.
  assert.doesNotMatch(sceneSource, /add\.circle/u);
  assert.doesNotMatch(sceneSource, /SPINE_X|HALL_Y/u);
  assert.doesNotMatch(workerManagerSource, /add\.circle/u);
  // Workers are generated pixel-art textures (generated in pixel-art.ts,
  // consumed by WorkerManager), not circles.
  assert.match(pixelArtSource, /generateTexture|createCanvas|CanvasTexture/u);
  assert.match(workerManagerSource, /from "\.\/pixel-art"/u);
});

test("the landing showcase is ambient: no steps, no gate card, three request buttons", () => {
  assert.match(canvasSource, /variant\?: "full" \| "landing"/u);
  // The ambient driver keeps random runs alive; the canvas never starts a
  // single fixed workflow on the landing page.
  assert.match(canvasSource, /createAmbientDriver/u);
  assert.match(canvasSource, /driver\.start\(\)/u);
  assert.doesNotMatch(canvasSource, /write-standard/u);
  // The only landing controls are the three spotlight buttons — no sound
  // toggle, no overview/follow buttons (those live in the full variant).
  assert.match(canvasSource, /SPOTLIGHT_KINDS/u);
  assert.match(canvasSource, /spawnSpotlight/u);
  assert.match(canvasSource, /setSpotlightRun/u);
  assert.doesNotMatch(canvasSource, /Volume2|VolumeX/u);
  // No step display anywhere on the landing variant: no progress rail,
  // no floating gate card, no compact dashboard, no details section.
  assert.doesNotMatch(canvasSource, /ProgressRail/u);
  assert.doesNotMatch(canvasSource, /FloatingGateCard/u);
  assert.doesNotMatch(canvasSource, /compact/u);
  assert.doesNotMatch(canvasSource, /detailsOpen/u);
  // One requester per run, not one worker per role (full-variant label line).
  assert.match(canvasSource, /1 người đưa yêu cầu · 10 phòng ban · đại sảnh/u);
});

test("the scene runs several requesters at once and each departs when done", () => {
  // Per-run room state, never a single active/working room.
  assert.match(sceneSource, /activeRooms = new Map/u);
  assert.match(sceneSource, /workingRooms = new Map/u);
  assert.doesNotMatch(sceneSource, /activeRoomId: string \| null/u);
  // One gate marker per pending gate, not a singleton.
  assert.match(sceneSource, /gateMarkers = new Map/u);
  assert.doesNotMatch(sceneSource, /private gateMarker:/u);
  // A finished run's requester walks out to the gate and leaves.
  assert.match(sceneSource, /departRun\(run\)/u);
  assert.match(sceneSource, /removeWorker\(workerId\)/u);
  // The scene syncs several runs at once (landing remount).
  assert.match(sceneSource, /syncRuns\(runs/u);
  // The spotlight run's requester renders bright.
  assert.match(sceneSource, /setSpotlightRun\(runId/u);
  assert.match(sceneSource, /setBright\(workerId, true\)/u);
  // A new run joins without clearing the runs already in flight.
  assert.doesNotMatch(sceneSource, /WORKFLOW_CREATED:\s*this\.clearRun\(\)/u);
});

test("the bright requester variant exists in pixel art", () => {
  assert.match(pixelArtSource, /bright = false/u);
  assert.match(pixelArtSource, /-bright/u);
  assert.match(pixelArtSource, /BRIGHT_GOLD/u);
  assert.match(workerManagerSource, /setBright\(workerId: string, bright: boolean\)/u);
  assert.match(workerManagerSource, /walkToken/u);
});

test("the canvas text follows the UI language", () => {
  // The shell reads the language from the hook — never a hardcoded locale.
  assert.match(canvasSource, /const \{ t, language \} = useUiLanguage\(\)/u);
  assert.doesNotMatch(canvasSource, /locale: "vi"/u);
  assert.match(canvasSource, /sceneLocale(?:: "vi" \| "en")? = language === "vi" \? "vi" : "en"/u);
  assert.match(canvasSource, /setLocale\(sceneLocale\)/u);
  // Room labels are DOM overlays (React) rendered in the scene's locale —
  // world-space text shrank with the overview zoom and was unreadable.
  assert.match(canvasSource, /room\.nameEn : room\.nameVi/u);
  assert.match(canvasSource, /office-room-label/u);
  assert.match(canvasSource, /getRoomLabelPoints\(\)/u);
  assert.doesNotMatch(roomManagerSource, /renderLabel/u);
  assert.doesNotMatch(roomManagerSource, /labels = new Map/u);
  // The scene forwards the locale to workers (bubbles) only — rooms have
  // no in-canvas text left to re-render.
  assert.doesNotMatch(sceneSource, /roomManager\.setLocale\(locale\)/u);
  assert.match(sceneSource, /workerManager\.setLocale\(locale\)/u);
});

test("the canvas carries the stitch theme inside: a dashed gold frame", () => {
  assert.match(roomManagerSource, /renderStitchFrame\(\)/u);
  assert.match(roomManagerSource, /STITCH_GOLD = 0xecc079/u);
  assert.match(roomManagerSource, /lineBetween/u);
});

test("gamified sounds are synthesized, toggleable and off by default", async () => {
  const soundSource = await readFile(
    new URL("./audio/sound-effects.ts", import.meta.url),
    "utf8",
  );
  assert.match(soundSource, /soundForEvent/u);
  assert.match(soundSource, /createSoundManager/u);
  assert.match(soundSource, /novelos-office-sound/u);
  assert.doesNotMatch(soundSource, /\.mp3|\.wav|\.ogg/u);
  assert.match(canvasSource, /soundManager/u);
  assert.match(dashboardSource, /Volume2|VolumeX/u);
});

test("Phaser runtime uses its ESM namespace instead of a missing default export", async () => {
  const runtime = await readFile(new URL("../infrastructure/phaser-runtime.ts", import.meta.url), "utf8");
  assert.match(runtime, /import \* as Phaser from ["']phaser["']/u);
  assert.doesNotMatch(runtime, /import Phaser from ["']phaser["']/u);
});

test("staff sit on backrest chairs and the requester sits while working", () => {
  // A seated pose exists in pixel art (thighs forward, shins down).
  assert.match(pixelArtSource, /LEGS_SEATED/u);
  assert.match(pixelArtSource, /ensureSeatedTexture/u);
  assert.match(pixelArtSource, /seatedTextureKey/u);
  // Staff always use the seated sprite, placed on the layout's staff tiles.
  // (resolveStaffSprite: one Kenney character per staff position, seated;
  // the procedural seated texture survives as the atlas fallback.)
  assert.match(staffManagerSource, /resolveStaffSprite\(this\.scene, rect\.id, index, role\)/u);
  assert.match(staffManagerSource, /getStaffTiles\(rect\.id\)/u);
  assert.doesNotMatch(staffManagerSource, /STAFF_OFFSETS/u);
  // The requester sits on arrival at a work point and stands to walk again.
  assert.match(workerManagerSource, /setSeated\(workerId: string, seated: boolean\)/u);
  assert.match(workerManagerSource, /seated: boolean/u);
  assert.match(sceneSource, /setSeated\(workerId, true\)/u);
  assert.match(sceneSource, /setSeated\(requester\.id, true\)/u);
});

test("chairs are rendered per room, staff backs north and visitor backs south", () => {
  assert.match(roomManagerSource, /renderChairs\(rect\)/u);
  assert.match(roomManagerSource, /getChairTiles\(rect\.id\)/u);
  assert.match(roomManagerSource, /renderChair\(tile: ChairTile\)/u);
  // A north back sorts behind its sitter, a south back in front.
  assert.match(roomManagerSource, /point\.y \+ \(northBack \? -16 : 16\)/u);
  // The backrest is a tall panel with a top rail, not a bare stool.
  assert.match(roomManagerSource, /CHAIR_FRONT/u);
  assert.match(roomManagerSource, /Top rail \+ two slats/u);
});

test("room names are readable at overview zoom", () => {
  // Labels are DOM overlays at a fixed 13px — world-space text shrank
  // with the overview zoom (20px rendered at ~11px on screen and was
  // unreadable, and labels overlapped each other and the bubbles).
  assert.match(canvasSource, /office-room-label/u);
  assert.match(canvasSource, /OFFICE_ROOMS\.map/u);
  assert.match(canvasSource, /getRoomLabelPoints\(\)/u);
  // Positions track the camera every frame; the loop pauses off-screen.
  assert.match(canvasSource, /requestAnimationFrame\(update\)/u);
  assert.match(canvasSource, /IntersectionObserver/u);
  assert.match(roomLabelsCss, /font-size: 13px/u);
  assert.match(roomLabelsCss, /background: rgba\(11, 16, 21, 0\.92\)/u);
  assert.match(roomLabelsCss, /white-space: nowrap/u);
  assert.match(roomLabelsCss, /office-room-label-badge/u);
  // The scene exposes completion state for the label's ✓.
  assert.match(roomManagerSource, /isRoomCompleted\(roomId: string\)/u);
  assert.match(roomManagerSource, /getGroupColor\(roomId: string\)/u);
  assert.doesNotMatch(roomManagerSource, /renderLabel/u);
});

test("the camera re-frames when the canvas size changes", () => {
  // The overview zoom is computed from the game size at boot; without a
  // resize listener, a late layout change left the office small and
  // pushed to one side until something called reset().
  assert.match(sceneSource, /scale\.on\("resize", this\.handleResize, this\)/u);
  assert.match(sceneSource, /private handleResize\(\): void/u);
  assert.match(sceneSource, /if \(this\.followedWorkerId !== null\) return;/u);
});

test("workers glide instead of stepping", () => {
  // No walk-frame alternation anywhere: no stepping legs, no walk timer.
  assert.doesNotMatch(pixelArtSource, /LEGS_WALKING/u);
  assert.doesNotMatch(pixelArtSource, /frame: "a" \| "b"/u);
  assert.doesNotMatch(workerManagerSource, /startWalk\(/u);
  assert.doesNotMatch(workerManagerSource, /stopWalk\(/u);
  assert.doesNotMatch(workerManagerSource, /walkTimer/u);
  assert.doesNotMatch(animationSource, /startWalk\(/u);
  // Walking is a smooth glide with a gentle bob on the standing frame.
  assert.match(animationSource, /startWalkBob/u);
  assert.match(workerManagerSource, /startWalkBob\(worker\.sprite\)/u);
  assert.match(workerManagerSource, /walkBob/u);
});

test("the main gate is rendered and requests run in from it", () => {
  assert.match(roomManagerSource, /renderGate\(\)/u);
  assert.match(roomManagerSource, /getGateTiles\(\)/u);
  assert.match(roomManagerSource, /GATE_GOLD/u);
  // The stitch border opens at the gate mouth.
  assert.match(roomManagerSource, /crossesGate/u);
  // A worker starting at the gate runs in at the entrance pace: the pace
  // fits the run from the gate into ~60% of the first step, never slower
  // than a brisk floor.
  assert.match(sceneSource, /ENTRANCE_MIN_PER_TILE_MS = 25/u);
  assert.match(sceneSource, /fromGate/u);
  assert.match(sceneSource, /fast: fromGate/u);
  // Departures are paced to a fixed budget instead of a fixed per-tile rate.
  assert.match(sceneSource, /DEPART_BUDGET_MS = 2500/u);
  // The scene exposes the gate's screen position for the jump-in effect.
  assert.match(sceneSource, /getSpawnScreenPoint\(\)/u);
});

test("request buttons leap the requester in from the button", () => {
  // The buttons are landing-theme pills, not flat amber blocks.
  assert.match(canvasSource, /landing-stitch-request-btn/u);
  assert.doesNotMatch(canvasSource, /bg-amber-300 px-4/u);
  // Clicking leaps first (when the run fits and the gate is on screen),
  // and the run spawns only on landing.
  assert.match(canvasSource, /playRequesterJump\(/u);
  assert.match(canvasSource, /canSpawnSpotlight\(\)/u);
  assert.match(canvasSource, /getSpawnScreenPoint\(\)/u);
  assert.match(canvasSource, /onLand: spawn/u);
  // The jumper is the same bright requester, painted from the same pixels.
  assert.match(requesterJumpSource, /paintWorkerSprite\(ctx, "requester", "standing", true\)/u);
  assert.match(requesterJumpSource, /jumpPosition/u);
  assert.match(requesterJumpSource, /Math\.sin\(Math\.PI \* clamped\)/u);
  // Big and slow with a gold trail and a landing pulse: at 3x and 750ms
  // a real-browser review could not see the effect at all.
  assert.match(requesterJumpSource, /JUMP_DURATION_MS = 1100/u);
  assert.match(requesterJumpSource, /SPRITE_W \* 4/u);
  assert.match(requesterJumpSource, /addTrailDot/u);
  assert.match(requesterJumpSource, /addLandingPulse/u);
  assert.match(requesterJumpSource, /reducedMotion/u);
});

test("the canvas is taller as well as wider", () => {
  assert.match(canvasSource, /h-\[min\(76vh,840px\)\]/u);
});

test("the landing showcase keeps one fixed framing (no scroll zoom)", () => {
  // The landing passes fixedZoom; the studio does not. The scene then
  // skips the wheel handler entirely and frames the office into the
  // canvas below the signboard band — the zoom and the center adapt to
  // the screen size instead of shrinking by a fixed factor.
  assert.match(canvasSource, /fixedZoom: isLanding/u);
  assert.match(sceneSource, /private frameZoom\(\): number/u);
  assert.match(sceneSource, /camera\.setZoom\(this\.frameZoom\(\)\)/u);
  assert.match(sceneSource, /if \(!this\.fixedZoom\) \{/u);
  assert.match(sceneTypesSource, /fixedZoom\?: boolean/u);
  assert.match(sceneSource, /private signboardBandPx\(\): number/u);
  assert.match(sceneSource, /scale\.height - this\.signboardBandPx\(\)/u);
  assert.match(sceneSource, /LANDING_MIN_ZOOM = 0\.15/u);
  assert.doesNotMatch(sceneSource, /SIGNBOARD_FRAME_ZOOM/u);
  // The camera centers by setting the scroll directly. Phaser's scroll is
  // NOT the world coordinate of the view's top-left: the world point at
  // the screen center is the midPoint, scroll + (width/2, height/2) in
  // SCREEN pixels — so centering divides NOTHING by the zoom. Dividing
  // width/2 by the zoom pushed the office right and down and left the
  // left rooms' labels floating over empty space (verified live
  // 2026-11-22 via getWorldPoint). The scroll is computed from the game
  // size (scale), never from the camera's own width/height — Phaser does
  // not resize cameras when the game resizes, so the viewport can be
  // stale (it was 1135x449 while the game was 1918x758 — the beta bug
  // where the office sat in the left 60% of the canvas).
  assert.match(sceneSource, /camera\.setSize\(scale\.width, scale\.height\)/u);
  assert.match(sceneSource, /camera\.scrollX = WORLD_W \/ 2 - scale\.width \/ 2;/u);
  assert.match(sceneSource, /camera\.scrollY = centerY - scale\.height \/ 2;/u);
  assert.match(sceneSource, /const centerY = WORLD_H \/ 2 - this\.signboardBandPx\(\) \/ 2 \/ camera\.zoom/u);
  assert.doesNotMatch(sceneSource, /camera\.centerOn\(/u);
  // DOM overlays (room labels, the gate point for the button jump) project
  // world points through the midPoint — the naive (world - scroll) * zoom
  // puts every overlay ~390px left and ~155px up of its room.
  assert.match(sceneSource, /private worldToGamePoint\(worldX: number, worldY: number\)/u);
  assert.match(sceneSource, /const midX = camera\.scrollX \+ game\.width \/ 2;/u);
  assert.match(sceneSource, /x: \(worldX - midX\) \* camera\.zoom \+ game\.width \/ 2,/u);
  assert.match(sceneSource, /const point = this\.worldToGamePoint\(world\.x, world\.y\);/u);
  assert.match(sceneSource, /const point = this\.worldToGamePoint\(worldX, worldY\);/u);
  assert.doesNotMatch(sceneSource, /\(world\.x - camera\.scrollX\) \* camera\.zoom/u);
  assert.doesNotMatch(sceneSource, /\(worldX - camera\.scrollX\) \* camera\.zoom/u);
});

test("the camera never sets bounds — Phaser's clamp fights the framing", () => {
  // Phaser's preRender clamps the scroll through clampX/clampY, which use
  // displayWidth = width/zoom and bx = bounds.x + (dw - width)/2. When
  // the viewport (in world units) is WIDER than the bounds — the normal
  // zoomed-out overview — that range collapses to a single wrong point
  // and preRender reverts the scroll every frame: a scroll-set trap
  // (2026-11-22) caught it forcing (-532, -135) back to (129, 126).
  // The union-bounds idea did NOT fix it (the union IS the viewport at
  // overview zoom, so the range still collapsed to one wrong point).
  // So: no setBounds anywhere, and reset() clears any bounds before it
  // sets the scroll directly.
  assert.doesNotMatch(sceneSource, /\.setBounds\(/u);
  assert.doesNotMatch(sceneSource, /updateBounds/u);
  assert.match(sceneSource, /camera\.removeBounds\(\)/u);
  assert.match(sceneSource, /cameras\.main\.removeBounds\(\)/u);
});

test("room labels sit centered above their own room", () => {
  // The label anchor is the room's horizontal middle (the midpoint of
  // the north and south vertices) — the old anchor sat on the north
  // vertex, 1.5 tiles west of the middle, so every label looked shifted
  // left of its room. The vertical offset is the label's own screen
  // height at the current zoom, so the label hangs down to the room's
  // north vertex at any zoom.
  assert.match(sceneSource, /const worldX = \(north\.x \+ south\.x\) \/ 2;/u);
  assert.match(sceneSource, /ROOM_LABEL_HEIGHT_PX = 28/u);
  assert.match(
    sceneSource,
    /north\.y - TILE_H \/ 2 - \(ROOM_LABEL_HEIGHT_PX \+ ROOM_LABEL_GAP_PX\) \/ camera\.zoom/u,
  );
  assert.doesNotMatch(sceneSource, /const worldX = north\.x;/u);
});

test("the office is calm: no burst, no motes, no pulsing glow, no entrance fade", () => {
  // Decorative animation was removed wholesale: completion is signalled
  // by the room's ✓ badge and the worker's bubble, and the workers'
  // walking is the only motion left — except the jade-slip shimmer,
  // which Tran explicitly asked for (a ngọc giản is an orb with light
  // shimmering inside). It is the one yoyo tween in the whole office.
  assert.doesNotMatch(sceneSource, /effectsManager\.burst\(/u);
  assert.doesNotMatch(sceneSource, /renderMotes\(\)/u);
  assert.doesNotMatch(effectsSource, /burst\(x: number, y: number\)/u);
  assert.doesNotMatch(effectsSource, /renderMotes\(\)/u);
  assert.doesNotMatch(effectsSource, /MOTE_COUNT/u);
  assert.doesNotMatch(roomManagerSource, /glowTween/u);
  assert.doesNotMatch(roomManagerSource, /ENTRANCE_FADE_MS/u);
  assert.doesNotMatch(roomManagerSource, /ENTRANCE_STAGGER_MS/u);
  assert.equal((roomManagerSource.match(/yoyo: true/g) ?? []).length, 1);
  assert.match(roomManagerSource, /prepareJadeShimmer/u);
  // The active-room outline is a steady gold frame, not a pulse.
  assert.match(roomManagerSource, /setAlpha\(0\.85\)/u);
});

test("the wheel scrolls the page over the landing canvas (fixed framing)", () => {
  // Phaser prevents the default wheel behaviour on the canvas by
  // default, which trapped the page scroll whenever the pointer was
  // over the office. The landing showcase has no use for the wheel,
  // so it lets it through; the studio keeps wheel zoom.
  assert.match(sceneSource, /preventDefaultWheel: !options\.fixedZoom/u);
  assert.match(sceneSource, /if \(!this\.fixedZoom\) \{/u);
});

test("every room is decorated for its function, xianxia style", () => {
  // One signature piece per room, dispatched from the layout's decor
  // tiles, plus the incense burner every room shares.
  for (const method of [
    "renderRoomDecor",
    "renderIncenseBurner",
    "renderGuidanceCounter",
    "renderCanteenTable",
    "renderCommandBanner",
    "renderFormationCircle",
    "renderReadingStand",
    "renderJadeOrbDisplay",
    "renderPillFurnace",
    "renderSandTable",
    "renderSceneMirror",
    "renderBrushRack",
    "renderWhetstone",
    "renderJadeBench",
    "renderScrollAltar",
  ]) {
    assert.match(roomManagerSource, new RegExp(`private ${method}\\(`), method);
  }
  // The motif vault's shelves hold jade slips, not books: round orbs
  // with a bright core, plus one small glowing book.
  assert.match(roomManagerSource, /renderJadeSlipShelves/u);
  assert.match(roomManagerSource, /if \(rect\.id === "04"\) return this\.renderJadeSlipShelves/u);
  assert.match(roomManagerSource, /JADE_BODY/u);
  assert.match(roomManagerSource, /JADE_CORE/u);
  // The shimmer layers sort at their own depth so a worker in front
  // still covers the cores.
  assert.match(roomManagerSource, /jadeShimmerByKey/u);
  assert.match(roomManagerSource, /setDepth\(place\.point\.y \+ 1\)/u);
});

test("the great hall holds the guidance counter and room 07 is the scene-breakdown room", () => {
  // Tran removed the separate guidance room: the hall (the room plot
  // nearest the gate) now holds the guidance counter, and the intake
  // step runs there. Room 07 keeps its plain renamed name.
  assert.match(officeRoomsSource, /id: "hall"[^}]*nameVi: "Đại sảnh"/u);
  assert.doesNotMatch(officeRoomsSource, /id: "01"/u);
  assert.doesNotMatch(officeRoomsSource, /id: "11"/u);
  assert.match(officeRoomsSource, /id: "07"[^}]*nameVi: "Phòng chia cảnh"/u);
  assert.doesNotMatch(officeRoomsSource, /Tiếp tân/u);
  assert.doesNotMatch(officeRoomsSource, /lập cảnh/u);
  assert.doesNotMatch(specSource, /Tiếp tân/u);
  assert.doesNotMatch(specSource, /lập cảnh/u);
  assert.doesNotMatch(specSource, /01\. Phòng hướng dẫn/u);
  assert.doesNotMatch(specSource, /11\. Phòng đánh giá/u);
  assert.match(specSource, /Đại sảnh/u);
  assert.match(specSource, /07\. Phòng chia cảnh/u);
});

test("room labels hang down toward their own room", () => {
  // The anchor is the label's TOP edge (the earlier bottom-anchored
  // version floated up and overlapped the room above). No entrance
  // animation — labels appear with the office, at once.
  assert.match(canvasSource, /translate\(-50%, 0\)/u);
  assert.doesNotMatch(canvasSource, /translate\(-50%, -100%\)/u);
  assert.doesNotMatch(canvasSource, /animationDelay/u);
  assert.doesNotMatch(roomLabelsCss, /office-label-in/u);
  assert.doesNotMatch(roomLabelsCss, /@keyframes/u);
});

test("the seated figure is shorter than the standing one (and wears no Santa hat)", () => {
  // A seated figure must be visibly shorter: the same-height seated body
  // read as standing on a platform. The seated body starts 4 rows lower
  // with a compressed torso; the feet keep the same baseline.
  assert.match(pixelArtSource, /SEATED_BODY_ROWS/u);
  assert.match(pixelArtSource, /SEATED_REQUESTER_BODY_ROWS/u);
  // No Santa hats: Tran's Christmas is in the PLACE (snow on the
  // corridors, a tree in the great hall), not on the workers' heads.
  // (The comment above is the only mention — no hat is painted.)
  assert.doesNotMatch(pixelArtSource, /SANTA/u);
  assert.doesNotMatch(pixelArtSource, /hatPixel/u);
});

test("Christmas decor: snow on the corridors, tree, wreath, snow caps, and a monitor on every desk", () => {
  // Snow dusting on the corridor floor (the rooms stay warm inside),
  // a tree with gifts in the great hall, a wreath on the gate beam,
  // snow caps on the gate pillars — all static.
  assert.match(roomManagerSource, /renderGreatHall\(\)/u);
  assert.match(roomManagerSource, /renderChristmasTree\(\)/u);
  assert.match(roomManagerSource, /getGreatHallTreeTile\(\)/u);
  assert.match(roomManagerSource, /HALL_CARPET_A/u);
  assert.match(roomManagerSource, /CHRISTMAS_GREEN/u);
  assert.match(roomManagerSource, /CHRISTMAS_SNOW/u);
  assert.match(roomManagerSource, /A Christmas wreath hanging from the beam/u);
  assert.match(roomManagerSource, /snow dusting on the corridors/u);
  // Each desk carries a monitor facing its staff member (chair + desk
  // are one set; the desk positions are pinned in office-layout.test).
  assert.match(roomManagerSource, /A monitor on the desk/u);
});

test("the section name hangs inside the canvas as a signboard", () => {
  // The landing's only title for the office is the wooden plaque
  // overlay (landing variant only), with holly sprigs for Christmas.
  assert.match(canvasSource, /office-signboard/u);
  assert.match(canvasSource, /Phòng Sáng tác Văn học/u);
  assert.match(canvasSource, /The Literary Creation Room/u);
  assert.match(canvasSource, /office-signboard__holly/u);
  assert.match(canvasSource, /office-signboard__title/u);
});
