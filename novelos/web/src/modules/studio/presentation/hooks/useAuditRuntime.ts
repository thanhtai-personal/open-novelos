import { useState } from "react";
import { studioService } from "@/modules/studio/services/studio.service";

export function useAuditRuntime(projectId: string) {
  const [busy, setBusy] = useState<"semantic" | "style" | "">("");
  const [report, setReport] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState("");

  async function run(kind: "semantic" | "style") {
    setBusy(kind);
    setError("");
    try {
      const result = kind === "semantic"
        ? await studioService.runSemanticAudit(projectId, {})
        : await studioService.runStyleAudit(projectId, { source: "drafts" });
      setReport(result as Record<string, unknown>);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Runtime audit thất bại.");
    } finally {
      setBusy("");
    }
  }

  return { busy, report, error, run };
}
