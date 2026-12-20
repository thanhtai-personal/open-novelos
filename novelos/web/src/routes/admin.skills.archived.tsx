import { createFileRoute } from "@tanstack/react-router";
import { ArchivedSkillLibraryPage } from "@/modules/admin-skills/presentation/pages/ArchivedSkillLibraryPage";

export const Route = createFileRoute("/admin/skills/archived")({ component: ArchivedSkillLibraryPage });
