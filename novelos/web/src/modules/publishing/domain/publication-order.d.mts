export function sortPublicationChapters<T extends { number?: unknown; title?: unknown }>(
  chapters: readonly T[],
  direction?: "asc" | "desc",
): T[];
