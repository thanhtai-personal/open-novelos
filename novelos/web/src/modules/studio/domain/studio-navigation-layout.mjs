export const PROJECT_DESTINATIONS = [
  { key: "write", label: "Soạn thảo", labelEn: "Write" },
  { key: "overview", label: "Tổng quan", labelEn: "Overview" },
  { key: "plan", label: "Kế hoạch", labelEn: "Plan" },
  { key: "review", label: "Duyệt bản thảo", labelEn: "Review" },
  { key: "publish", label: "Phát hành", labelEn: "Publish" },
  { key: "knowledge", label: "Tư liệu & phong cách", labelEn: "Material & style" },
  { key: "bible", label: "Tàng Thư & thế giới", labelEn: "Library & world" },
  { key: "quality", label: "Kiểm tra", labelEn: "Quality" },
  { key: "skills", label: "Kỹ năng AI", labelEn: "AI skills" },
  { key: "source-sync", label: "Nguồn & đồng bộ", labelEn: "Source & sync" },
  { key: "statistics", label: "Thống kê", labelEn: "Statistics" },
  { key: "ai-config", label: "Cấu hình AI", labelEn: "AI configuration" },
  { key: "settings", label: "Cài đặt", labelEn: "Settings" },
];

export const PROJECT_NAV_GROUPS = [
  { label: "Sáng tác", labelEn: "Authoring", items: ["write", "plan", "review", "bible"] },
  { label: "Tham chiếu", labelEn: "Reference", items: ["knowledge"] },
  { label: "Phát hành & đồng bộ", labelEn: "Publish & sync", items: ["publish", "source-sync"] },
  { label: "Dự án & công cụ", labelEn: "Project & tools", items: ["overview", "quality", "skills", "statistics", "ai-config", "settings"] },
];

export const PROJECT_SUBVIEWS = {
  plan: [
    { key: "outline", label: "Dàn ý", labelEn: "Outline" },
    { key: "ideas", label: "Ý tưởng", labelEn: "Ideas" },
    { key: "chapters", label: "Danh sách chương", labelEn: "Chapters" },
  ],
  review: [
    { key: "gpt", label: "Hộp duyệt", labelEn: "Review inbox" },
    { key: "raw", label: "Bản thô", labelEn: "Raw" },
    { key: "versions", label: "Phiên bản", labelEn: "Versions" },
  ],
  knowledge: [
    { key: "source", label: "Nguồn tư liệu", labelEn: "Source material" },
    { key: "style", label: "Phong cách", labelEn: "Style" },
  ],
  bible: [
    { key: "canon", label: "Tàng Thư Các", labelEn: "Library Pavilion" },
    { key: "library", label: "Thư viện", labelEn: "Library" },
    { key: "world", label: "Thế giới", labelEn: "World" },
    { key: "timeline", label: "Dòng thời gian", labelEn: "Timeline" },
    { key: "foreshadowing", label: "Phục bút", labelEn: "Foreshadowing" },
  ],
  quality: [
    { key: "audit", label: "Kiểm tra", labelEn: "Checks" },
    { key: "health", label: "Sức khỏe dữ liệu", labelEn: "Data health" },
  ],
};

const ROUTE_TAB_MAP = {
  write: "editor",
  overview: "overview",
  skills: "overview",
  publish: "publishing",
  statistics: "statistics",
  "ai-config": "aiConfig",
  settings: "settings",
  "source-sync": "sync",
};

const VIEW_TAB_MAP = {
  plan: { outline: "outline", ideas: "ideas", chapters: "plans" },
  review: { gpt: "reviews", raw: "raw", versions: "drafts" },
  knowledge: { source: "source", style: "style" },
  bible: { canon: "state", library: "library", world: "worldHistory", timeline: "timeline", foreshadowing: "foreshadowing" },
  quality: { audit: "audits", health: "structure" },
};

const DEFAULT_VIEWS = { plan: "outline", review: "gpt", knowledge: "source", bible: "canon", quality: "audit" };

export function canAccessGlobalStudioItem(href, role) {
  return !["/admin/analytics", "/admin/users"].includes(href) || role === "admin";
}

export function projectDestinationHref(projectId, destination, view) {
  const base = `/projects/${encodeURIComponent(projectId)}/${destination}`;
  const resolvedView = view ?? DEFAULT_VIEWS[destination];
  return resolvedView ? `${base}?view=${encodeURIComponent(resolvedView)}` : base;
}

export function projectRouteToStudioTab(destination, view) {
  const viewMap = VIEW_TAB_MAP[destination];
  if (viewMap) return viewMap[view] ?? viewMap[DEFAULT_VIEWS[destination]];
  return ROUTE_TAB_MAP[destination] ?? "editor";
}

export function projectDestinationForStudioTab(tab) {
  const rows = {
    editor: ["write"], overview: ["overview"], outline: ["plan", "outline"], ideas: ["plan", "ideas"], plans: ["plan", "chapters"],
    reviews: ["review", "gpt"], raw: ["review", "raw"], drafts: ["review", "versions"], publishing: ["publish"], source: ["knowledge", "source"], sync: ["source-sync"], style: ["knowledge", "style"],
    state: ["bible", "canon"], library: ["bible", "library"], worldHistory: ["bible", "world"], timeline: ["bible", "timeline"], foreshadowing: ["bible", "foreshadowing"], audits: ["quality", "audit"], structure: ["quality", "health"], statistics: ["statistics"], aiConfig: ["ai-config"], settings: ["settings"], codex: ["overview"], patches: ["review", "versions"],
  };
  return rows[tab] ?? rows.editor;
}
