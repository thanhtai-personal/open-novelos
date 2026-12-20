import {
  basenameWithoutExtension,
  frontmatter,
  headingTitle,
  isSafeWorkspacePath,
  readNovelOsSyncId,
  stripNovelOsSyncId,
} from "../../../../../shared/story-markdown/markdown-utils.mjs";
import {
  readNovelOsSyncEnvelope,
  stripNovelOsSyncEnvelope,
} from "../../../../../shared/story-markdown/sync-envelope.mjs";
import { classifyStoryPath } from "../../../../../shared/story-markdown/story-markdown-classifier.mjs";
import {
  parseDocumentContent,
  parseEntityData,
} from "../../../../../shared/story-markdown/story-markdown-structure.mjs";
import {
  parseIdeaResource,
  parseSingleMotifResource,
} from "../../../../../shared/story-markdown/story-resource-parser.mjs";
import { hashSyncRecord } from "../../../../../shared/story-markdown/sync-record.mjs";

export async function parseWorkspaceRecord(sourceRef, contentMd, forcedSyncId, skillIndex, syncMetadata) {
  const normalizedRef = sourceRef.replaceAll("\\", "/");
  if (!isSafeWorkspacePath(normalizedRef)) return null;

  const legacySyncId = readNovelOsSyncId(contentMd);
  const legacyEnvelope = readNovelOsSyncEnvelope(contentMd);
  const normalizedContent = stripNovelOsSyncId(stripNovelOsSyncEnvelope(contentMd));
  const syncId = forcedSyncId ?? legacySyncId;
  const title = headingTitle(
    normalizedContent,
    basenameWithoutExtension(normalizedRef).replaceAll("_", " "),
  );
  const reconciliation = syncMetadata?.reconciliation ?? legacyEnvelope;

  const skillMatch = /^skills\/([a-z0-9]+(?:-[a-z0-9]+)*)\/SKILL\.md$/u.exec(normalizedRef);
  if (normalizedRef.startsWith("skills/")) {
    if (!skillMatch || !skillIndex || typeof skillIndex !== "object") return null;
    const metadata = frontmatter(normalizedContent);
    const name = typeof metadata.name === "string" ? metadata.name.trim() : "";
    const indexName = typeof skillIndex.name === "string" ? skillIndex.name.trim() : "";
    const indexing = skillIndex.indexing && typeof skillIndex.indexing === "object" ? skillIndex.indexing : null;
    if (!name || name !== skillMatch[1] || indexName !== name || !indexing) return null;
    const category = typeof indexing.category === "string" ? indexing.category : "STYLE";
    return hashed({
      syncId,
      recordType: "SKILL",
      subtype: category,
      title: name,
      sourceRef: normalizedRef,
      status: "ACTIVE",
      contentMd: normalizedContent,
      contentJson: skillIndex,
      localPath: normalizedRef,
    }, reconciliation);
  }

  if (normalizedRef.startsWith("ideas/items/")) {
    const idea = parseIdeaResource(normalizedContent, normalizedRef);
    return hashed({
      syncId,
      recordType: "IDEA",
      subtype: "IDEA",
      title: idea.title,
      sourceRef: normalizedRef,
      status: idea.status,
      contentMd: normalizedContent,
      contentJson: {
        ...idea.metadata,
        canonicalId: idea.canonicalId,
        sourceStatus: idea.sourceStatus,
        workflowStatus: idea.status,
        creativeScope: idea.creativeScope,
        priority: idea.priority,
        summary: idea.summary,
        tags: idea.tags,
        characters: idea.characters,
        locations: idea.locations,
        arcRefs: idea.arcRefs,
        themeRefs: idea.themeRefs,
        origin: idea.origin,
      },
      localPath: normalizedRef,
    }, reconciliation);
  }

  if (normalizedRef.startsWith("motifs/")) {
    const motif = parseSingleMotifResource(normalizedContent, normalizedRef);
    return hashed({
      syncId,
      recordType: "MOTIF",
      subtype: motif.category,
      title: motif.name,
      sourceRef: normalizedRef,
      status: motif.status ?? "ACTIVE",
      contentMd: normalizedContent,
      contentJson: {
        canonicalId: motif.sourceKey,
        category: motif.category,
        summary: motif.summary,
        tags: motif.tags,
        applicableContexts: motif.applicableContexts,
        avoidContexts: motif.avoidContexts,
        compatibleMotifs: motif.compatibleMotifs,
        conflictingMotifs: motif.conflictingMotifs,
        repetitionFamily: motif.repetitionFamily,
      },
      localPath: normalizedRef,
    }, reconciliation);
  }

  const classification = classifyStoryPath(normalizedRef, normalizedContent);
  if (!classification) return null;

  if (classification.kind === "DOCUMENT") {
    const parsedContent = parseDocumentContent(
      normalizedContent,
      classification,
      normalizedRef,
      title,
    );
    if (classification.type === "CHAPTER") {
      const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(normalizedContent));
      parsedContent.timelineSourceHash = [...new Uint8Array(digest)]
        .map((byte) => byte.toString(16).padStart(2, "0")).join("");
    }
    return hashed({
      syncId,
      recordType: "DOCUMENT",
      subtype: classification.type,
      title,
      sourceRef: normalizedRef,
      status: classification.status,
      contentMd: normalizedContent,
      contentJson: syncableDocumentContent(
        classification.type,
        parsedContent,
        syncMetadata?.contentJson,
      ),
      localPath: normalizedRef,
    }, reconciliation);
  }

  return hashed({
    syncId,
    recordType: "ENTITY",
    subtype: classification.type,
    title,
    sourceRef: normalizedRef,
    status: classification.status,
    contentMd: normalizedContent,
    contentJson: parseEntityData(
      normalizedContent,
      classification,
      normalizedRef,
      title,
    ),
    localPath: normalizedRef,
  }, reconciliation);
}

function syncableDocumentContent(subtype, parsedContent, metadataContent) {
  if (!["ARC_OUTLINE", "CHAPTER_OUTLINE"].includes(subtype)) return parsedContent;
  if (!metadataContent || typeof metadataContent !== "object" || Array.isArray(metadataContent)) {
    return parsedContent;
  }
  return metadataContent;
}

async function hashed(record, envelope) {
  const natural = {
    ...record,
    contentHash: await hashSyncRecord(record),
  };
  if (!envelope || envelope.naturalHash !== natural.contentHash) return natural;

  const reconciled = {
    ...record,
    subtype: envelope.subtype || record.subtype,
    title: envelope.title || record.title,
    status: envelope.status || record.status,
  };
  return {
    ...reconciled,
    contentHash: await hashSyncRecord(reconciled),
  };
}
