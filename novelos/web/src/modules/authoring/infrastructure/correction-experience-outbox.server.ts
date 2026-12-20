import path from "node:path";
import type {
  CorrectionExperienceCaptureStatus,
  CorrectionExperienceOutboxRecord,
} from "@/modules/authoring/domain/correction-experience-outbox-policy.mjs";
import {
  acknowledgeOutboxRecord,
  compactOutboxRecords,
  upsertOutboxRecord,
} from "@/modules/authoring/domain/correction-experience-outbox-policy.mjs";
import {
  readJsonFile,
  resolveWorkspaceProject,
  writeJsonAtomic,
} from "@/shared/server/project-workspace";

const OUTBOX_RELATIVE_PATH = path.join(".novelos", "state", "learning", "correction-experience-outbox.json");
const projectWrites = new Map<string, Promise<void>>();

type NewCorrectionExperience = {
  requestId: string;
  taskType: string;
  documentKind: string;
  sourceRef: string | null;
  provider: string | null;
  model: string | null;
  authorPrompt: string;
  isTruncated?: boolean;
};

type CompletedCorrectionExperience = {
  requestId: string;
  provider: string | null;
  model: string | null;
  status: Extract<CorrectionExperienceCaptureStatus, "CAPTURED" | "MISSING" | "INVALID">;
  analysis: CorrectionExperienceOutboxRecord["analysis"];
  changeSet: CorrectionExperienceOutboxRecord["changeSet"];
  isTruncated: boolean;
  failureCode?: string | null;
};

async function outboxPath(projectId: string) {
  const { root } = await resolveWorkspaceProject(projectId);
  return path.join(root, OUTBOX_RELATIVE_PATH);
}

async function mutateOutbox<T>(
  projectId: string,
  mutate: (records: CorrectionExperienceOutboxRecord[]) => { records: CorrectionExperienceOutboxRecord[]; result: T },
) {
  const previous = projectWrites.get(projectId) ?? Promise.resolve();
  let resolveCurrent: () => void = () => undefined;
  const current = new Promise<void>((resolve) => { resolveCurrent = resolve; });
  const queued = previous.catch(() => undefined).then(() => current);
  projectWrites.set(projectId, queued);
  await previous.catch(() => undefined);
  try {
    const file = await outboxPath(projectId);
    const existing = await readJsonFile<CorrectionExperienceOutboxRecord[]>(file, []);
    const mutation = mutate(compactOutboxRecords(existing));
    await writeJsonAtomic(file, mutation.records);
    return mutation.result;
  } finally {
    resolveCurrent();
    if (projectWrites.get(projectId) === queued) projectWrites.delete(projectId);
  }
}

export async function createPendingCorrectionExperienceServer(
  projectId: string,
  input: NewCorrectionExperience,
) {
  const now = new Date().toISOString();
  return mutateOutbox(projectId, (records) => {
    const updated = upsertOutboxRecord(records, {
      ...input,
      status: "PENDING",
      analysis: null,
      changeSet: null,
      isTruncated: input.isTruncated ?? false,
      failureCode: null,
      createdAt: now,
      updatedAt: now,
      syncedAt: null,
    }, now);
    return { records: updated, result: updated.find((record) => record.requestId === input.requestId) ?? null };
  });
}

export async function completeCorrectionExperienceServer(
  projectId: string,
  input: CompletedCorrectionExperience,
) {
  const now = new Date().toISOString();
  return mutateOutbox(projectId, (records) => {
    const updated = upsertOutboxRecord(records, { ...input, updatedAt: now }, now);
    return { records: updated, result: updated.find((record) => record.requestId === input.requestId) ?? null };
  });
}

export async function failCorrectionExperienceServer(
  projectId: string,
  requestId: string,
  failureCode = "AI_REQUEST_FAILED",
) {
  const now = new Date().toISOString();
  return mutateOutbox(projectId, (records) => {
    const updated = upsertOutboxRecord(records, {
      requestId,
      status: "AI_FAILED",
      analysis: null,
      changeSet: null,
      isTruncated: false,
      failureCode: failureCode.slice(0, 100),
      updatedAt: now,
    }, now);
    return { records: updated, result: updated.find((record) => record.requestId === requestId) ?? null };
  });
}

export async function listPendingCorrectionExperiencesServer(projectId: string) {
  return mutateOutbox(projectId, (records) => {
    const normalized = compactOutboxRecords(records);
    const pending = normalized
      .filter((record) => !record.syncedAt)
      .sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.requestId.localeCompare(right.requestId))
      .slice(0, 100);
    return { records: normalized, result: pending };
  });
}

export async function acknowledgeCorrectionExperienceServer(projectId: string, requestId: string) {
  const now = new Date().toISOString();
  return mutateOutbox(projectId, (records) => {
    const updated = acknowledgeOutboxRecord(records, requestId, now);
    return { records: updated, result: updated.find((record) => record.requestId === requestId) ?? null };
  });
}

export async function discardPendingCorrectionExperiencesServer(projectId: string) {
  return mutateOutbox(projectId, (records) => {
    const pendingCount = records.filter((record) => !record.syncedAt).length;
    return { records: records.filter((record) => Boolean(record.syncedAt)), result: { discarded: pendingCount } };
  });
}
