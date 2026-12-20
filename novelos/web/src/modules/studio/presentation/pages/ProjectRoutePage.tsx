import { projectRouteToStudioTab } from "@/modules/studio/domain/studio-navigation-layout.mjs";
import { isProjectDestination } from "@/modules/studio/domain/project-route-policy";
import { StudioPage } from "@/modules/studio/presentation/pages/StudioPage";
export {
  isProjectDestination,
  legacyCloudProjectDestination,
} from "@/modules/studio/domain/project-route-policy";

export function ProjectRoutePage({ projectId, destination, view }: { projectId: string; destination: string; view?: string }) {
  if (!isProjectDestination(destination)) return null;
  return <StudioPage projectId={projectId} destination={destination} view={view} tab={projectRouteToStudioTab(destination, view)} />;
}
