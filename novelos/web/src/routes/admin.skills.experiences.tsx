import { createFileRoute } from "@tanstack/react-router";
import { CorrectionLearningPage } from "@/modules/admin-skills/presentation/pages/CorrectionLearningPage";

export const Route = createFileRoute("/admin/skills/experiences")({
  component: CorrectionLearningPage,
});
