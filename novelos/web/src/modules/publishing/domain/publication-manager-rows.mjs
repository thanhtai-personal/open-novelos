export function buildPublicationManagerRows(approvedChapters, publishedChapters) {
  const approvedByNumber = new Map(
    approvedChapters.map((chapter) => [Number(chapter.number), chapter]),
  );
  const publishedByNumber = new Map(
    publishedChapters.map((chapter) => [Number(chapter.number), chapter]),
  );
  const numbers = new Set([...approvedByNumber.keys(), ...publishedByNumber.keys()]);

  return [...numbers]
    .filter((number) => Number.isFinite(number) && number > 0)
    .sort((left, right) => left - right)
    .map((number) => {
      const approved = approvedByNumber.get(number);
      const published = publishedByNumber.get(number);
      return {
        number,
        title: approved?.title ?? published?.title ?? `Chương ${number}`,
        excerpt: approved?.excerpt ?? published?.excerpt ?? "",
        content: approved?.content ?? "",
        documentId: approved?.documentId,
        approvedVersionId: approved?.approvedVersionId,
        approved: Boolean(approved),
        published: Boolean(published),
      };
    });
}
