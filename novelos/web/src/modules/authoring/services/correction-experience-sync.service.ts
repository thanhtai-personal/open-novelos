import {
  shouldAcknowledgeCapture,
  shouldStopCaptureFlush,
} from "@/modules/authoring/domain/correction-experience-sync-policy.mjs";
import { captureCorrectionExperience } from "@/modules/authoring/api/correction-experience.api";
import { authoringService } from "@/modules/authoring/services/authoring.service";

const activeFlushes = new Map<string, Promise<{ uploaded: number; pending: number }>>();

async function runFlush(localProjectId: string, remoteProjectId: string) {
  let uploaded = 0;
  try {
    const records = await authoringService.pendingCorrectionExperiences(localProjectId);
    for (const record of records) {
      const result = await captureCorrectionExperience(remoteProjectId, record);
      if (shouldAcknowledgeCapture(result)) {
        await authoringService.acknowledgeCorrectionExperience(localProjectId, record.requestId);
        uploaded += 1;
        continue;
      }
      if (shouldStopCaptureFlush(result)) break;
    }
    const remaining = await authoringService.pendingCorrectionExperiences(localProjectId);
    return { uploaded, pending: remaining.length };
  } catch {
    let pending = 0;
    try {
      pending = (await authoringService.pendingCorrectionExperiences(localProjectId)).length;
    } catch {
      // Diagnostics are best-effort; author actions must stay usable.
    }
    return { uploaded, pending };
  }
}

export function flushCorrectionExperienceOutbox(
  localProjectId: string,
  remoteProjectId: string,
): Promise<{ uploaded: number; pending: number }> {
  if (!localProjectId || !remoteProjectId) return Promise.resolve({ uploaded: 0, pending: 0 });
  const key = `${localProjectId}:${remoteProjectId}`;
  const existing = activeFlushes.get(key);
  if (existing) return existing;
  const flush = runFlush(localProjectId, remoteProjectId).finally(() => {
    if (activeFlushes.get(key) === flush) activeFlushes.delete(key);
  });
  activeFlushes.set(key, flush);
  return flush;
}
