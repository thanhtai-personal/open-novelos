import { useCallback, useEffect, useRef, useState } from "react";
import type { AdminSkill, AdminSkillDetail, AdminSkillFilters, PromotionStatus } from "@/modules/admin-skills/domain/admin-skill.types";
import { adminSkillService } from "@/modules/admin-skills/services/admin-skill.service";

const EMPTY_FILTERS: AdminSkillFilters = { projectId: "", ownerUserId: "", category: "", language: "", genre: "", runtimeStage: "", status: "", promotionStatus: "", createdByType: "", updatedFrom: "", updatedTo: "" };
type SkillCatalogMode = "admin" | "library";

export function useAdminSkills(enabled: boolean, options: { mode?: SkillCatalogMode; projectId?: string; status?: string; category?: string } = {}) {
  const mode = options.mode ?? "admin";
  const fixedProjectId = options.projectId ?? "";
  const fixedStatus = options.status ?? "";
  const fixedCategory = options.category ?? "";
  const [filters, setFilters] = useState<AdminSkillFilters>({ ...EMPTY_FILTERS, projectId: fixedProjectId, status: fixedStatus, category: fixedCategory });
  const [rows, setRows] = useState<AdminSkill[]>([]);
  const [detail, setDetail] = useState<AdminSkillDetail | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detailLoadingId, setDetailLoadingId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>("load");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [promotionNote, setPromotionNote] = useState("");
  const detailRequestRef = useRef(0);
  const loadRequestRef = useRef(0);

  useEffect(() => { setFilters((current) => ({ ...current, ...(fixedProjectId ? { projectId: fixedProjectId } : {}), ...(fixedStatus ? { status: fixedStatus } : {}), ...(fixedCategory ? { category: fixedCategory } : {}) })); }, [fixedProjectId, fixedStatus, fixedCategory]);

  const load = useCallback(async () => {
    if (!enabled) return;
    const requestId = ++loadRequestRef.current;
    setBusy("load");
    setError("");
    try {
      const next = mode === "admin"
        ? await adminSkillService.list(filters)
        : await adminSkillService.listVisible(filters);
      if (requestId === loadRequestRef.current) setRows(next);
    } catch (value) {
      if (requestId === loadRequestRef.current) {
        setError(value instanceof Error ? value.message : "SKILLS_LOAD_FAILED");
      }
    } finally {
      if (requestId === loadRequestRef.current) setBusy(null);
    }
  }, [enabled, filters, mode]);
  useEffect(() => {
    void load();
    return () => { loadRequestRef.current += 1; };
  }, [load]);

  const select = useCallback(async (skillId: string) => { const requestId = detailRequestRef.current + 1; detailRequestRef.current = requestId; setSelectedId(skillId); setDetail(null); setDetailLoadingId(skillId); setError(""); try { const nextDetail = mode === "admin" ? await adminSkillService.detail(skillId) : await adminSkillService.detailVisible(skillId); if (detailRequestRef.current === requestId) setDetail(nextDetail); } catch (value) { if (detailRequestRef.current === requestId) setError(value instanceof Error ? value.message : "SKILL_DETAIL_FAILED"); } finally { if (detailRequestRef.current === requestId) setDetailLoadingId(null); } }, [mode]);

  const clearSelection = useCallback(() => { detailRequestRef.current += 1; setDetail(null); setSelectedId(null); setDetailLoadingId(null); }, []);
  const review = useCallback(async (decision: Exclude<PromotionStatus, "NOT_REQUESTED">) => { if (!detail || mode !== "admin") return; setBusy(`review:${detail.skill.id}`); setError(""); try { await adminSkillService.review(detail.skill.id, decision, promotionNote.trim() || undefined); await load(); if (decision === "APPROVED_FOR_SYSTEM") clearSelection(); else await select(detail.skill.id); setNotice(decision === "APPROVED_FOR_SYSTEM" ? "PROJECT_SKILL_PROMOTED" : "PROMOTION_STATUS_UPDATED"); setPromotionNote(""); } catch (value) { setError(value instanceof Error ? value.message : "ADMIN_SKILL_REVIEW_FAILED"); } finally { setBusy(null); } }, [clearSelection, detail, load, mode, promotionNote, select]);
  const archive = useCallback(async () => { if (!detail) return; setBusy(`archive:${detail.skill.id}`); setError(""); try { if (mode === "admin") await adminSkillService.archive(detail.skill.id); else await adminSkillService.archiveVisible(detail.skill.id); await load(); clearSelection(); setNotice("PROJECT_SKILL_ARCHIVED"); } catch (value) { setError(value instanceof Error ? value.message : "PROJECT_SKILL_ARCHIVE_FAILED"); } finally { setBusy(null); } }, [clearSelection, detail, load, mode]);
  const downloadPackage = useCallback(async () => { if (!detail || mode !== "admin") return; setBusy(`package:${detail.skill.id}`); setError(""); try { const value = await adminSkillService.promotionPackage(detail.skill.id); const url = URL.createObjectURL(new Blob([JSON.stringify(value, null, 2)], { type: "application/json" })); const anchor = document.createElement("a"); anchor.href = url; anchor.download = `${detail.skill.slug}-promotion-package.json`; anchor.click(); URL.revokeObjectURL(url); setNotice("PROMOTION_PACKAGE_READY"); } catch (value) { setError(value instanceof Error ? value.message : "PROMOTION_PACKAGE_FAILED"); } finally { setBusy(null); } }, [detail, mode]);

  return { archive, busy, clearSelection, detail, detailLoading: Boolean(detailLoadingId), detailLoadingId, downloadPackage, error, filters, load, notice, promotionNote, review, rows, select, selectedId, setPromotionNote, setFilter: (key: keyof AdminSkillFilters, value: string) => setFilters((current) => ({ ...current, [key]: key === "projectId" && fixedProjectId ? fixedProjectId : key === "status" && fixedStatus ? fixedStatus : key === "category" && fixedCategory ? fixedCategory : value })) };
}
