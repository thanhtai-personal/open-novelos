import { useEffect, useState } from "react";
import type { AdminSkillDetail } from "@/modules/admin-skills/domain/admin-skill.types";
import type { SkillSynthesisProposal } from "@/modules/admin-skills/domain/correction-learning.types";
import { adminSkillService } from "@/modules/admin-skills/services/admin-skill.service";

export function useSkillSynthesisProposals(proposals: SkillSynthesisProposal[]) {
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [currentSkills, setCurrentSkills] = useState<Record<string, AdminSkillDetail | null>>({});

  useEffect(() => {
    let active = true;
    const targets = [...new Set(proposals
      .filter((item) => item.proposalType === "IMPROVE_SKILL" && item.targetSkillId)
      .map((item) => item.targetSkillId!))];
    for (const id of targets) {
      if (id in currentSkills) continue;
      void adminSkillService.detail(id)
        .then((detail) => {
          if (active) setCurrentSkills((current) => ({ ...current, [id]: detail }));
        })
        .catch(() => {
          if (active) setCurrentSkills((current) => ({ ...current, [id]: null }));
        });
    }
    return () => { active = false; };
  }, [currentSkills, proposals]);

  function setNote(id: string, note: string) {
    setNotes((current) => ({ ...current, [id]: note }));
  }

  return { notes, currentSkills, setNote };
}
