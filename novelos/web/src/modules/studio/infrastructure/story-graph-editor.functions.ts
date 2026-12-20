import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { StoryGraphMutation } from "@/modules/studio/domain/story-graph-editor.types";

const text = z.string().trim().min(1).max(500);
const node = z.object({
  id: text,
  kind: text,
  subtype: z.string().trim().max(200),
  label: text,
  status: z.string().trim().max(200),
  data: z.record(z.unknown()),
});
const edge = z.object({
  id: text,
  kind: text,
  from: text,
  to: text,
  scope: z.string().trim().max(200).optional(),
  role: z.string().trim().max(200).optional(),
});
const mutation = z.discriminatedUnion("action", [
  z.object({ action: z.enum(["create-node", "update-node"]), node }),
  z.object({ action: z.literal("delete-node"), nodeId: text }),
  z.object({ action: z.enum(["create-edge", "update-edge"]), edge }),
  z.object({ action: z.literal("delete-edge"), edgeId: text }),
]);

export const mutateStoryGraph = createServerFn({ method: "POST" })
  .validator(z.object({ projectId: z.string().min(1), mutation }))
  .handler(async ({ data }) => {
    const server = await import("@/modules/studio/infrastructure/story-graph-editor.server");
    return server.mutateStoryGraphServer(data.projectId, data.mutation as StoryGraphMutation);
  });

export const confirmOutlineChapterizationReview = createServerFn({ method: "POST" })
  .validator(z.object({ projectId: z.string().min(1) }))
  .handler(async ({ data }) => {
    const server = await import("@/modules/studio/infrastructure/story-graph-editor.server");
    return server.confirmOutlineChapterizationReviewServer(data.projectId);
  });
