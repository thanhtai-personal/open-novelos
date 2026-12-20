import type { StoryClassification } from "@novelos/root/shared/story-markdown/story-markdown-structure.mjs";

export function classifyStoryPath(
  sourceRef: string,
  content?: string,
): StoryClassification | null;
export function characterNodeType(content: string): string;
export function inferEntityType(title: string, content: string): string;
