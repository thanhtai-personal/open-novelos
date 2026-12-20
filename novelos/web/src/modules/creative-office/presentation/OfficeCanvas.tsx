/**
 * Creative Office canvas shell.
 *
 * Thin shell over the Workflow Engine and the Phaser scene: it owns the
 * engine/store/runner instances, mounts the scene, forwards engine events to
 * it, and composes the dashboard, detail panel and task queue. It contains no
 * workflow rules and no hardcoded plans — every state shown comes from the
 * engine.
 *
 * Variants:
 * - "full" (default): the complete studio view — full dashboard with step
 *   list, author-gate panel and lifecycle report, detail panel + task queue
 *   always visible. One run at a time, driven by the demo runner.
 * - "landing": the advertising showcase — no banner, no step list, no gate
 *   panel, no playback controls. The ambient driver keeps random runs
 *   alive forever (a simulated author resolves the gates), and the only
 *   controls are three buttons (write / revise / outline) that spawn a
 *   bright spotlight request on top of the ambient ones.
 *
 * NOTE on useSyncExternalStore: WorkflowStateStore.getSnapshot() returns a
 * fresh object on every call, which useSyncExternalStore cannot accept
 * directly (it requires a cached snapshot). The snapshot is therefore cached
 * here, keyed by the store's monotonically increasing `version`.
 */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { MouseEvent as ReactMouseEvent } from "react";
import {
  FilePlus2,
  GitBranch,
  LocateFixed,
  Maximize2,
  MousePointer2,
  PencilLine,
} from "lucide-react";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { createDemoRunner, type DemoRunner } from "@/modules/creative-office/adapters/demo-workflow-adapter.mjs";
import {
  createAmbientDriver,
  type AmbientDriver,
} from "@/modules/creative-office/adapters/ambient-driver.mjs";
import { createWorkflowEngine, type WorkflowEngine } from "@/modules/creative-office/domain/workflow-engine.mjs";
import { createWorkflowStore, type WorkflowSnapshot, type WorkflowStore } from "@/modules/creative-office/domain/workflow-store.mjs";
import { WORKFLOW_DEFINITIONS } from "@/modules/creative-office/domain/workflow-definitions.mjs";
import { OFFICE_ROOMS } from "@/modules/creative-office/domain/office-rooms.mjs";
import { WORKFLOW_EVENT, WORKFLOW_KIND, type WorkflowKind } from "@/modules/creative-office/domain/workflow-types.mjs";
import "./office-room-labels.css";
import {
  createSoundManager,
  soundForEvent,
  type SoundManager,
} from "@/modules/creative-office/presentation/audio/sound-effects";
import type {
  CreatedOfficeScene,
  OfficeSceneHandle,
} from "@/modules/creative-office/presentation/scenes/office-scene-types";
import { OfficeDashboard } from "@/modules/creative-office/presentation/ui/OfficeDashboard";
import { DetailPanel } from "@/modules/creative-office/presentation/ui/DetailPanel";
import { TaskQueue, type RunHistoryEntry } from "@/modules/creative-office/presentation/ui/TaskQueue";
import { playRequesterJump } from "@/modules/creative-office/presentation/RequesterJump";

type OfficeCanvasProps = {
  /** "landing" is the advertising showcase; "full" is the complete studio view. */
  variant?: "full" | "landing";
};

/** Landing showcase: the ambient driver starts shortly after mount. */
const LANDING_AUTOSTART_MS = 800;

const KIND_ICONS: Record<WorkflowKind, typeof FilePlus2> = {
  [WORKFLOW_KIND.WRITE]: FilePlus2,
  [WORKFLOW_KIND.REVISE]: PencilLine,
  [WORKFLOW_KIND.OUTLINE]: GitBranch,
};

const SPOTLIGHT_KINDS = [
  WORKFLOW_KIND.WRITE,
  WORKFLOW_KIND.REVISE,
  WORKFLOW_KIND.OUTLINE,
] as const;

type OfficeInfra = {
  engine: WorkflowEngine;
  store: WorkflowStore;
  runner: DemoRunner;
  driver: AmbientDriver;
};

const EMPTY_SNAPSHOT: WorkflowSnapshot = {
  version: 0,
  activeRunId: null,
  run: null,
  selectedWorkerId: null,
  selectedStepId: null,
  pendingGate: null,
  playback: { paused: false, speed: 1 },
};

function getServerSnapshot(): WorkflowSnapshot {
  return EMPTY_SNAPSHOT;
}

export function OfficeCanvas({ variant = "full" }: OfficeCanvasProps) {
  const { t, language } = useUiLanguage();
  // The canvas domain ships Vietnamese and English strings; every other UI
  // language falls back to English inside the canvas.
  const sceneLocale: "vi" | "en" = language === "vi" ? "vi" : "en";
  const sceneLocaleRef = useRef<"vi" | "en">(sceneLocale);
  sceneLocaleRef.current = sceneLocale;
  const isLanding = variant === "landing";

  // Follow mode is internal state, off by default in both variants: the
  // landing showcase shows the full office; clicking a worker follows them.
  const [followWorker, setFollowWorker] = useState(false);
  // Ref mirror of follow mode for the scene-mount effect (no remount on change).
  const followWorkerRef = useRef(followWorker);
  followWorkerRef.current = followWorker;

  // Gamified sounds: one manager for the component lifetime. Default OFF;
  // the toggle lives in the control bar (both variants).
  const soundManagerRef = useRef<SoundManager | null>(null);
  if (!soundManagerRef.current) {
    soundManagerRef.current = createSoundManager();
  }
  const soundManager = soundManagerRef.current;
  const [soundEnabled, setSoundEnabled] = useState(() => soundManager.isEnabled());

  const handleToggleSound = useCallback(() => {
    const next = !soundEnabled;
    // A user gesture: enabling resumes the AudioContext inside the manager.
    soundManager.setEnabled(next);
    setSoundEnabled(next);
    if (next) soundManager.play("start");
  }, [soundEnabled, soundManager]);

  // One engine + store + runner + ambient driver for the component lifetime
  // (lazy init, StrictMode-safe). The full variant drives runs through the
  // runner; the landing variant drives them through the ambient driver.
  const infraRef = useRef<OfficeInfra | null>(null);
  if (!infraRef.current) {
    const engine = createWorkflowEngine();
    const store = createWorkflowStore(engine);
    const runner = createDemoRunner(engine, store);
    const driver = createAmbientDriver(engine, store);
    infraRef.current = { engine, store, runner, driver };
  }
  const { engine, store, runner, driver } = infraRef.current;

  // Version-keyed snapshot cache: useSyncExternalStore needs a stable snapshot
  // reference while the store version is unchanged.
  const snapshotCacheRef = useRef<{ version: number; snapshot: WorkflowSnapshot } | null>(null);
  const getSnapshot = useCallback(() => {
    const fresh = store.getSnapshot();
    const cached = snapshotCacheRef.current;
    if (cached && cached.version === fresh.version) return cached.snapshot;
    snapshotCacheRef.current = { version: fresh.version, snapshot: fresh };
    return fresh;
  }, [store]);
  const snapshot = useSyncExternalStore(store.subscribe, getSnapshot, getServerSnapshot);

  const [runHistory, setRunHistory] = useState<RunHistoryEntry[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState<string | null>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const labelsRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<OfficeSceneHandle | null>(null);
  const gatePanelRef = useRef<HTMLDivElement | null>(null);

  // Gamified sounds: every engine event maps to a sound (or silence).
  // Subscribed separately from the scene so sounds work even before the
  // Phaser scene has finished loading.
  useEffect(() => {
    const unsubscribe = engine.subscribe((event) => {
      const name = soundForEvent(event.eventType);
      if (name) soundManager.play(name);
    });
    return unsubscribe;
  }, [engine, soundManager]);

  // Landing showcase: start the ambient driver shortly after mount. It
  // keeps random runs alive forever; the simulated author resolves gates.
  useEffect(() => {
    if (!isLanding) return;
    const timer = setTimeout(() => driver.start(), LANDING_AUTOSTART_MS);
    return () => clearTimeout(timer);
  }, [isLanding, driver]);

  // Mount the Phaser scene once (dynamic import keeps Phaser out of the SSR bundle).
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let created: CreatedOfficeScene | null = null;
    let unsubscribeEngine: (() => void) | null = null;

    void import("@/modules/creative-office/presentation/scenes/OfficeScene").then(({ createOfficeScene }) => {
      if (disposed || !hostRef.current) return;
      created = createOfficeScene({
        parent: host,
        // Read the locale at creation time: the language may have changed
        // while the scene module was still loading.
        locale: sceneLocaleRef.current,
        // The landing showcase keeps one fixed framing (no wheel zoom);
        // the studio keeps free zoom.
        fixedZoom: isLanding,
        // The landing canvas blends into the page (same background as
        // the hero); the studio keeps the panel colour.
        backgroundColor: isLanding ? "#06080b" : undefined,
        callbacks: {
          onWorkerClick: (workerId) => {
            store.selectWorker(workerId);
            setSelectedRoomId(null);
            sceneRef.current?.selectWorker(workerId);
            sceneRef.current?.highlightRoute(workerId);
            sceneRef.current?.follow(workerId);
            setFollowWorker(true);
          },
          onRoomClick: (roomId) => {
            setSelectedRoomId(roomId);
            store.selectStep(null);
            store.selectWorker(null);
            sceneRef.current?.selectWorker(null);
            sceneRef.current?.highlightRoute(null);
            // Landing showcase: a room click releases the follow and
            // returns to the full-office overview.
            if (isLanding) {
              sceneRef.current?.reset();
              setFollowWorker(false);
            }
          },
          onGateClick: (stepId) => {
            // Landing showcase: gates are resolved by the simulated
            // author, so there is no gate panel to scroll to.
            if (isLanding) return;
            store.selectStep(stepId);
            setSelectedRoomId(null);
            gatePanelRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
            gatePanelRef.current?.focus({ preventScroll: true });
          },
        },
      });
      sceneRef.current = created.handle;
      // Sync a remounted scene instantly to the live runs' current state.
      if (isLanding) {
        const runs = driver
          .getLiveRunIds()
          .map((runId) => engine.getRun(runId))
          .filter((run): run is NonNullable<typeof run> => run !== undefined);
        if (runs.length > 0) created.handle.syncRuns(runs);
      } else {
        const current = store.getSnapshot();
        if (current.run) {
          created.handle.syncRun(current.run);
        }
      }
      // Follow the selected worker if follow mode is on (covers a run that
      // started before the scene finished loading).
      if (followWorkerRef.current && store.getSnapshot().selectedWorkerId) {
        created.handle.follow(store.getSnapshot().selectedWorkerId as string);
      }
      unsubscribeEngine = engine.subscribe((event, run) => {
        created?.handle.applyEvent(event, run);
        // Full variant only: the landing showcase shows no run history
        // and no step list, so it skips this bookkeeping entirely.
        if (isLanding) return;
        // Full variant: one run at a time on screen — a new run clears
        // the previous run's scene state.
        if (event.eventType === WORKFLOW_EVENT.WORKFLOW_CREATED) {
          created?.handle.clearAllRuns();
        }
        setRunHistory((prev) => {
          const index = prev.findIndex((entry) => entry.id === run.id);
          if (index === -1) {
            if (event.eventType !== WORKFLOW_EVENT.WORKFLOW_CREATED) return prev;
            return [
              ...prev,
              {
                id: run.id,
                kind: run.taskType,
                scenarioId: run.scenarioId,
                status: run.status,
                outcome: run.outcome,
                createdAt: run.createdAt,
              },
            ];
          }
          const next = [...prev];
          next[index] = { ...next[index], status: run.status, outcome: run.outcome };
          return next;
        });
      });
    });

    return () => {
      disposed = true;
      unsubscribeEngine?.();
      sceneRef.current = null;
      created?.destroy();
    };
  }, [engine, store, driver, isLanding, setFollowWorker]);

  // The canvas text follows the UI language: room labels are React (they
  // re-render on a language change), speech bubbles are in-canvas and the
  // scene re-resolves them in place. The engine and the running showcase
  // are untouched. If the scene isn't mounted yet there is nothing to
  // update — creation reads the current locale from the ref.
  useEffect(() => {
    sceneRef.current?.setLocale(sceneLocale);
  }, [sceneLocale]);

  // DOM room labels: positioned every animation frame from the scene's
  // getRoomLabelPoints(). World-space text shrinks with the overview zoom
  // and was unreadable at full view; DOM labels stay a fixed screen size
  // and track the camera (pan, zoom, follow). Paused while the canvas is
  // off-screen, so the loop costs nothing when nobody is watching.
  useEffect(() => {
    const layer = labelsRef.current;
    const host = hostRef.current;
    if (!layer || !host) return;
    const elements = new Map<string, HTMLElement>();
    for (const el of Array.from(layer.querySelectorAll<HTMLElement>("[data-room-id]"))) {
      const roomId = el.dataset.roomId;
      if (roomId) elements.set(roomId, el);
    }
    let visible = true;
    const observer = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
      },
      { threshold: 0 },
    );
    observer.observe(host);
    let raf = 0;
    let stopped = false;
    const update = () => {
      if (stopped) return;
      raf = requestAnimationFrame(update);
      if (!visible) return;
      const handle = sceneRef.current;
      if (!handle) return;
      const points = handle.getRoomLabelPoints();
      if (points.length === 0) return;
      const width = host.clientWidth;
      const height = host.clientHeight;
      for (const point of points) {
        const el = elements.get(point.roomId);
        if (!el) continue;
        // The anchor is the label's TOP edge: the label hangs DOWN from
        // it, toward its own room (the earlier bottom-anchored version
        // floated UP and overlapped the room above). Hide when the label
        // would clip off the bottom or leave the canvas sideways.
        const inView =
          point.x >= -24 && point.x <= width + 24 && point.y >= -24 && point.y <= height - 30;
        el.style.opacity = inView ? "1" : "0";
        if (!inView) continue;
        el.style.transform = `translate3d(${point.x.toFixed(1)}px, ${point.y.toFixed(1)}px, 0) translate(-50%, 0)`;
        el.style.setProperty("--office-label-group", point.groupColor);
        el.classList.toggle("is-completed", point.completed);
      }
    };
    raf = requestAnimationFrame(update);
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, []);

  // Stop the demo runner and the ambient driver when the canvas unmounts
  // (no timers may outlive it).
  useEffect(
    () => () => {
      runner.stop();
      driver.stop();
    },
    [runner, driver],
  );

  // Follow the selected worker while follow mode is on.
  useEffect(() => {
    if (followWorker && snapshot.selectedWorkerId) {
      sceneRef.current?.follow(snapshot.selectedWorkerId);
    }
  }, [followWorker, snapshot.selectedWorkerId]);

  // Landing showcase: a button click spawns a spotlight request of that
  // kind on top of the ambient ones (ignored past the run cap). The
  // requester leaps from the button into the canvas and lands at the main
  // gate; the run spawns on landing, so the in-game requester takes over
  // exactly where the jumper lands. No leap when the gate is off-canvas
  // or the user prefers reduced motion — the run just spawns.
  const handleSpotlight = useCallback(
    (kind: WorkflowKind, event: ReactMouseEvent<HTMLButtonElement>) => {
      if (!driver.canSpawnSpotlight()) return;
      const spawn = (): void => {
        const run = driver.spawnSpotlight(kind);
        if (run) sceneRef.current?.setSpotlightRun(run.id);
      };
      const host = hostRef.current;
      const gate = sceneRef.current?.getSpawnScreenPoint() ?? null;
      const reducedMotion =
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!host || !gate || reducedMotion) {
        spawn();
        return;
      }
      const buttonRect = event.currentTarget.getBoundingClientRect();
      const hostRect = host.getBoundingClientRect();
      playRequesterJump({
        from: {
          x: buttonRect.left + buttonRect.width / 2,
          y: buttonRect.top + buttonRect.height / 2,
        },
        to: { x: hostRect.left + gate.x, y: hostRect.top + gate.y },
        onLand: spawn,
      });
    },
    [driver],
  );

  const handleSelectStep = useCallback(
    (stepId: string | null) => {
      store.selectStep(stepId);
      setSelectedRoomId(null);
      if (stepId) {
        const step = store.getSnapshot().run?.steps.find((candidate) => candidate.id === stepId);
        if (step?.workerId) {
          sceneRef.current?.selectWorker(step.workerId);
          sceneRef.current?.highlightRoute(step.workerId);
        }
      } else {
        sceneRef.current?.selectWorker(null);
        sceneRef.current?.highlightRoute(null);
      }
    },
    [store],
  );

  const handleSelectRun = useCallback(
    (runId: string) => {
      store.setActiveRun(runId);
      setSelectedRoomId(null);
      const run = engine.getRun(runId);
      if (run) sceneRef.current?.syncRun(run);
    },
    [store, engine],
  );

  const handleOverview = useCallback(() => {
    sceneRef.current?.reset();
    setFollowWorker(false);
  }, [setFollowWorker]);

  const handleFollowSelected = useCallback(() => {
    if (!snapshot.selectedWorkerId) return;
    sceneRef.current?.follow(snapshot.selectedWorkerId);
    setFollowWorker(true);
  }, [setFollowWorker, snapshot.selectedWorkerId]);

  // The landing showcase is part of the page, not a card pasted onto
  // it: no frame, no rounded corners, no shadow, no panel background —
  // the canvas background matches the hero, so the office sits directly
  // on the page. The studio keeps its panel.
  const sectionClassName = isLanding
    ? "office-canvas office-canvas--landing"
    : "overflow-hidden rounded-xl border border-border bg-[#101820] shadow-panel";

  return (
    <section className={sectionClassName}>
      {/* Full variant only: DEMO / MOCK labelling — this is a simulation, never production state. */}
      {!isLanding && (
        <div className="border-b border-amber-300/30 bg-amber-300/10 px-4 py-2">
          <p className="text-xs font-semibold text-amber-200">
            {t(
              "DEMO · Dữ liệu minh họa — không kết nối NovelOS production, không tạo hoặc sửa dữ liệu dự án.",
              "DEMO · Illustrative data — not connected to NovelOS production; no project data is created or modified.",
            )}
          </p>
          <p className="mt-0.5 text-[11px] text-amber-200/70">
            {t(
              "Chạy hoàn toàn trên trình duyệt: không gọi API, không gọi AI, không ghi dữ liệu.",
              "Runs entirely in the browser: no API calls, no AI calls, no data is written.",
            )}
          </p>
        </div>
      )}

      {!isLanding && (
        <OfficeDashboard
          runner={runner}
          snapshot={snapshot}
          onSelectStep={handleSelectStep}
          gatePanelRef={gatePanelRef}
          soundEnabled={soundEnabled}
          onToggleSound={handleToggleSound}
        />
      )}

      {!isLanding && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#172329] px-4 py-3">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <span className="h-2 w-2 rounded-full bg-amber-300" />
            {t(
              "1 người đưa yêu cầu · 10 phòng ban · đại sảnh · nhân viên mỗi phòng",
              "1 requester · 12 departments · staff in every room",
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleOverview}
              className="inline-flex min-h-9 items-center gap-2 rounded-md border border-white/15 px-3 text-xs text-slate-200 hover:bg-white/10"
            >
              <Maximize2 className="h-3.5 w-3.5" />
              {t("Toàn cảnh", "Overview")}
            </button>
            <button
              type="button"
              onClick={handleFollowSelected}
              disabled={!snapshot.selectedWorkerId}
              className="inline-flex min-h-9 items-center gap-2 rounded-md border border-white/15 px-3 text-xs text-slate-200 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <LocateFixed className="h-3.5 w-3.5" />
              {t("Theo dõi nhân vật", "Follow character")}
            </button>
          </div>
        </div>
      )}

      <div className="relative">
        <div
          ref={hostRef}
          className="h-[min(76vh,840px)] min-h-[480px] w-full touch-none"
          aria-label={t("Bản đồ văn phòng mô phỏng", "Simulated office map")}
        />
        {/* The office's signboard (landing only): the section name hangs
        inside the canvas, like a wooden plaque above the office door —
        with a holly sprig at each corner for Christmas. The camera's
        fixed frame leaves a band at the top of the canvas for it. */}
        {isLanding && (
          <div className="office-signboard">
            <span className="office-signboard__chain office-signboard__chain--left" />
            <span className="office-signboard__chain office-signboard__chain--right" />
            <div className="office-signboard__plaque">
              <svg
                className="office-signboard__holly office-signboard__holly--left"
                viewBox="0 0 24 18"
                width="24"
                height="18"
                aria-hidden="true"
              >
                <path d="M12 1 L14 8 L12 16 L10 8 Z" fill="#3e7a44" />
                <path d="M2 5 L9 8 L6 14 L4 10 Z" fill="#2f6234" />
                <path d="M22 5 L15 8 L18 14 L20 10 Z" fill="#2f6234" />
                <circle cx="10" cy="12" r="2" fill="#d23c2f" />
                <circle cx="14" cy="12" r="2" fill="#d23c2f" />
                <circle cx="12" cy="15" r="2" fill="#d23c2f" />
              </svg>
              <svg
                className="office-signboard__holly office-signboard__holly--right"
                viewBox="0 0 24 18"
                width="24"
                height="18"
                aria-hidden="true"
              >
                <path d="M12 1 L14 8 L12 16 L10 8 Z" fill="#3e7a44" />
                <path d="M2 5 L9 8 L6 14 L4 10 Z" fill="#2f6234" />
                <path d="M22 5 L15 8 L18 14 L20 10 Z" fill="#2f6234" />
                <circle cx="10" cy="12" r="2" fill="#d23c2f" />
                <circle cx="14" cy="12" r="2" fill="#d23c2f" />
                <circle cx="12" cy="15" r="2" fill="#d23c2f" />
              </svg>
              <span className="office-signboard__kicker">
                {t("NovelOS · Văn phòng Sáng tác", "NovelOS · The Creative Office")}
              </span>
              <h2 className="office-signboard__title">
                {t("Phòng Sáng tác Văn học", "The Literary Creation Room")}
              </h2>
            </div>
          </div>
        )}
        {/* DOM room labels: fixed screen size at any zoom (see office-room-labels.css). Decorative duplicates of the room names — hidden from assistive tech. */}
        <div ref={labelsRef} className="office-room-labels" aria-hidden="true">
          {OFFICE_ROOMS.map((room) => (
            <div
              key={room.id}
              data-room-id={room.id}
              className="office-room-label"
            >
              <span className="office-room-label-dot" />
              <span>
                {room.id === "hall"
                  ? sceneLocale === "en"
                    ? room.nameEn
                    : room.nameVi
                  : `${room.id} · ${sceneLocale === "en" ? room.nameEn : room.nameVi}`}
              </span>
              <span className="office-room-label-badge">✓</span>
            </div>
          ))}
        </div>
      </div>

      {/* Landing showcase: the only controls — the three request buttons, nothing else. */}
      {isLanding && (
        <div className="landing-stitch-request-bar flex flex-wrap items-center justify-center gap-2 px-4 py-3">
          <div className="flex flex-wrap justify-center gap-3" role="group" aria-label={t("Gửi yêu cầu mới", "Send a new request")}>
            {SPOTLIGHT_KINDS.map((kind) => {
              const definition = WORKFLOW_DEFINITIONS[kind];
              const Icon = KIND_ICONS[kind];
              return (
                <button
                  key={kind}
                  type="button"
                  onClick={(event) => handleSpotlight(kind, event)}
                  className="landing-stitch-request-btn"
                >
                  <Icon className="h-4 w-4" />
                  {t(definition.titleVi, definition.titleEn)}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {!isLanding && (
        <div className="grid gap-3 border-t border-white/10 bg-[#172329] p-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <DetailPanel
            snapshot={snapshot}
            selectedRoomId={selectedRoomId}
            onCloseRoom={() => setSelectedRoomId(null)}
          />
          <TaskQueue history={runHistory} activeRunId={snapshot.activeRunId} onSelectRun={handleSelectRun} />
        </div>
      )}

      {!isLanding && (
        <div className="flex items-center gap-2 border-t border-white/10 bg-[#172329] px-4 py-3 text-xs text-slate-400">
          <MousePointer2 className="h-4 w-4 shrink-0" />
          {t(
            "Kéo để di chuyển · Cuộn để phóng to · Chọn nhân vật để theo dõi · Chọn phòng hoặc bước để xem chi tiết",
            "Drag to pan · Scroll to zoom · Select a character to follow · Select a room or step for details",
          )}
        </div>
      )}
    </section>
  );
}
