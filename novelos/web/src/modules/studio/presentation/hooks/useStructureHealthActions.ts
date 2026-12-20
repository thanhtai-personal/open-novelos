import { useState } from "react";
import { studioService } from "@/modules/studio/services/studio.service";

export function useStructureHealthActions(projectId: string, reload: () => Promise<unknown>) {
  const [filter, setFilter] = useState<"attention" | "all" | "quarantined">("attention");
  const [doctorBusy, setDoctorBusy] = useState(false);
  const [doctorReport, setDoctorReport] = useState<Record<string, unknown> | null>(null);
  const [doctorError, setDoctorError] = useState("");
  const [rebaseBusy, setRebaseBusy] = useState(false);

  async function runDoctor(fix = false) {
    setDoctorBusy(true);
    setDoctorError("");
    try {
      const result = await studioService.runDoctor(projectId, fix);
      const report = result && typeof result === "object" && "data" in result
        ? (result.data as Record<string, unknown>)
        : (result as Record<string, unknown>);
      setDoctorReport(report);
      await reload();
    } catch (caught) {
      setDoctorError(caught instanceof Error ? caught.message : "Doctor thất bại.");
    } finally {
      setDoctorBusy(false);
    }
  }

  async function approveRebase(reason: string) {
    setRebaseBusy(true);
    setDoctorError("");
    try {
      await studioService.approveNarrativeRebase(projectId, reason);
      await reload();
    } catch (caught) {
      setDoctorError(caught instanceof Error ? caught.message : "Không duyệt được narrative rebase.");
    } finally {
      setRebaseBusy(false);
    }
  }

  return { filter, setFilter, doctorBusy, doctorReport, doctorError, rebaseBusy, runDoctor, approveRebase };
}
