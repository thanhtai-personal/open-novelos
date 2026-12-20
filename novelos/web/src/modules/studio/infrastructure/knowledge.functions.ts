import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const kindSchema = z.enum(["character", "timeline", "worldbuilding", "style", "reference"]);
const projectSchema = z.object({ projectId: z.string().min(1) });

export const previewKnowledgeImport = createServerFn({ method: "POST" })
  .validator(z.object({
    projectId: z.string().min(1),
    fileName: z.string().min(1).max(500),
    content: z.string().min(1).max(2_000_000),
  }))
  .handler(async ({ data }) => {
    const server = await import("@/modules/studio/infrastructure/knowledge.server");
    return server.previewKnowledgeImportServer(data.projectId, data.fileName, data.content);
  });

export const getKnowledgeTemplates = createServerFn({ method: "POST" })
  .validator(projectSchema)
  .handler(async () => {
    const server = await import("@/modules/studio/infrastructure/knowledge.server");
    return server.getKnowledgeTemplatesServer();
  });

export const saveKnowledgeSource = createServerFn({ method: "POST" })
  .validator(z.object({
    projectId: z.string().min(1),
    path: z.string().min(1).max(1000),
    content: z.string().min(1).max(2_000_000),
    kind: kindSchema,
  }))
  .handler(async ({ data }) => {
    const server = await import("@/modules/studio/infrastructure/knowledge.server");
    return server.saveKnowledgeSourceServer(data.projectId, data.path, data.content, data.kind);
  });

export const rollbackKnowledgeRevision = createServerFn({ method: "POST" })
  .validator(z.object({
    projectId: z.string().min(1),
    revisionId: z.string().min(1).max(200),
  }))
  .handler(async ({ data }) => {
    const server = await import("@/modules/studio/infrastructure/knowledge.server");
    return server.rollbackKnowledgeRevisionServer(data.projectId, data.revisionId);
  });

export const searchKnowledgeSections = createServerFn({ method: "POST" })
  .validator(z.object({
    projectId: z.string().min(1),
    query: z.string().max(500),
    limit: z.number().int().min(1).max(100).optional(),
    categories: z.array(z.string().min(1).max(100)).max(30).optional(),
    pathPrefix: z.string().max(1000).optional(),
  }))
  .handler(async ({ data }) => {
    const server = await import("@/modules/studio/infrastructure/knowledge.server");
    return server.searchKnowledgeSectionsServer(data.projectId, data.query, {
      limit: data.limit,
      categories: data.categories,
      pathPrefix: data.pathPrefix,
    });
  });
