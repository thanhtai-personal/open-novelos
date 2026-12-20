/**
 * Plain-language labels for review proposals.
 *
 * The author never sees raw review type codes (OUTLINE_PROPOSAL,
 * PENDING_REVIEW, ...). Known types map to a short author-facing word;
 * anything unknown is humanized instead of shown as an enum.
 */
export function reviewTypeLabel(
  reviewType: string,
  targetType?: string,
): [string, string] {
  const type = reviewType.toUpperCase();
  if (type.includes("OUTLINE")) return ["Dàn ý", "Outline"];
  if (type.includes("CHAPTER")) return ["Chương", "Chapter"];
  if (type.includes("CANON")) return ["Tàng Thư Các", "Library Pavilion"];
  if (type.includes("IDEA") || targetType === "IDEA") {
    return ["Ý tưởng", "Idea"];
  }
  if (type.includes("MOTIF")) return ["Mô-típ", "Motif"];
  if (type.includes("SKILL")) return ["Kỹ năng", "Skill"];
  if (type.includes("CHARACTER")) return ["Nhân vật", "Character"];
  if (targetType === "ENTITY") return ["Hồ sơ", "Profile"];
  if (targetType === "DOCUMENT") return ["Tài liệu", "Document"];
  const humanized = reviewType
    .replace(/_PROPOSAL$/i, "")
    .replace(/_/g, " ")
    .trim()
    .toLowerCase()
    .replace(/^\w/, (char) => char.toUpperCase());
  return [humanized || "Đề xuất", humanized || "Proposal"];
}
