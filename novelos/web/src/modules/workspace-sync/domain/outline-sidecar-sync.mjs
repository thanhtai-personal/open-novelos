import { hashSyncRecord } from "../../../../../shared/story-markdown/sync-record.mjs";
import { applyOutlineGraphSidecar } from "./local-story-graph-rebuild.mjs";

/**
 * Make verified local Story Graph declarations part of the outline sync record.
 * A standalone .md.story-graph.json file is not itself a workspace sync record:
 * canonical references must live in contentJson.outlineUnits to reach Cloud.
 */
export async function incorporateOutlineSidecar(record, sidecar) {
  if (record.recordType !== "DOCUMENT" ||
    !["ARC_OUTLINE", "CHAPTER_OUTLINE"].includes(record.subtype)) {
    throw new Error("OUTLINE_GRAPH_SIDECAR_RECORD_INVALID");
  }

  // The local parser knows the stable syncId but not necessarily the Cloud
  // owner ID. applyOutlineGraphSidecar still checks the exact path and syncId;
  // when cloudId is known, it also checks that identity.
  const expanded = applyOutlineGraphSidecar(record, sidecar);
  const units = expanded.contentJson.outlineUnits.map((unit) => {
    const { canonLinks, ...original } = unit;
    const references = Array.isArray(unit.references) ? [...unit.references] : [];
    for (const link of canonLinks ?? []) {
      const ownerId = typeof link?.ownerId === "string" ? link.ownerId.trim() : "";
      const sourcePath = typeof link?.sourcePath === "string" ? link.sourcePath.replaceAll("\\", "/").trim() : "";
      if (!ownerId || !sourcePath || !sourcePath.startsWith("canon/")) {
        throw new Error(`OUTLINE_CANON_SIDECAR_LINK_INVALID: ${unit.stableId}`);
      }
      const prior = references.find((ref) =>
        ref && typeof ref === "object" &&
        ((ref.ownerId && ref.ownerId === ownerId) ||
          (ref.sourcePath && ref.sourcePath === sourcePath)));
      if (prior) {
        if (prior.ownerId && prior.ownerId !== ownerId ||
          prior.sourcePath && prior.sourcePath !== sourcePath) {
          throw new Error(`OUTLINE_CANON_SIDECAR_LINK_CONFLICT: ${unit.stableId}`);
        }
        continue;
      }
      references.push({ type: "CANON", ownerId, sourcePath });
    }
    return { ...original, references };
  });

  const updated = {
    ...record,
    contentJson: { ...expanded.contentJson, outlineUnits: units },
  };
  return {
    ...updated,
    contentHash: await hashSyncRecord(updated),
  };
}
