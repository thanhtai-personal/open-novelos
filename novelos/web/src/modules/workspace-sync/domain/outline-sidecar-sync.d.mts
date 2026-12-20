import type { RawLocalRecord } from "@/modules/workspace-sync/domain/workspace-sync.types";

export function incorporateOutlineSidecar(
  record: RawLocalRecord,
  sidecar: unknown,
): Promise<RawLocalRecord>;
