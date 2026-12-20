import { useEffect, useMemo, useState } from "react";
import type { ManagedUser } from "@/modules/admin-users/domain/admin-user.types";
import { adminUserService } from "@/modules/admin-users/services/admin-user.service";
import { useWorkspaceAccount } from "@/modules/auth/presentation/hooks/useWorkspaceAccount";
import { useAdminSkills } from "@/modules/admin-skills/presentation/hooks/useAdminSkills";

export function useSkillLibraryPageData(options: { archived?: boolean } = {}) {
  const account = useWorkspaceAccount();
  const role = account.user?.role;
  const canUseSkills = role === "editor" || role === "admin";
  const admin = role === "admin";
  const skills = useAdminSkills(canUseSkills, { mode: admin ? "admin" : "library", status: options.archived ? "ARCHIVED" : undefined });
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [usersError, setUsersError] = useState("");

  useEffect(() => { if (!admin) { setUsers([]); setUsersError(""); return; } let active = true; void adminUserService.listAllManagedUsers().then((rows) => { if (active) setUsers(rows); }).catch((error: unknown) => { if (active) setUsersError(error instanceof Error ? error.message : "USERS_LOAD_FAILED"); }); return () => { active = false; }; }, [admin]);

  const projects = useMemo(() => Array.from(new Map(skills.rows.filter((row) => row.project && row.projectId).map((row) => [row.projectId as string, { id: row.projectId as string, name: row.project?.name ?? row.projectId as string }])).values()), [skills.rows]);
  const userOptions = useMemo(() => users.map((user) => ({ id: user.id, name: user.display_name?.trim() || user.email?.trim() || user.id })), [users]);
  return { admin, canUseSkills, skills, usersError, projects, userOptions };
}
