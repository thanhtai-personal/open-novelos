import { authenticatedApiRequest } from "@/modules/auth/infrastructure/auth.gateway";
import type { CorrectionExperienceOutboxRecord } from "@/modules/authoring/domain/correction-experience-outbox-policy.mjs";
import type { CorrectionCaptureAttempt } from "@/modules/authoring/domain/correction-experience-sync-policy.mjs";

type CaptureResponse = {
  id: string | null;
  requestId: string;
  captureStatus: CorrectionExperienceOutboxRecord["status"];
  updatedAt: string;
  skipped?: boolean;
  reason?: string;
};

export type CorrectionCaptureGatewayResult = CorrectionCaptureAttempt & {
  data?: CaptureResponse;
};

function errorStatus(error: unknown) {
  return typeof error === "object" && error && "status" in error
    ? Number(error.status) || 0
    : 0;
}

function errorCode(error: unknown) {
  const message = error instanceof Error ? error.message : String(error ?? "");
  return message.match(/^[A-Z][A-Z0-9_]{2,100}$/u)?.[0];
}

export async function captureCorrectionExperience(
  remoteProjectId: string,
  record: CorrectionExperienceOutboxRecord,
): Promise<CorrectionCaptureGatewayResult> {
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return { ok: false, status: 0, code: "OFFLINE" };
  }
  try {
    const data = await authenticatedApiRequest<CaptureResponse>(
      `/projects/${encodeURIComponent(remoteProjectId)}/correction-experiences/capture`,
      {
        method: "POST",
        body: JSON.stringify({
          requestId: record.requestId,
          taskType: record.taskType,
          documentKind: record.documentKind,
          sourceRef: record.sourceRef,
          provider: record.provider,
          model: record.model,
          authorPrompt: record.authorPrompt,
          analysis: record.analysis,
          changeSet: record.changeSet,
          captureStatus: record.status,
          isTruncated: record.isTruncated,
          failureCode: record.failureCode,
        }),
      },
    );
    return { ok: true, status: 200, data };
  } catch (error) {
    return {
      ok: false,
      status: errorStatus(error),
      ...(errorCode(error) ? { code: errorCode(error) } : {}),
    };
  }
}
