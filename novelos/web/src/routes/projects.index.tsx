import { createFileRoute } from "@tanstack/react-router";
import { ProjectHomePage } from "@/modules/studio/presentation/pages/ProjectHomePage";

export const Route = createFileRoute("/projects/")({ component: ProjectHomePage });
