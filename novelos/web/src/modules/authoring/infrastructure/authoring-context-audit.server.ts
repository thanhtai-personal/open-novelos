import { createHash } from "node:crypto";
import type { AiContextAuditSnapshot, AuthoringProvider, NarrativeCursor } from "@/modules/authoring/domain/authoring.types";

function strings(value: unknown) {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

function numberOrNull(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function sha256(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

export function buildAiContextAuditSnapshot(args: {
  requestId: string;
  chapter: number;
  taskType: "write_chapter" | "prose_revise";
  provider: AuthoringProvider;
  model: string;
  contextFile: string | null;
  context: string;
  manuscript: string;
  selectedText: string;
  instruction: string;
  sceneEnvelopeText: string | undefined;
  graphContextText: string | undefined;
  narrativeCursor: NarrativeCursor;
  graphContextEnvelope: unknown;
}): AiContextAuditSnapshot {
  const graph = record(args.graphContextEnvelope);
  const evidence = Array.isArray(graph.requiredSemanticEvidence) ? graph.requiredSemanticEvidence : [];

  return {
    schemaVersion: "1.0",
    requestId: args.requestId,
    preparedAt: new Date().toISOString(),
    chapter: args.chapter,
    taskType: args.taskType,
    provider: args.provider,
    model: args.model,
    contextFile: args.contextFile,
    contextChars: args.context.length,
    contextSha256: sha256(args.context),
    manuscriptChars: args.manuscript.length,
    manuscriptSha256: sha256(args.manuscript),
    selectionChars: args.selectedText.length,
    selectionSha256: sha256(args.selectedText),
    instructionSha256: sha256(args.instruction),
    sceneEnvelopeSha256: sha256(args.sceneEnvelopeText ?? "undefined"),
    graphContextSha256: sha256(args.graphContextText ?? "undefined"),
    sceneId: args.narrativeCursor.sceneId,
    beatId: args.narrativeCursor.beatId,
    graphContext: {
      schemaVersion: typeof graph.schemaVersion === "string" ? graph.schemaVersion : null,
      anchorNodeIds: strings(graph.anchorNodeIds),
      outlineNodeIds: strings(graph.outlineNodeIds),
      canonNodeIds: strings(graph.canonNodeIds),
      contextNodeIds: strings(graph.contextNodeIds),
      styleNodeIds: strings(graph.styleNodeIds),
      sourcePaths: strings(graph.sourcePaths),
      requiredSourcePaths: strings(graph.requiredSourcePaths),
      edgeIds: strings(graph.edgeIds),
      knowledgeVersion: numberOrNull(graph.knowledgeVersion),
      contextChapter: numberOrNull(graph.contextChapter),
      valid: typeof graph.valid === "boolean" ? graph.valid : null,
      errors: strings(graph.errors),
      semanticEvidence: evidence.map((item) => {
        const row = record(item);
        return {
          id: typeof row.id === "string" ? row.id : "",
          kind: typeof row.kind === "string" ? row.kind : "",
          label: typeof row.label === "string" ? row.label : "",
          distance: numberOrNull(row.distance),
          ownerSources: strings(row.ownerSources),
        };
      }).filter((item) => Boolean(item.id)),
    },
  };
}
