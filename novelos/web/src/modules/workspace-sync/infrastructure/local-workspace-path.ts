import {
  isSafeWorkspacePath,
  slugify,
} from "@story-markdown/markdown-utils.mjs";
import type { WorkspaceSyncRecord } from "@/modules/workspace-sync/domain/workspace-sync.types";
import { isProjectDataRecord } from "@/modules/workspace-sync/domain/project-data-record.mjs";
import { readWorkspaceText } from "@/modules/workspace-sync/infrastructure/local-workspace-files";

export function safeTargetPath(record: WorkspaceSyncRecord): string {
  const sourceRef = record.sourceRef.replaceAll("\\", "/");
  if (record.recordType === "PROJECT_DATA" && isProjectDataRecord(record)) {
    return sourceRef;
  }
  if (
    isSafeWorkspacePath(sourceRef) &&
    /^(canon|characters|worlds|outlines|timelines|writing-profile|motifs|ideas\/items|manuscript\/(raw|drafts|ready))\/.+\.md$/iu.test(
      sourceRef,
    )
  ) {
    return sourceRef;
  }
  if (
    record.recordType === "SKILL" &&
    /^skills\/[a-z0-9]+(?:-[a-z0-9]+)*\/SKILL\.md$/u.test(sourceRef)
  )
    return sourceRef;
  if (sourceRef) throw new Error(`UNSAFE_SYNC_SOURCE: ${sourceRef}`);
  const folder = fallbackFolder(record);
  if (record.recordType === "SKILL") return `${folder}/SKILL.md`;
  return `${folder}/${slugify(record.title) || record.syncId}.md`;
}

function fallbackFolder(record: WorkspaceSyncRecord): string {
  if (record.recordType === "SKILL")
    return `skills/${slugify(record.title) || record.syncId}`;
  if (record.recordType === "IDEA") return "ideas/items";
  if (record.recordType === "MOTIF") return "motifs";
  if (record.recordType === "ENTITY") {
    return ["WORLD", "LOCATION"].includes(record.subtype)
      ? "worlds"
      : "characters";
  }
  if (record.subtype === "CHAPTER") return "manuscript/drafts";
  if (record.subtype === "STYLE_GUIDE") return "writing-profile";
  if (record.subtype === "TIMELINE") return "timelines";
  if (record.subtype.includes("OUTLINE")) return "outlines";
  return "canon";
}

export async function readLocalSkillIndex(
  handle: FileSystemDirectoryHandle,
  sourceRef: string,
): Promise<Record<string, unknown> | undefined> {
  if (!/^skills\/[a-z0-9]+(?:-[a-z0-9]+)*\/SKILL\.md$/u.test(sourceRef))
    return undefined;
  const path = skillIndexPath(sourceRef);
  const raw = await readWorkspaceText(handle, path);
  if (raw === null) return undefined;
  try {
    const value = JSON.parse(raw) as unknown;
    return value && typeof value === "object" && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : undefined;
  } catch {
    throw new Error(`INVALID_SKILL_INDEX: ${path}`);
  }
}

export function skillIndexPath(skillPath: string): string {
  return skillPath.replace(/SKILL\.md$/u, "skill.index.json");
}
