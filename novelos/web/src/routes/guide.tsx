import { createFileRoute } from "@tanstack/react-router";
import { StoryWorkflowGuidePage } from "@/modules/studio/presentation/pages/StoryWorkflowGuidePage";

export const Route = createFileRoute("/guide")({ component: StoryWorkflowGuidePage });
