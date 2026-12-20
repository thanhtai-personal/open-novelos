import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { AI_ROUTE_META, NOVEL_OS_MODEL_POOL } from "@/modules/studio/domain/ai-routing";

const projectSchema = z.object({ projectId: z.string().min(1) });
const rowSchema = z.object({ model: z.enum(NOVEL_OS_MODEL_POOL), numCtx: z.number().int().min(2048).max(65536), temperature: z.number().min(0).max(2) });
const routingShape = Object.fromEntries(AI_ROUTE_META.map(({ key }) => [key, rowSchema])) as Record<string, typeof rowSchema>;
const saveSchema = z.object({ projectId: z.string().min(1), baseUrl: z.string().min(1).max(500), routes: z.object(routingShape) });

export const getAiRoutingSettings = createServerFn({ method: "POST" }).validator(projectSchema).handler(async ({ data }) => {
  const server = await import("@/modules/studio/infrastructure/ai-routing.server");
  return server.getAiRoutingSettingsServer(data.projectId);
});

export const saveAiRoutingSettings = createServerFn({ method: "POST" }).validator(saveSchema).handler(async ({ data }) => {
  const server = await import("@/modules/studio/infrastructure/ai-routing.server");
  return server.saveAiRoutingSettingsServer(data.projectId, data.baseUrl, data.routes as any);
});
