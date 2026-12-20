/**
 * The three Creative Office workflows (spec §3).
 *
 * Each definition is a dependency graph, not a fixed chain: a step becomes
 * READY only when every dependency is COMPLETED or SKIPPED, and a step's own
 * condition decides whether it runs or is SKIPPED with a recorded reason.
 * Author gates stop the run until the author decides (§1.1.1, §4, §5).
 *
 * Step ids are stable: the engine, the scene and the tests all refer to them.
 */
import {
  ARTIFACT_LIFECYCLE,
  WORKER_DISPLAY_STATUS,
  WORKER_ROLE,
  WORKFLOW_KIND,
} from "./workflow-types.mjs";

const skip = (reason) => ({ run: false, reason });
const run = () => ({ run: true });

const WRITE_STEPS = Object.freeze([
  Object.freeze({
    id: "intake",
    stage: "intake",
    roomId: "hall",
    role: WORKER_ROLE.COORDINATOR,
    dependencies: Object.freeze([]),
    durationMs: 2600,
    displayStatus: WORKER_DISPLAY_STATUS.RECEIVING,
    bubbleKey: "intake.RUNNING",
  }),
  Object.freeze({
    id: "coordinate",
    stage: "coordinate",
    roomId: "02",
    role: WORKER_ROLE.COORDINATOR,
    dependencies: Object.freeze(["intake"]),
    durationMs: 2800,
    displayStatus: WORKER_DISPLAY_STATUS.ANALYZING,
    bubbleKey: "coordinate.RUNNING",
  }),
  Object.freeze({
    id: "read-lineage",
    stage: "read-lineage",
    roomId: "03",
    role: WORKER_ROLE.LIBRARIAN,
    dependencies: Object.freeze(["coordinate"]),
    durationMs: 4200,
    displayStatus: WORKER_DISPLAY_STATUS.READING,
    bubbleKey: "read-lineage.RUNNING",
    blockIf: (scenario) =>
      scenario.missingSource === "chapter-card"
        ? {
            blocked: true,
            reason: "Thiếu chapter card / approved outline lineage — không thể đọc nguồn context chính xác.",
          }
        : { blocked: false },
  }),
  Object.freeze({
    id: "read-previous",
    stage: "read-previous",
    roomId: "03",
    role: WORKER_ROLE.LIBRARIAN,
    dependencies: Object.freeze(["read-lineage"]),
    durationMs: 4600,
    displayStatus: WORKER_DISPLAY_STATUS.READING,
    bubbleKey: "read-previous.RUNNING",
  }),
  Object.freeze({
    id: "research-gap",
    stage: "research-gap",
    // The room follows the gap: ideas/motifs live in 04, scoped research in 05.
    roomId: (scenario) => (scenario.gapKind === "ideas" ? "04" : "05"),
    role: WORKER_ROLE.RESEARCHER,
    dependencies: Object.freeze(["read-previous"]),
    durationMs: 3800,
    displayStatus: WORKER_DISPLAY_STATUS.RESEARCHING,
    bubbleKey: "research-gap.RUNNING",
    condition: (scenario) =>
      scenario.hasCreativeGap
        ? run()
        : skip("Không còn khoảng trống sáng tạo cụ thể — bỏ qua tra cứu ideas/motifs/research."),
  }),
  Object.freeze({
    id: "scene-plan",
    stage: "scene-plan",
    roomId: "07",
    role: WORKER_ROLE.PLANNER,
    dependencies: Object.freeze(["research-gap"]),
    durationMs: 3400,
    displayStatus: WORKER_DISPLAY_STATUS.PLANNING,
    bubbleKey: "scene-plan.RUNNING",
    condition: (scenario) =>
      scenario.needsScenePlan ? run() : skip("Chương không cần chia cảnh."),
  }),
  Object.freeze({
    id: "write-prose",
    stage: "write-prose",
    roomId: "08",
    role: WORKER_ROLE.WRITER,
    dependencies: Object.freeze(["scene-plan"]),
    durationMs: 5200,
    displayStatus: WORKER_DISPLAY_STATUS.WRITING,
    bubbleKey: "write-prose.RUNNING",
  }),
  Object.freeze({
    id: "critic-diagnose",
    stage: "critic-diagnose",
    roomId: "09",
    role: WORKER_ROLE.CRITIC,
    dependencies: Object.freeze(["write-prose"]),
    durationMs: 4200,
    displayStatus: WORKER_DISPLAY_STATUS.CRITIQUING,
    bubbleKey: "critic-diagnose.RUNNING",
    condition: (scenario) =>
      scenario.criticWaived
        ? skip("Critic được waiver theo quyết định tác giả.")
        : run(),
  }),
  Object.freeze({
    id: "revise",
    stage: "revise",
    roomId: "10",
    role: WORKER_ROLE.REVISER,
    dependencies: Object.freeze(["critic-diagnose"]),
    durationMs: 4000,
    displayStatus: WORKER_DISPLAY_STATUS.REVISING,
    bubbleKey: "revise.RUNNING",
    condition: (scenario) =>
      scenario.hasMaterialFinding
        ? run()
        : skip("Không có material finding — không bắt buộc rewrite."),
  }),
  Object.freeze({
    id: "evaluate",
    stage: "evaluate",
    roomId: "12",
    role: WORKER_ROLE.EVALUATOR,
    dependencies: Object.freeze(["revise"]),
    durationMs: 3600,
    displayStatus: WORKER_DISPLAY_STATUS.EVALUATING,
    bubbleKey: "evaluate.RUNNING",
    condition: (scenario) =>
      scenario.needsEval
        ? run()
        : skip("Không cần Writing Eval / Vietnamese Final cho chương này."),
  }),
  Object.freeze({
    id: "narrative-delta",
    stage: "narrative-delta",
    roomId: "12",
    role: WORKER_ROLE.CONTINUITY,
    dependencies: Object.freeze(["evaluate"]),
    durationMs: 3400,
    displayStatus: WORKER_DISPLAY_STATUS.SETTLING,
    bubbleKey: "narrative-delta.RUNNING",
  }),
  Object.freeze({
    id: "author-review",
    stage: "author-review",
    roomId: "12",
    role: WORKER_ROLE.CONTINUITY,
    dependencies: Object.freeze(["narrative-delta"]),
    durationMs: 0,
    displayStatus: WORKER_DISPLAY_STATUS.WAITING_AUTHOR,
    bubbleKey: "author-review.WAITING",
    gate: Object.freeze({
      decisionType: "approve-raw",
      targetRef: "CHAPTER_RAW",
      reworkSteps: Object.freeze([
        "write-prose",
        "critic-diagnose",
        "revise",
        "evaluate",
        "narrative-delta",
      ]),
      // The author's change request is itself the material finding for the rework pass.
      reworkScenario: Object.freeze({ hasMaterialFinding: true }),
    }),
  }),
  Object.freeze({
    id: "save-raw",
    stage: "save-raw",
    roomId: "12",
    role: WORKER_ROLE.CONTINUITY,
    dependencies: Object.freeze(["author-review"]),
    durationMs: 2600,
    displayStatus: WORKER_DISPLAY_STATUS.SETTLING,
    bubbleKey: "save-raw.RUNNING",
    produces: Object.freeze({
      type: "CHAPTER_RAW",
      lifecycle: ARTIFACT_LIFECYCLE.RAW,
    }),
  }),
]);

const REVISE_STEPS = Object.freeze([
  Object.freeze({
    id: "intake",
    stage: "intake",
    roomId: "hall",
    role: WORKER_ROLE.COORDINATOR,
    dependencies: Object.freeze([]),
    durationMs: 2400,
    displayStatus: WORKER_DISPLAY_STATUS.RECEIVING,
    bubbleKey: "intake.RUNNING",
  }),
  Object.freeze({
    id: "resolve-source",
    stage: "resolve-source",
    roomId: "03",
    role: WORKER_ROLE.LIBRARIAN,
    dependencies: Object.freeze(["intake"]),
    durationMs: 3600,
    displayStatus: WORKER_DISPLAY_STATUS.READING,
    bubbleKey: "resolve-source.RUNNING",
    blockIf: (scenario) =>
      scenario.missingSource === "chapter-source"
        ? {
            blocked: true,
            reason: "Không xác định được chapter owner / source version theo quy tắc NovelOS.",
          }
        : { blocked: false },
  }),
  Object.freeze({
    id: "scope-intent",
    stage: "scope-intent",
    roomId: "02",
    role: WORKER_ROLE.COORDINATOR,
    dependencies: Object.freeze(["resolve-source"]),
    durationMs: 3000,
    displayStatus: WORKER_DISPLAY_STATUS.ANALYZING,
    bubbleKey: "scope-intent.RUNNING",
  }),
  Object.freeze({
    id: "narrow-fix",
    stage: "narrow-fix",
    roomId: "10",
    role: WORKER_ROLE.REVISER,
    dependencies: Object.freeze(["scope-intent"]),
    durationMs: 3200,
    displayStatus: WORKER_DISPLAY_STATUS.WRITING,
    bubbleKey: "narrow-fix.RUNNING",
    condition: (scenario) =>
      scenario.reviseScope === "narrow"
        ? run()
        : skip("Thay đổi cấu trúc — không sửa hẹp."),
  }),
  Object.freeze({
    id: "structural-analysis",
    stage: "structural-analysis",
    roomId: "09",
    role: WORKER_ROLE.CRITIC,
    dependencies: Object.freeze(["scope-intent"]),
    durationMs: 4000,
    displayStatus: WORKER_DISPLAY_STATUS.ANALYZING,
    bubbleKey: "structural-analysis.RUNNING",
    condition: (scenario) =>
      scenario.reviseScope === "structural"
        ? run()
        : skip("Sửa hẹp — không cần phân tích cấu trúc."),
  }),
  Object.freeze({
    id: "revise-structural",
    stage: "revise-structural",
    roomId: "10",
    role: WORKER_ROLE.REVISER,
    dependencies: Object.freeze(["structural-analysis"]),
    durationMs: 4000,
    displayStatus: WORKER_DISPLAY_STATUS.REVISING,
    bubbleKey: "revise-structural.RUNNING",
    condition: (scenario) => {
      if (scenario.reviseScope !== "structural") {
        return skip("Sửa hẹp — không qua Reviser cấu trúc.");
      }
      return scenario.hasMaterialFinding
        ? run()
        : skip("Không có lỗi thực chất cần xử lý.");
    },
  }),
  Object.freeze({
    id: "continuity-check",
    stage: "continuity-check",
    roomId: "12",
    role: WORKER_ROLE.CONTINUITY,
    dependencies: Object.freeze(["narrow-fix", "revise-structural"]),
    durationMs: 3400,
    displayStatus: WORKER_DISPLAY_STATUS.SETTLING,
    bubbleKey: "continuity-check.RUNNING",
    condition: (scenario) =>
      scenario.changesWorldFacts
        ? run()
        : skip("Không thay đổi world facts — không cần rà continuity."),
  }),
  Object.freeze({
    id: "author-review",
    stage: "author-review",
    roomId: "12",
    role: WORKER_ROLE.CONTINUITY,
    dependencies: Object.freeze(["continuity-check"]),
    durationMs: 0,
    displayStatus: WORKER_DISPLAY_STATUS.WAITING_AUTHOR,
    bubbleKey: "author-review.WAITING",
    gate: Object.freeze({
      decisionType: "approve-revision",
      targetRef: "CHAPTER_REVISION",
      reworkSteps: Object.freeze([
        "narrow-fix",
        "structural-analysis",
        "revise-structural",
        "continuity-check",
      ]),
      reworkScenario: Object.freeze({ hasMaterialFinding: true }),
    }),
  }),
  Object.freeze({
    id: "save-version",
    stage: "save-version",
    roomId: "12",
    role: WORKER_ROLE.CONTINUITY,
    dependencies: Object.freeze(["author-review"]),
    durationMs: 2600,
    displayStatus: WORKER_DISPLAY_STATUS.SETTLING,
    bubbleKey: "save-version.RUNNING",
    // The revision is saved on the same branch as the resolved source — never PUBLIC.
    produces: Object.freeze({
      type: "CHAPTER_REVISION",
      lifecycle: (scenario) =>
        scenario.sourceBranch === "EDIT"
          ? ARTIFACT_LIFECYCLE.EDIT
          : ARTIFACT_LIFECYCLE.RAW,
    }),
  }),
]);

const OUTLINE_STEPS = Object.freeze([
  Object.freeze({
    id: "intake",
    stage: "intake",
    roomId: "hall",
    role: WORKER_ROLE.COORDINATOR,
    dependencies: Object.freeze([]),
    durationMs: 2400,
    displayStatus: WORKER_DISPLAY_STATUS.RECEIVING,
    bubbleKey: "intake.RUNNING",
  }),
  Object.freeze({
    id: "read-parent",
    stage: "read-parent",
    roomId: "03",
    role: WORKER_ROLE.LIBRARIAN,
    dependencies: Object.freeze(["intake"]),
    durationMs: 3800,
    displayStatus: WORKER_DISPLAY_STATUS.READING,
    bubbleKey: "read-parent.RUNNING",
    blockIf: (scenario) =>
      scenario.missingSource === "parent-node"
        ? {
            blocked: true,
            reason: "Node cha chưa có bản CURRENT/APPROVED — không đọc được lineage.",
          }
        : { blocked: false },
  }),
  Object.freeze({
    id: "define-deliverable",
    stage: "define-deliverable",
    roomId: "06",
    role: WORKER_ROLE.ARCHITECT,
    dependencies: Object.freeze(["read-parent"]),
    durationMs: 3600,
    displayStatus: WORKER_DISPLAY_STATUS.PLANNING,
    bubbleKey: "define-deliverable.RUNNING",
  }),
  Object.freeze({
    id: "link-sources",
    stage: "link-sources",
    roomId: "05",
    role: WORKER_ROLE.RESEARCHER,
    dependencies: Object.freeze(["define-deliverable"]),
    durationMs: 3200,
    displayStatus: WORKER_DISPLAY_STATUS.RESEARCHING,
    bubbleKey: "link-sources.RUNNING",
    condition: (scenario) =>
      scenario.needsExtraSources
        ? run()
        : skip("Không cần nguồn bổ sung ở level mới."),
  }),
  Object.freeze({
    id: "draft-proposal",
    stage: "draft-proposal",
    roomId: "06",
    role: WORKER_ROLE.ARCHITECT,
    dependencies: Object.freeze(["link-sources"]),
    durationMs: 4200,
    displayStatus: WORKER_DISPLAY_STATUS.PLANNING,
    bubbleKey: "draft-proposal.RUNNING",
  }),
  Object.freeze({
    id: "validate-proposal",
    stage: "validate-proposal",
    roomId: "06",
    role: WORKER_ROLE.ARCHITECT,
    dependencies: Object.freeze(["draft-proposal"]),
    durationMs: 3400,
    displayStatus: WORKER_DISPLAY_STATUS.PLANNING,
    bubbleKey: "validate-proposal.RUNNING",
    // Diagnostics are warnings attached to the step — never hard blockers (§3.3).
    diagnostics: (scenario) => scenario.outlineDiagnostics ?? [],
  }),
  Object.freeze({
    id: "author-review",
    stage: "author-review",
    roomId: "06",
    role: WORKER_ROLE.ARCHITECT,
    dependencies: Object.freeze(["validate-proposal"]),
    durationMs: 0,
    displayStatus: WORKER_DISPLAY_STATUS.WAITING_AUTHOR,
    bubbleKey: "author-review.WAITING",
    gate: Object.freeze({
      decisionType: "approve-outline",
      targetRef: "OUTLINE_PROPOSAL",
      reworkSteps: Object.freeze(["draft-proposal", "validate-proposal"]),
      reworkScenario: Object.freeze({}),
    }),
  }),
  Object.freeze({
    id: "re-read-current",
    stage: "re-read-current",
    roomId: "03",
    role: WORKER_ROLE.LIBRARIAN,
    dependencies: Object.freeze(["author-review"]),
    durationMs: 3200,
    displayStatus: WORKER_DISPLAY_STATUS.READING,
    bubbleKey: "re-read-current.RUNNING",
  }),
  Object.freeze({
    id: "chapterize-decision",
    stage: "chapterize-decision",
    roomId: "06",
    role: WORKER_ROLE.ARCHITECT,
    dependencies: Object.freeze(["re-read-current"]),
    durationMs: 2800,
    displayStatus: WORKER_DISPLAY_STATUS.PLANNING,
    bubbleKey: "chapterize-decision.RUNNING",
    condition: (scenario) =>
      scenario.chapterizeRequested || scenario.branchDeepEnough
        ? run()
        : skip("Chưa chapterize — branch chưa đủ sâu và chưa được yêu cầu."),
  }),
]);

export const WORKFLOW_DEFINITIONS = Object.freeze({
  [WORKFLOW_KIND.WRITE]: Object.freeze({
    kind: WORKFLOW_KIND.WRITE,
    titleVi: "Viết chương mới",
    titleEn: "Write a new chapter",
    steps: WRITE_STEPS,
  }),
  [WORKFLOW_KIND.REVISE]: Object.freeze({
    kind: WORKFLOW_KIND.REVISE,
    titleVi: "Sửa chương",
    titleEn: "Revise a chapter",
    steps: REVISE_STEPS,
  }),
  [WORKFLOW_KIND.OUTLINE]: Object.freeze({
    kind: WORKFLOW_KIND.OUTLINE,
    titleVi: "Phát triển dàn ý",
    titleEn: "Develop an outline",
    steps: OUTLINE_STEPS,
  }),
});

export function getWorkflowDefinition(kind) {
  const definition = WORKFLOW_DEFINITIONS[kind];
  if (!definition) throw new Error(`Unknown workflow kind: ${kind}`);
  return definition;
}

/**
 * Demo scenarios. Each scenario is a named set of facts the step conditions
 * read; the engine derives skips, blocks and branches from them. Nothing here
 * is presented as production NovelOS state — every run is labelled DEMO.
 */
export const DEMO_SCENARIOS = Object.freeze([
  Object.freeze({
    id: "write-standard",
    kind: WORKFLOW_KIND.WRITE,
    labelVi: "Viết chương — đầy đủ",
    labelEn: "Write chapter — full pipeline",
    descriptionVi: "Có khoảng trống cần nghiên cứu, có chia cảnh, có material finding.",
    descriptionEn: "Research gap, scene breakdown and a material finding.",
    context: Object.freeze({
      hasCreativeGap: true,
      gapKind: "research",
      needsScenePlan: true,
      criticWaived: false,
      hasMaterialFinding: true,
      needsEval: true,
    }),
  }),
  Object.freeze({
    id: "write-clean",
    kind: WORKFLOW_KIND.WRITE,
    labelVi: "Viết chương — bản sạch",
    labelEn: "Write chapter — clean draft",
    descriptionVi: "Không gap, không cần chia cảnh, Critic không có material finding.",
    descriptionEn: "No gap, no scene breakdown, no material finding from the Critic.",
    context: Object.freeze({
      hasCreativeGap: false,
      needsScenePlan: false,
      criticWaived: false,
      hasMaterialFinding: false,
      needsEval: false,
    }),
  }),
  Object.freeze({
    id: "write-ideas-gap",
    kind: WORKFLOW_KIND.WRITE,
    labelVi: "Viết chương — thiếu ý tưởng",
    labelEn: "Write chapter — ideas gap",
    descriptionVi: "Khoảng trống là ý tưởng/motif nên tra cứu ở Kho ý tưởng (04).",
    descriptionEn: "The gap is ideas/motifs, so the lookup happens in room 04.",
    context: Object.freeze({
      hasCreativeGap: true,
      gapKind: "ideas",
      needsScenePlan: true,
      criticWaived: false,
      hasMaterialFinding: true,
      needsEval: true,
    }),
  }),
  Object.freeze({
    id: "write-waived-critic",
    kind: WORKFLOW_KIND.WRITE,
    labelVi: "Viết chương — waiver Critic",
    labelEn: "Write chapter — Critic waived",
    descriptionVi: "Tác giả waiver Critic nên Critic và Reviser đều được bỏ qua hợp lệ.",
    descriptionEn: "The author waived the Critic, so Critic and Reviser are validly skipped.",
    context: Object.freeze({
      hasCreativeGap: true,
      gapKind: "research",
      needsScenePlan: true,
      criticWaived: true,
      hasMaterialFinding: false,
      needsEval: true,
    }),
  }),
  Object.freeze({
    id: "write-blocked-source",
    kind: WORKFLOW_KIND.WRITE,
    labelVi: "Viết chương — thiếu nguồn",
    labelEn: "Write chapter — missing source",
    descriptionVi: "Thiếu chapter card nên bước đọc lineage bị BLOCKED, workflow dừng lại.",
    descriptionEn: "The chapter card is missing, so the lineage read blocks and the run stops.",
    context: Object.freeze({
      missingSource: "chapter-card",
      hasCreativeGap: true,
      gapKind: "research",
      needsScenePlan: true,
      criticWaived: false,
      hasMaterialFinding: true,
      needsEval: true,
    }),
  }),
  Object.freeze({
    id: "revise-narrow",
    kind: WORKFLOW_KIND.REVISE,
    labelVi: "Sửa chương — sửa hẹp",
    labelEn: "Revise chapter — narrow fix",
    descriptionVi: "Chỉ sửa lỗi diễn đạt trên bản RAW, không ép full pipeline, không đổi world facts.",
    descriptionEn: "A narrow wording fix on the RAW branch — no full pipeline, no world-fact change.",
    context: Object.freeze({
      reviseScope: "narrow",
      changesWorldFacts: false,
      sourceBranch: "RAW",
      sourceVersion: "RAW@rev3",
    }),
  }),
  Object.freeze({
    id: "revise-structural",
    kind: WORKFLOW_KIND.REVISE,
    labelVi: "Sửa chương — đổi cấu trúc",
    labelEn: "Revise chapter — structural change",
    descriptionVi: "Thay đổi cấu trúc/sự kiện trên bản EDIT, có lỗi thực chất, đổi world facts.",
    descriptionEn: "A structural change on the EDIT branch with a material finding and world-fact changes.",
    context: Object.freeze({
      reviseScope: "structural",
      hasMaterialFinding: true,
      changesWorldFacts: true,
      sourceBranch: "EDIT",
      sourceVersion: "EDIT@rev1",
    }),
  }),
  Object.freeze({
    id: "revise-blocked-source",
    kind: WORKFLOW_KIND.REVISE,
    labelVi: "Sửa chương — không rõ bản nguồn",
    labelEn: "Revise chapter — source unclear",
    descriptionVi: "Không xác định được chapter owner / source version nên workflow bị BLOCKED.",
    descriptionEn: "The chapter owner and source version cannot be resolved, so the run blocks.",
    context: Object.freeze({
      missingSource: "chapter-source",
      reviseScope: "narrow",
      changesWorldFacts: false,
      sourceBranch: "RAW",
    }),
  }),
  Object.freeze({
    id: "outline-standard",
    kind: WORKFLOW_KIND.OUTLINE,
    labelVi: "Dàn ý — tiêu chuẩn",
    labelEn: "Outline — standard",
    descriptionVi: "Cần nguồn bổ sung, validate sạch, chưa chapterize.",
    descriptionEn: "Extra sources needed, clean validation, no chapterization yet.",
    context: Object.freeze({
      needsExtraSources: true,
      outlineDiagnostics: [],
      chapterizeRequested: false,
      branchDeepEnough: false,
    }),
  }),
  Object.freeze({
    id: "outline-diagnostics",
    kind: WORKFLOW_KIND.OUTLINE,
    labelVi: "Dàn ý — có cảnh báo",
    labelEn: "Outline — with warnings",
    descriptionVi: "Validate phát ra cảnh báo EVENT_AS_L2_PHASE và CHAPTERIZATION_TOO_EARLY — cảnh báo, không chặn.",
    descriptionEn: "Validation raises EVENT_AS_L2_PHASE and CHAPTERIZATION_TOO_EARLY warnings — warnings, not blockers.",
    context: Object.freeze({
      needsExtraSources: false,
      outlineDiagnostics: ["EVENT_AS_L2_PHASE", "CHAPTERIZATION_TOO_EARLY"],
      chapterizeRequested: false,
      branchDeepEnough: false,
    }),
  }),
  Object.freeze({
    id: "outline-chapterize",
    kind: WORKFLOW_KIND.OUTLINE,
    labelVi: "Dàn ý — chapterize",
    labelEn: "Outline — chapterize",
    descriptionVi: "Branch đủ sâu nên bước chapterize chạy và CHAPTER_OUTLINE được xét riêng.",
    descriptionEn: "The branch is deep enough, so the chapterize step runs as its own deliverable.",
    context: Object.freeze({
      needsExtraSources: true,
      outlineDiagnostics: [],
      chapterizeRequested: false,
      branchDeepEnough: true,
    }),
  }),
]);

const SCENARIO_BY_ID = new Map(DEMO_SCENARIOS.map((scenario) => [scenario.id, scenario]));

export function getDemoScenario(scenarioId) {
  const scenario = SCENARIO_BY_ID.get(scenarioId);
  if (!scenario) throw new Error(`Unknown demo scenario: ${scenarioId}`);
  return scenario;
}

export function getDemoScenariosForKind(kind) {
  return DEMO_SCENARIOS.filter((scenario) => scenario.kind === kind);
}
