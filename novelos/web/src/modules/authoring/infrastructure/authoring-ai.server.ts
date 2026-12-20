import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import type { AiEditorSuggestion, AuthoringProvider } from "@/modules/authoring/domain/authoring.types";
import { resolveAuthorConversationLanguage, shouldApplyAuthorConversationSkill } from "@/modules/authoring/domain/author-conversation-policy.mjs";
import {
  isAuthorAiEditingRequest,
  parseAuthorAiResponse,
} from "@/modules/authoring/domain/author-ai-response-policy.mjs";
import { assertLocalMode } from "@/modules/authoring/infrastructure/authoring-local-mode.server";
import { novelOsAppRoot, resolveWorkspaceProject, safeWorkspacePath } from "@/shared/server/project-workspace";
import {
  activeAuthorAiRuns,
  createAuthorAiRevisionServer,
  runEngine,
  saveAuthorDraftServer,
} from "@/modules/authoring/infrastructure/authoring-core.server";
import { buildAiContextAuditSnapshot } from "@/modules/authoring/infrastructure/authoring-context-audit.server";
import {
  providerText,
  providerVietnameseText,
  selectedProviderConfig,
  stripJsonFence,
  type ProviderCfg,
} from "@/modules/authoring/infrastructure/authoring-ai-provider.server";
import {
  getChapterScenePlanServer,
  normalizeChapterScenePlan,
  persistChapterScenePlanServer,
} from "@/modules/authoring/infrastructure/scene-plan.server";
import { draftChapterRegistryRowServer } from "@/modules/studio/infrastructure/chapter-registry.server";
import { AUTHOR_COLLABORATION_CONTRACT } from "@novelos/root/shared/author-collaboration-contract.mjs";
import {
  completeCorrectionExperienceServer,
  createPendingCorrectionExperienceServer,
  failCorrectionExperienceServer,
} from "@/modules/authoring/infrastructure/correction-experience-outbox.server";
import {
  proseReviewCycleEvidence,
  maxAiCriticReviserPasses,
  needsAiProseRevision,
} from "@novelos/root/engine/lib/ai-prose-review-cycle.mjs";
import { finalizeProseWithRollback } from "@novelos/root/engine/lib/vietnamese-final-pass.mjs";

type DirectProviderCriticResult = {
  pass: boolean;
  severity: string;
  issues: string[];
  strengths: string[];
  revisionInstructions: string[];
};

function parseDirectProviderCritic(value: string): DirectProviderCriticResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(stripJsonFence(value));
  } catch {
    throw new Error("AI_CRITIC_RESPONSE_INVALID");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("AI_CRITIC_RESPONSE_INVALID");
  }
  const row = parsed as Record<string, unknown>;
  const strings = (input: unknown) => Array.isArray(input)
    ? input.map((item) => String(item ?? "").trim()).filter(Boolean).slice(0, 20)
    : [];
  return {
    pass: row.pass === true,
    severity: String(row.severity ?? "unknown").trim().toLowerCase(),
    issues: strings(row.issues),
    strengths: strings(row.strengths),
    revisionInstructions: strings(row.revisionInstructions),
  };
}

async function ignoreCorrectionExperienceWrite(write: () => Promise<unknown>) {
  try {
    await write();
  } catch {
    // Learning persistence is best-effort locally and must never replace the
    // author-facing AI result or error.
  }
}

export async function testAiProviderServer(
  projectId: string,
  provider: AuthoringProvider,
  apiKey = "",
  override: { model?: string; baseUrl?: string } = {},
) {
  assertLocalMode();
  const configured = await selectedProviderConfig(projectId, provider, apiKey);
  const cfg: ProviderCfg = {
    ...configured,
    ...(override.model?.trim() ? { model: override.model.trim() } : {}),
    ...(provider === "ollama" && override.baseUrl?.trim() ? { baseUrl: override.baseUrl.trim() } : {}),
  };
  const started = Date.now();
  const result = await providerText(cfg, [{ role: "user", content: "Chỉ trả lời đúng một từ: OK" }]);
  return { ok: Boolean(result.content), provider, model: cfg.model, latencyMs: Date.now() - started };
}

export async function chatWithAuthorAiServer(args: {
  projectId: string;
  requestId: string;
  provider?: AuthoringProvider;
  model?: string;
  apiKey?: string;
  chapter: number;
  draftPath: string;
  content: string;
  selectionStart: number;
  selectionEnd: number;
  selectedText?: string;
  message: string;
  messageIsPreset?: boolean;
  conversationLanguage?: string;
  /** Language of resulting prose, not the language used to talk to the author. */
  outputLanguage?: string;
  authorConversationEnabled: boolean;
}): Promise<AiEditorSuggestion> {
  assertLocalMode();
  if (!/^[A-Za-z0-9._:-]{8,200}$/.test(args.requestId)) throw new Error("INVALID_AI_REQUEST_ID");

  const previous = activeAuthorAiRuns.get(args.requestId);
  previous?.controller.abort(new Error("AI_RUN_REPLACED"));
  const controller = new AbortController();
  activeAuthorAiRuns.set(args.requestId, { projectId: args.projectId, controller });
  const selected = String(args.selectedText ?? "").trim()
    || (args.selectionEnd > args.selectionStart ? args.content.slice(args.selectionStart, args.selectionEnd) : "");
  const wantsContinuation = !selected && /(?:viết tiếp|viet tiep|nối trực tiếp|noi truc tiep|viết thêm|viet them|làm thay|lam thay)/i.test(args.message);
  const taskType = wantsContinuation ? "write_chapter" as const : "prose_revise" as const;
  const shouldCaptureCorrection = taskType === "prose_revise"
    && isAuthorAiEditingRequest(args.message, Boolean(selected));
  const boundedAuthorPrompt = args.message.slice(0, 20_000);
  const authorPromptTruncated = boundedAuthorPrompt.length < args.message.length;
  let correctionFinalized = false;

  try {
    await saveAuthorDraftServer(args.projectId, args.draftPath, args.content);
    if (controller.signal.aborted) throw controller.signal.reason ?? new Error("AI_RUN_CANCELLED");

    if (shouldCaptureCorrection) {
      await ignoreCorrectionExperienceWrite(() => createPendingCorrectionExperienceServer(args.projectId, {
        requestId: args.requestId,
        taskType,
        documentKind: "CHAPTER_PROSE",
        sourceRef: args.draftPath,
        provider: args.provider ?? null,
        model: args.model?.trim() || null,
        authorPrompt: boundedAuthorPrompt,
        isTruncated: authorPromptTruncated,
      }));
    }
    const prepared = await runEngine(args.projectId, [
      "task", "prepare",
      "--task", taskType,
      "--chapter", `chapter-${String(args.chapter).padStart(4, "0")}`,
      "--require-graph-context",
      "--query", args.message,
    ], 240_000, controller.signal) as Record<string, any>;

    if (prepared?.ok === false) throw new Error(`NovelOS chặn AI viết: ${(prepared.blocked ?? []).join(" | ")}`);

    if (controller.signal.aborted) throw controller.signal.reason ?? new Error("AI_RUN_CANCELLED");
    const { root, project } = await resolveWorkspaceProject(args.projectId);
    const conversationLanguage = resolveAuthorConversationLanguage({
      message: args.message,
      messageIsPreset: args.messageIsPreset,
      conversationLanguage: args.conversationLanguage,
      projectDefaultLanguage: project.defaultLanguage ?? project.language,
    });
    const conversationSkill = shouldApplyAuthorConversationSkill(conversationLanguage, args.authorConversationEnabled)
      ? await fsp.readFile(path.join(novelOsAppRoot(), "skills", "vietnamese-author-conversation", "SKILL.md"), "utf8")
      : "";
    const contextFileRelative = prepared?.contextFile ? String(prepared.contextFile) : null;
    const contextFile = contextFileRelative ? safeWorkspacePath(root, contextFileRelative) : null;
    const context = contextFile && fs.existsSync(contextFile) ? (await fsp.readFile(contextFile, "utf8")).slice(0, 55_000) : "";
    const cfg = await selectedProviderConfig(args.projectId, args.provider, args.apiKey ?? "", wantsContinuation ? "writer" : "revise", args.model ?? "");
    const scenePlan = await getChapterScenePlanServer(args.projectId, args.chapter);
    const currentScene = scenePlan.scenes.find((scene) => scene.id === scenePlan.cursor.sceneId) ?? null;
    const currentBeat = currentScene?.beats.find((beat) => beat.id === scenePlan.cursor.beatId) ?? null;
    const sceneEnvelope = {
      chapter: scenePlan.chapter,
      cursor: scenePlan.cursor,
      scene: currentScene ? {
        id: currentScene.id,
        title: currentScene.title,
        pov: currentScene.pov,
        location: currentScene.location,
        timeAnchor: currentScene.timeAnchor,
        purpose: currentScene.purpose,
        entryState: currentScene.entryState,
        characterDesire: currentScene.characterDesire,
        resistance: currentScene.resistance,
        turn: currentScene.turn,
        exitState: currentScene.exitState,
        status: currentScene.status,
        beats: currentScene.beats,
      } : null,
      currentBeat,
    };
    const sceneEnvelopeText = JSON.stringify(sceneEnvelope, null, 2);
    const graphContextText = JSON.stringify(prepared?.graphContextEnvelope ?? null, null, 2);
    const contextAudit = buildAiContextAuditSnapshot({
      requestId: args.requestId,
      chapter: args.chapter,
      taskType,
      provider: cfg.provider,
      model: cfg.model,
      contextFile: contextFileRelative,
      context,
      manuscript: args.content.slice(0, 60_000),
      selectedText: selected,
      instruction: args.message,
      sceneEnvelopeText,
      graphContextText,
      narrativeCursor: scenePlan.cursor,
      graphContextEnvelope: prepared?.graphContextEnvelope,
    });

    const schema = `{"message":"giải thích ngắn cho tác giả","operation":"none|replace_selection|replace_document|append","text":"nội dung thay thế hoặc nội dung nối thêm","learning":null|{"analysis":{"summary":"phân tích yêu cầu sửa và vấn đề cốt lõi","issueTypes":["nhóm lỗi cụ thể"],"lessons":["kinh nghiệm có thể tái sử dụng"]},"changes":[{"type":"nhóm thay đổi","location":"vị trí ngắn gọn","before":"trích đoạn trước khi sửa","after":"trích đoạn sau khi sửa","reason":"lý do thay đổi"}]}}`;
    const editorMessages = [
      {
        role: "system",
        content: `Bạn là biên tập viên cộng tác trong NovelOS. Repo/context là nguồn sự thật. Không tự đổi canon. ${AUTHOR_COLLABORATION_CONTRACT}\n\nKhi có NARRATIVE CURSOR, Scene và Beat hiện tại là cấu trúc sáng tác có thẩm quyền: không được tự nhảy sang scene sau, bỏ qua beat chưa hoàn tất, hoặc coi prose file/chunk là một scene mới. Khi viết tiếp với currentBeat, bắt đầu đúng khoảnh khắc bản thảo đang dừng và ưu tiên hoàn thành currentBeat; chỉ tiến sang beat kế tiếp nếu currentBeat đã thực sự đạt outcome trong prose. Nếu chưa có Scene/Beat hiện tại, hãy viết tiếp dựa trên prose, context và yêu cầu của tác giả; thiếu plan không phải lỗi và không được chặn thao tác. WORKFLOW WARNING, readiness warning, chapter chưa settle, outline chưa READY hoặc thiếu scene plan chỉ là thông tin thận trọng: tuyệt đối không dùng chúng để hoãn, từ chối, hoặc nói rằng chưa thực hiện revision prose. Khi tác giả yêu cầu sửa, hãy thực hiện revision trong phạm vi prose hiện có và trả JSON duy nhất theo schema ${schema}. operation=replace_selection khi có đoạn bôi đen; replace_document chỉ khi tác giả yêu cầu sửa toàn chương; append khi tác giả yêu cầu viết tiếp, viết thêm hoặc “làm thay” mà không có đoạn bôi đen; none chỉ khi tác giả thực sự hỏi/trao đổi và không yêu cầu thay đổi bản thảo. text phải là prose sẵn để chèn, không kèm giải thích. Với replace_selection hoặc replace_document, learning phải phân tích chính yêu cầu sửa, giữ chi tiết đặc thù của truyện và chỉ chọn tối đa 50 thay đổi tiêu biểu; không sao chép toàn bộ bản thảo mới vào changes. Với none hoặc append, trả learning=null. ${conversationSkill ? `GIAO TIẾP VỚI TÁC GIẢ:\n${conversationSkill}` : "Tôn trọng ngôn ngữ của yêu cầu hiện tại trong trường message. Giữ ngôn ngữ bản thảo trong trường text theo yêu cầu sáng tác; không tự dịch prose chỉ vì đổi ngôn ngữ hội thoại."}`,
      },
      {
        role: "user",
        content: `YÊU CẦU TÁC GIẢ:\n${args.message}\n\nNARRATIVE CURSOR / SCENE-BEAT PLAN:\n${sceneEnvelopeText}\n\nGRAPH CONTEXT ENVELOPE / PHONG CÁCH:\n${graphContextText}\n\nĐOẠN ĐANG CHỌN:\n${selected || "(không chọn đoạn)"}\n\nBẢN THẢO HIỆN TẠI:\n${args.content.slice(0, 60_000)}\n\nCONTEXT NOVELOS:\n${context}`,
      },
    ];
    const requiresDocumentChange = isAuthorAiEditingRequest(args.message, Boolean(selected));
    const askProvider = conversationLanguage === "vi" ? providerVietnameseText : providerText;
    let answerResult = await askProvider(cfg, editorMessages, controller.signal);
    let parsed = parseAuthorAiResponse(answerResult.content);

    if (!parsed || (requiresDocumentChange && parsed.suggestion.operation === "none")) {
      answerResult = await askProvider(cfg, [
        ...editorMessages,
        { role: "assistant", content: answerResult.content },
        {
          role: "user",
          content: `Bản trả lời trước không hợp lệ vì không phải JSON editor có thể thực thi, hoặc đã trả operation=none cho một yêu cầu chỉnh sửa. Hãy làm đúng yêu cầu tác giả ngay bây giờ. Cảnh báo workflow/chưa settle không phải lý do từ chối. Chỉ trả JSON theo schema ${schema}; nếu yêu cầu là sửa prose thì operation không được là none và text phải có prose sẵn để chèn.`,
        },
      ], controller.signal);
      parsed = parseAuthorAiResponse(answerResult.content);
    }

    if (controller.signal.aborted) throw controller.signal.reason ?? new Error("AI_RUN_CANCELLED");
    if (!parsed || (requiresDocumentChange && parsed.suggestion.operation === "none")) {
      if (shouldCaptureCorrection) {
        await ignoreCorrectionExperienceWrite(() => failCorrectionExperienceServer(
          args.projectId,
          args.requestId,
          "INVALID_AI_RESPONSE",
        ));
        correctionFinalized = true;
      }
      return {
        message: "AI trả về sai định dạng sau hai lượt. Bản thảo chưa bị thay đổi; hãy thử lại yêu cầu.",
        operation: "none",
        text: "",
        provider: cfg.provider,
        model: cfg.model,
        usage: answerResult.usage,
        revisionId: null,
        contextAudit,
      };
    }

    let proseReview: AiEditorSuggestion["proseReview"] = null;
    let vietnameseFinalEvidence: AiEditorSuggestion["vietnameseFinal"] = null;
    if (requiresDocumentChange && parsed.suggestion.operation !== "none") {
      const criticCfg = await selectedProviderConfig(
        args.projectId,
        args.provider,
        args.apiKey ?? "",
        "critic",
        args.model ?? "",
      );
      const reviserCfg = await selectedProviderConfig(
        args.projectId,
        args.provider,
        args.apiKey ?? "",
        "revise",
        args.model ?? "",
      );
      const proseReviewCycles: NonNullable<AiEditorSuggestion["proseReview"]>["cycles"] = [];
      let reviewedText = parsed.suggestion.text.trim();
      if (!reviewedText) throw new Error("AI_REVISER_EMPTY_PROSE");

      const diagnose = async (text: string, cycle: number | "final") => {
        const result = await askProvider(criticCfg, [
          {
            role: "system",
            content: "You are the NovelOS Critic in DIAGNOSE mode. Do not rewrite prose. Return JSON only: {\"pass\":boolean,\"severity\":\"none|low|medium|high|critical\",\"issues\":[string],\"strengths\":[string],\"revisionInstructions\":[string]}.",
          },
          {
            role: "user",
            content: `Cycle: ${cycle}. Check the proposed prose against the author request, current manuscript, narrative cursor, and NovelOS context.\n\nAUTHOR REQUEST:\n${args.message}\n\nCURRENT MANUSCRIPT:\n${args.content.slice(0, 60_000)}\n\nPROPOSED PROSE:\n${text}\n\nNARRATIVE CURSOR:\n${sceneEnvelopeText}\n\nGRAPH CONTEXT:\n${graphContextText}\n\nNOVELOS CONTEXT:\n${context}`,
          },
        ], controller.signal);
        return parseDirectProviderCritic(result.content);
      };

      const maxPasses = maxAiCriticReviserPasses();
      let finalCritic = await diagnose(reviewedText, "final");
      for (let cycle = 1; cycle <= maxPasses && needsAiProseRevision(finalCritic); cycle += 1) {
        const critic = finalCritic;
        const revised = await askProvider(reviserCfg, [
          {
            role: "system",
            content: "You are the NovelOS Reviser in REWRITE mode. Apply only diagnosed issues while preserving canon, author intent, operation scope, POV, tense, and Vietnamese language. Return only the complete revised prose.",
          },
          {
            role: "user",
            content: `AUTHOR REQUEST:\n${args.message}\n\nCRITIC DIAGNOSIS:\n${JSON.stringify(critic, null, 2)}\n\nPROSE TO REWRITE:\n${reviewedText}`,
          },
        ], controller.signal);
        const nextText = stripJsonFence(revised.content).trim();
        if (!nextText) throw new Error("AI_REVISER_EMPTY_PROSE");
        if (nextText === reviewedText) throw new Error(`AI_REVISER_DID_NOT_REWRITE_CYCLE_${cycle}`);
        reviewedText = nextText;
        proseReviewCycles.push(proseReviewCycleEvidence({ cycle, critic }));
        finalCritic = await diagnose(reviewedText, "final");
      }

      const criticalIssuesRemaining = needsAiProseRevision(finalCritic);
      proseReview = {
        cycles: proseReviewCycles,
        finalCritic: {
          mode: "DIAGNOSE",
          pass: finalCritic.pass,
          issues: finalCritic.issues,
          severity: finalCritic.severity,
        },
        criticalIssuesRemaining,
        publicationReady: !criticalIssuesRemaining,
      };
      // A separate last craft application, not another Critic/Reviser cycle.
      // Suggested prose is only returned to the editor; no World State mutation.
      const proseOutputLanguage = args.outputLanguage?.trim().toLowerCase()
        || (/[\u00c0-\u024f\u1e00-\u1eff]/u.test(reviewedText) ? "vi"
          : /[a-z]{3,}/iu.test(reviewedText) ? "en" : conversationLanguage);
      if (/^(?:vi|vietnamese)(?:$|[-_])/iu.test(proseOutputLanguage)) {
        const vietnameseSkill = await fsp.readFile(
          path.join(novelOsAppRoot(), "skills", "vietnamese-native-prose", "SKILL.md"), "utf8",
        );
        const polished = await askProvider(reviserCfg, [
          { role: "system", content:
            "VIETNAMESE_FINAL / POLISH. Last content-mutating skill before runtime checks. " +
            "Fix only natural Vietnamese diction, punctuation, register, addressing and rhythm. " +
            "Do not change plot, names, numbers, POV, relationships, power, causal events or facts. " +
            "If clean, return exact prose unchanged. Return prose only.\\n" +
            vietnameseSkill.slice(0, 10000) },
          { role: "user", content:
            `SOURCE/PROJECT CONTEXT:\\n${context}\\n\\nPROSE:\\n${reviewedText}` },
        ], controller.signal);
        const result = finalizeProseWithRollback({
          before: reviewedText,
          proposed: stripJsonFence(polished.content).trim(),
          language: proseOutputLanguage,
        });
        reviewedText = result.prose;
        vietnameseFinalEvidence = result.evidence;
      }
      parsed.suggestion.text = reviewedText;
    }

    if (shouldCaptureCorrection) {
      await ignoreCorrectionExperienceWrite(() => completeCorrectionExperienceServer(args.projectId, {
        requestId: args.requestId,
        provider: cfg.provider,
        model: cfg.model,
        status: parsed.learningStatus,
        analysis: parsed.learning?.analysis ?? null,
        changeSet: parsed.learning?.changes ?? null,
        isTruncated: authorPromptTruncated || parsed.isTruncated,
        failureCode: parsed.learningStatus === "CAPTURED" ? null : `LEARNING_${parsed.learningStatus}`,
      }));
      correctionFinalized = true;
    }

    const operation = parsed.suggestion.operation as AiEditorSuggestion["operation"];
    const revisionId = operation !== "none"
      ? await createAuthorAiRevisionServer(args.projectId, args.draftPath, args.content)
      : null;
    return {
      message: parsed.suggestion.message,
      operation,
      text: parsed.suggestion.text,
      provider: cfg.provider,
      model: cfg.model,
      usage: answerResult.usage,
      revisionId,
      contextAudit,
      proseReview,
      vietnameseFinal: vietnameseFinalEvidence,
    };
  } catch (caught) {
    if (shouldCaptureCorrection && !correctionFinalized) {
      await ignoreCorrectionExperienceWrite(() => failCorrectionExperienceServer(
        args.projectId,
        args.requestId,
        controller.signal.aborted ? "AI_RUN_CANCELLED" : "AI_REQUEST_FAILED",
      ));
    }
    if (controller.signal.aborted) throw new Error("AI_RUN_CANCELLED");
    throw caught;
  } finally {
    if (activeAuthorAiRuns.get(args.requestId)?.controller === controller) activeAuthorAiRuns.delete(args.requestId);
  }
}


export async function generateChapterScenePlanServer(args: {
  projectId: string;
  provider?: AuthoringProvider;
  model?: string;
  apiKey?: string;
  chapter: number;
  instruction?: string;
}) {
  assertLocalMode();
  const registryCard = await draftChapterRegistryRowServer(args.projectId, args.chapter);
  if (!registryCard) {
    throw new Error(`AI_WORKFLOW_BLOCKED: Chapter ${args.chapter} requires a current chapter card before AI scene planning.`);
  }
  const card = registryCard;

  const prepareArgs = [
    "task", "prepare",
    "--task", "write_chapter",
    "--chapter", `chapter-${String(args.chapter).padStart(4, "0")}`,
    "--require-graph-context",
    "--query", args.instruction?.trim() || `Phân rã Chương ${args.chapter} thành scene và beat có thể viết tuần tự.`,
  ];
  const prepared = await runEngine(args.projectId, prepareArgs, 240_000) as Record<string, any>;
  if (prepared?.ok === false) throw new Error(`NovelOS chặn lập scene plan: ${(prepared.blocked ?? []).join(" | ")}`);

  const { root } = await resolveWorkspaceProject(args.projectId);
  const contextFile = prepared?.contextFile ? safeWorkspacePath(root, String(prepared.contextFile)) : null;
  const context = contextFile && fs.existsSync(contextFile) ? (await fsp.readFile(contextFile, "utf8")).slice(0, 60_000) : "";
  const current = await getChapterScenePlanServer(args.projectId, args.chapter);
  const cfg = await selectedProviderConfig(args.projectId, args.provider, args.apiKey ?? "", "scenePlan", args.model ?? "");

  const shape = `{
    "scenes":[{
      "title":"tên cảnh",
      "pov":"POV",
      "location":"địa điểm",
      "timeAnchor":"mốc thời gian liên tục",
      "purpose":"mục đích dramatic",
      "entryState":"trạng thái vào cảnh",
      "characterDesire":"nhân vật POV muốn gì",
      "resistance":"lực cản",
      "turn":"điểm đổi hướng",
      "exitState":"trạng thái ra cảnh",
      "characterIds":["ID nếu biết"],
      "canonNodeIds":["chỉ ID có trong graph context"],
      "status":"planned",
      "beats":[{
        "type":"action|reaction|dialogue|revelation|decision|reversal|escalation",
        "intent":"điều phải xảy ra trên trang",
        "outcome":"trạng thái cụ thể sau beat",
        "characterIds":[],
        "canonNodeIds":[],
        "status":"planned",
        "locked":false
      }]
    }]
  }`;

  const result = await providerVietnameseText(cfg, [
    {
      role: "system",
      content: `Bạn là Chapter Scene Architect của NovelOS. Hãy phân rã chapter card thành 1-8 scene thực sự theo time/place/POV và dramatic turn; mỗi scene có 2-10 beat tuần tự. Scene KHÔNG phải prose chunk. Không tạo time skip hoặc đổi địa điểm vô cớ. Beat phải cụ thể, có outcome quan sát được, không phải câu mô tả chung chung. Không tự thêm canon. canonNodeIds chỉ được lấy từ graph context. Trả JSON duy nhất theo shape ${shape}.`,
    },
    {
      role: "user",
      content: `CHAPTER CARD:\n${JSON.stringify(card, null, 2)}\n\nGRAPH CONTEXT ENVELOPE:\n${JSON.stringify(prepared?.graphContextEnvelope ?? null, null, 2)}\n\nSCENE PLAN HIỆN TẠI (chỉ tham khảo, có thể cấu trúc lại):\n${JSON.stringify(current, null, 2)}\n\nYÊU CẦU TÁC GIẢ:\n${args.instruction?.trim() || "Không có."}\n\nCONTEXT NOVELOS:\n${context}`,
    },
  ]);

  let parsed: any;
  try {
    parsed = JSON.parse(stripJsonFence(result.content));
  } catch {
    throw new Error("AI không trả scene plan JSON hợp lệ.");
  }
  const plan = normalizeChapterScenePlan({
    title: card.title,
    source: "ai",
    scenes: Array.isArray(parsed?.scenes) ? parsed.scenes : [],
  }, args.chapter, card.title);
  const saved = await persistChapterScenePlanServer(args.projectId, args.chapter, plan, "ai");
  return {
    plan: saved,
    provider: cfg.provider,
    model: cfg.model,
    usage: result.usage,
  };
}
