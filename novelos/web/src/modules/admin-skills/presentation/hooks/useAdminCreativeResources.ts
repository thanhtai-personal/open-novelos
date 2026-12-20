import { useCallback, useEffect, useRef, useState } from "react";
import type { AdminCreativeResource, AdminCreativeResourceType } from "@/modules/admin-skills/domain/admin-creative-resource.types";
import { adminCreativeResourceService } from "@/modules/admin-skills/services/admin-creative-resource.service";

export function useAdminCreativeResources(enabled: boolean, type: AdminCreativeResourceType) {
  const [rows, setRows] = useState<AdminCreativeResource[]>([]);
  const [busy, setBusy] = useState(false);
  const [archivingId, setArchivingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const requestSequence = useRef(0);
  const archiveInFlight = useRef(new Set<string>());

  const load = useCallback(async () => {
    if (!enabled) return;
    const requestId = ++requestSequence.current;
    setBusy(true);
    setError("");
    try {
      const nextRows = await adminCreativeResourceService.list(type);
      if (requestId === requestSequence.current) setRows(nextRows);
    } catch (value) {
      if (requestId === requestSequence.current) {
        setError(value instanceof Error ? value.message : "CREATIVE_RESOURCES_LOAD_FAILED");
      }
    } finally {
      if (requestId === requestSequence.current) setBusy(false);
    }
  }, [enabled, type]);

  useEffect(() => {
    void load();
    return () => { requestSequence.current += 1; };
  }, [load]);

  const archive = useCallback(async (id: string) => {
    if (archiveInFlight.current.has(id)) return;
    archiveInFlight.current.add(id);
    setArchivingId(id);
    setError("");
    try {
      await adminCreativeResourceService.archive(type, id);
      // Ignore a list request started before this archive; it may still contain the archived row.
      requestSequence.current += 1;
      setBusy(false);
      setRows((current) => current.filter((row) => row.id !== id));
    } catch (value) {
      setError(value instanceof Error ? value.message : "CREATIVE_RESOURCE_ARCHIVE_FAILED");
    } finally {
      archiveInFlight.current.delete(id);
      setArchivingId(null);
    }
  }, [type]);

  return { rows, busy, archivingId, error, load, archive };
}
