import type { StudioTab } from "@/modules/studio/domain/studio.view-types";

export const STUDIO_NAVIGATION: ReadonlyArray<{ key: StudioTab; label: string; labelEn: string }> = [
  { key: "editor", label: "Soạn thảo chương", labelEn: "Chapter editor" },
  { key: "overview", label: "Tổng quan", labelEn: "Overview" },
  { key: "outline", label: "Dàn ý", labelEn: "Outline" },
  { key: "ideas", label: "Ý tưởng", labelEn: "Ideas" },
  { key: "reviews", label: "Hộp duyệt", labelEn: "Review inbox" },
  { key: "plans", label: "Danh sách chương", labelEn: "Chapter list" },
  { key: "raw", label: "Kho bản thô", labelEn: "Raw archive" },
  { key: "drafts", label: "Bản đang sửa / Bản đã duyệt", labelEn: "Author edit / Approved" },
  { key: "publishing", label: "Phát hành đa kênh", labelEn: "Multi-channel publishing" },
  { key: "source", label: "Nguồn tư liệu", labelEn: "Source material" },
  { key: "sync", label: "Nguồn & đồng bộ", labelEn: "Source & sync" },
  { key: "style", label: "Phong cách", labelEn: "Style" },
  { key: "library", label: "Thư viện", labelEn: "Library" },
  { key: "audits", label: "Kiểm tra", labelEn: "Audits" },
  { key: "structure", label: "Sức khỏe dữ liệu", labelEn: "Data health" },
  { key: "state", label: "Tàng Thư Các", labelEn: "Library Pavilion" },
  { key: "worldHistory", label: "Thế giới", labelEn: "World" },
  { key: "timeline", label: "Dòng thời gian", labelEn: "Timeline" },
  { key: "foreshadowing", label: "Phục bút", labelEn: "Foreshadowing" },
  { key: "codex", label: "Tác vụ Codex", labelEn: "Codex jobs" },
  { key: "patches", label: "Duyệt bản vá", labelEn: "Patch review" },
  { key: "statistics", label: "Thống kê", labelEn: "Statistics" },
  { key: "aiConfig", label: "Cấu hình AI", labelEn: "AI configuration" },
  { key: "settings", label: "Cài đặt", labelEn: "Settings" },
];

export const CRITICAL_DIMENSIONS = [
  {
    key: "continuity",
    label: "Liên tục cốt truyện",
    labelEn: "Story continuity",
    description: "Không phá dữ liệu đã duyệt, trạng thái và sự kiện đã chốt.",
    descriptionEn: "Do not break canon, settled state, or established events.",
  },
  {
    key: "scenePurpose",
    label: "Mục đích cảnh",
    labelEn: "Scene purpose",
    description: "Mỗi cảnh phải có chức năng rõ trong chương.",
    descriptionEn: "Every scene must have a clear function in the chapter.",
  },
  {
    key: "characterAgency",
    label: "Chủ động của nhân vật",
    labelEn: "Character agency",
    description: "Nhân vật hành động theo mục tiêu, hiểu biết và tính cách.",
    descriptionEn: "Characters act from their own goals, knowledge, and personality.",
  },
  {
    key: "genreFit",
    label: "Đúng chất thể loại",
    labelEn: "Genre fit",
    description: "Giữ đúng chất tiên hiệp/huyền huyễn và văn phong dự án.",
    descriptionEn: "Preserve the project's xianxia/xuanhuan genre feel and voice.",
  },
] as const;
