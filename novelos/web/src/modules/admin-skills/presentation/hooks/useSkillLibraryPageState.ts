import { useEffect, useState } from "react";

export type ResourceTab = "skills" | "styles" | "motifs";

export function useSkillLibraryPageState({
  admin,
  initialSkillId,
  selectSkill,
}: {
  admin: boolean;
  initialSkillId?: string;
  selectSkill: (id: string) => unknown;
}) {
  const [tab, setTab] = useState<ResourceTab>("skills");
  const [archiveOpen, setArchiveOpen] = useState(false);

  useEffect(() => { if (!admin && tab === "motifs") setTab("skills"); }, [admin, tab]);
  useEffect(() => { if (admin && initialSkillId) void selectSkill(initialSkillId); }, [admin, initialSkillId, selectSkill]);

  return { tab, setTab, archiveOpen, openArchive: () => setArchiveOpen(true), closeArchive: () => setArchiveOpen(false) };
}

export function useClearArchivedSkillSelection(archiveOpen: boolean, clearSelection: () => unknown) {
  useEffect(() => { if (!archiveOpen) clearSelection(); }, [archiveOpen, clearSelection]);
}
