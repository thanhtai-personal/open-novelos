import type { Dirent } from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import type { PublicChapterSnapshot } from "@/modules/publishing/domain/public-story-publication.types";
import { resolveWorkspaceProject } from "@/shared/server/project-workspace";

export async function readLocalPublicStorySnapshotServer(
  projectId: string,
): Promise<PublicChapterSnapshot[]> {
  const { project, root } = await resolveWorkspaceProject(projectId);
  const publicDir = path.join(root, project.websiteRoot || "web", "data", "chapters");
  let entries: Dirent[];
  try {
    entries = await fsp.readdir(publicDir, { withFileTypes: true });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }

  const chapters = await Promise.all(
    entries
      .filter((entry) => entry.isFile() && entry.name.toLowerCase().endsWith(".md"))
      .map(async (entry): Promise<PublicChapterSnapshot | null> => {
        const number = chapterFromName(entry.name);
        if (!number) return null;
        const markdown = (await fsp.readFile(path.join(publicDir, entry.name), "utf8")).normalize("NFC");
        const title = titleFromMarkdown(markdown, number);
        const content = stripLeadingHeading(markdown);
        if (!content) return null;
        return {
          number,
          title,
          content,
          excerpt: firstParagraph(content).slice(0, 500),
        } satisfies PublicChapterSnapshot;
      }),
  );

  return chapters
    .filter((chapter): chapter is PublicChapterSnapshot => chapter !== null)
    .sort((left, right) => left.number - right.number);
}

function chapterFromName(name: string) {
  return Number(name.match(/(?:Chuong-|chapter[-_]?)(\d+)/i)?.[1] ?? 0);
}

function titleFromMarkdown(content: string, chapter: number) {
  return content.match(/^#\s+Chương\s+\d+\s*(?:[-–—:]\s*)?(.+?)\s*$/mi)?.[1]?.trim()
    || `Chương ${chapter}`;
}

function stripLeadingHeading(content: string) {
  return content.replace(/^#\s+Chương\s+\d+[^\n]*\n+/iu, "").trim();
}

function firstParagraph(content: string) {
  return content.split(/\n\s*\n/u).map((part) => part.trim()).find(Boolean) ?? "";
}
