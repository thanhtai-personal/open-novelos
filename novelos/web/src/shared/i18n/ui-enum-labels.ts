type Translate = (vi: string, en: string) => string;

const ENUM_LABELS: Record<string, readonly [string, string]> = {
  ACTIVE: ["Đang dùng", "Active"],
  APPROVED: ["Đã duyệt", "Approved"],
  ARCHIVED: ["Đã lưu trữ", "Archived"],
  CANDIDATE: ["Ứng viên", "Candidate"],
  CLOSED: ["Đã đóng", "Closed"],
  CONFLICT: ["Xung đột", "Conflict"],
  CONSIDERED: ["Đang cân nhắc", "Considered"],
  CURRENT: ["Hiện hành", "Current"],
  DEPRECATED: ["Ngừng khuyến nghị", "Deprecated"],
  DRAFT: ["Bản nháp", "Draft"],
  ERROR: ["Có lỗi", "Error"],
  EXPIRED: ["Đã hết hạn", "Expired"],
  FAILED: ["Thất bại", "Failed"],
  INBOX: ["Hộp thư đến", "Inbox"],
  LOCAL: ["Cục bộ", "Local"],
  NOT_CONFIGURED: ["Chưa cấu hình", "Not configured"],
  OPEN: ["Đang mở", "Open"],
  PAUSED: ["Tạm dừng", "Paused"],
  PENDING: ["Đang chờ", "Pending"],
  PLANNED: ["Đã lên kế hoạch", "Planned"],
  PROPOSED: ["Đề xuất", "Proposed"],
  READY: ["Sẵn sàng", "Ready"],
  REJECTED: ["Đã từ chối", "Rejected"],
  REVOKED: ["Đã thu hồi", "Revoked"],
  SETTLED: ["Đã chốt", "Settled"],
  SUPERSEDED: ["Đã được thay thế", "Superseded"],
  SYNCED: ["Đã đồng bộ", "Synced"],
  UNLINKED: ["Chưa liên kết", "Unlinked"],
  UPLOADING: ["Đang tải lên", "Uploading"],
  USED: ["Đã dùng", "Used"],
  RAW: ["Bản thô", "Raw draft"],
  EDIT: ["Bản đang sửa", "Author edit"],
  PUBLIC: ["Bản độc giả", "Reader version"],
  PRIVATE: ["Riêng tư", "Private"],
  PENDING_REVIEW: ["Chờ bạn duyệt", "Awaiting your review"],
  OUTLINE_PROPOSAL: ["Đề xuất dàn ý", "Outline proposal"],
  CHAPTER_PROPOSAL: ["Đề xuất chương", "Chapter proposal"],
  CANON_PROPOSAL: ["Đề xuất vào Tàng Thư Các", "Canon proposal"],
  ENTITY_PROPOSAL: ["Đề xuất nhân vật/thực thể", "Entity proposal"],
  DOCUMENT_PROPOSAL: ["Đề xuất tài liệu", "Document proposal"],
  HIGH: ["Cao", "High"],
  MEDIUM: ["Vừa", "Medium"],
  LOW: ["Thấp", "Low"],
  CHAPTER_RAW: ["Chương bản thô", "Raw chapter"],
  CHAPTER: ["Chương", "Chapter"],
  CHARACTER: ["Nhân vật", "Character"],
  DOCUMENT: ["Tài liệu", "Document"],
  ENTITY: ["Nhân vật / thực thể", "Entity"],
  WORLD_STATE: ["Diễn tiến thế giới", "World state"],
  OUTLINE: ["Dàn ý", "Outline"],
  CANON: ["Tàng Thư Các", "Library Pavilion"],
  IDEA: ["Ý tưởng", "Idea"],
  MOTIF: ["Mô-típ", "Motif"],
  LOCATION: ["Địa điểm", "Location"],
  FACTION: ["Thế lực", "Faction"],
  ITEM: ["Vật phẩm", "Item"],
  EVENT: ["Sự kiện", "Event"],
  IN_PROGRESS: ["Đang làm", "In progress"],
  COMPLETED: ["Hoàn tất", "Completed"],
  CANCELLED: ["Đã hủy", "Cancelled"],
  UNKNOWN: ["Chưa rõ", "Unknown"],
  STALE: ["Đã cũ, cần cập nhật nền", "Outdated"],
  SYNCING: ["Đang đồng bộ", "Syncing"],
  LOCAL_ONLY: ["Chỉ có trên máy", "Local only"],
  CLOUD_ONLY: ["Chỉ có trên đám mây", "Cloud only"],
  NEEDS_REVIEW: ["Cần bạn xem lại", "Needs your review"],
  READY_FOR_READ: ["Bản độc giả", "Reader version"],
  PUBLISHED: ["Đã phát hành", "Published"],
  UNPUBLISHED: ["Chưa phát hành", "Unpublished"],
  WORKING: ["Bản làm việc", "Working copy"],
  RELEASE: ["Bản chốt", "Release"],
  LEGACY: ["Bản cũ", "Legacy"],
  GLOBAL: ["Dùng chung", "Shared"],
  AUTHOR: ["Của tác giả", "Author"],
  PROJECT: ["Trong truyện này", "This story"],
  NEEDS_INITIAL_AUDIT: ["Cần kiểm tra lần đầu", "Needs initial check"],
  CONTRACT_HOLD: ["Đang giữ theo thỏa thuận", "On contract hold"],
  NON_CANON: ["Chưa vào Tàng Thư Các", "Not canon yet"],
  CRITICAL: ["Nghiêm trọng", "Critical"],
  WARNING: ["Cảnh báo", "Warning"],
  INFO: ["Thông tin", "Info"],
  NOTE: ["Ghi chú", "Note"],
  SPINE: ["Trục chính", "Spine"],
  PHASE: ["Giai đoạn", "Phase"],
  ARC: ["Mạch truyện", "Arc"],
  ARC_OUTLINE: ["Dàn ý mạch truyện", "Arc outline"],
  SEQUENCE: ["Chuỗi sự kiện", "Sequence"],
  CHAPTER_LIST: ["Danh sách chương", "Chapter list"],
  TIMELINE: ["Dòng thời gian", "Timeline"],
  STYLE_GUIDE: ["Hướng dẫn phong cách", "Style guide"],
  POWER: ["Hệ sức mạnh", "Power system"],
  WORLD: ["Thế giới", "World"],
  CHARACTER_REFERENCE: ["Hồ sơ nhân vật", "Character profile"],
  FORESHADOW: ["Phục bút", "Foreshadowing"],
  SKILL: ["Kỹ năng AI", "AI skill"],
  PROJECT_DATA: ["Dữ liệu dự án", "Project data"],
  DRAFT_PLAN: ["Kế hoạch chương (nháp)", "Chapter plan (draft)"],
  REFINES_FROM: ["Chi tiết hóa từ cục cha", "Refines parent unit"],
  SEQUENCE_NEXT: ["Chương tiếp theo", "Next chapter"],
  OUTLINE_LINKS_CANON: ["Liên kết Tàng Thư Các", "Links to canon"],
  SOURCE_REFERENCES: ["Tham chiếu nguồn", "Source reference"],
  CONTAINS: ["Chứa", "Contains"],
  PARENT: ["Cục cha", "Parent unit"],
  APPEARS: ["Xuất hiện trong chương", "Appears in chapter"],
  STATE_CHANGED_OFF_PAGE: ["Trạng thái đổi ngoài trang", "State changed off-page"],
  USE_WHEN: ["Dùng khi", "Use when"],
  SCENE_CLASS: ["Loại cảnh", "Scene class"],
  SCENE_TYPE: ["Kiểu cảnh", "Scene type"],
  SEARCH_TERMS: ["Từ khóa tìm", "Search terms"],
  FACETS: ["Nhóm lọc", "Filter groups"],
  SOURCE: ["Nguồn", "Source"],
  ID: ["Mã", "ID"],
  WRITING_RULE: ["Quy tắc viết", "Writing rule"],
  WRITING_CRAFT: ["Kỹ thuật viết", "Writing craft"],
  WRITING_GENRE: ["Thể loại", "Genre"],
  WRITING_ANTI_PATTERN: ["Lỗi cần tránh", "Anti-pattern"],
  WRITING_RUBRIC: ["Tiêu chí chấm", "Rubric"],
  STYLE: ["Phong cách", "Style"],
  GOVERNANCE: ["Quy tắc chung", "Governance"],
  SUPPORTING: ["Tham khảo", "Reference"],
  CHAPTER_OUTLINE: ["Dàn ý chương", "Chapter outline"],
  CHAPTER_WRITING: ["Viết chương", "Chapter writing"],
  CONTINUITY: ["Liên tục cốt truyện", "Continuity"],
  CRITIQUE: ["Đánh giá", "Critique"],
  IDEATION: ["Lên ý tưởng", "Ideation"],
  POV: ["Góc nhìn", "Point of view"],
  REVISION: ["Chỉnh sửa", "Revision"],
  SCENE_WRITING: ["Viết cảnh", "Scene writing"],
  XIANXIA_AUTHENTICITY: ["Chất tiên hiệp", "Xianxia authenticity"],
  XIANXIA: ["Tiên hiệp", "Xianxia"],
  WUXIA: ["Võ hiệp", "Wuxia"],
  CLASSICAL: ["Cổ điển", "Classical"],
  HISTORICAL: ["Lịch sử", "Historical"],
  PALACE_INTRIGUE: ["Cung đấu", "Palace intrigue"],
  FANTASY: ["Huyền huyễn", "Fantasy"],
  URBAN: ["Đô thị", "Urban"],
  ROMANCE: ["Ngôn tình", "Romance"],
  MYSTERY: ["Trinh thám", "Mystery"],
  HORROR: ["Kinh dị", "Horror"],
  MILITARY: ["Quân sự", "Military"],
  APOCALYPSE: ["Mạt thế", "Apocalypse"],
  SCI_FI: ["Khoa học viễn tưởng", "Sci-fi"],
  CYBERPUNK: ["Cyberpunk", "Cyberpunk"],
  GAME_SYSTEM: ["Hệ thống game", "Game system"],
  SCHOOL_YOUTH: ["Học đường", "School youth"],
  WRITER: ["Viết", "Writer"],
  CRITIC: ["Đánh giá", "Critic"],
  REVISER: ["Chỉnh sửa", "Reviser"],
  NOT_REQUESTED: ["Chưa đề nghị", "Not requested"],
  SYNC: ["Đồng bộ", "Sync"],
  USER: ["Tác giả", "Author"],
  GPT: ["GPT", "GPT"],
  ADMIN_PROMOTION: ["Quản trị duyệt lên hệ thống", "Admin promotion"],
  VI: ["Tiếng Việt", "Vietnamese"],
  REFERENCE: ["Tài liệu tham khảo", "Reference"],
  RESEARCH: ["Nghiên cứu", "Research"],
  PROFILE: ["Hồ sơ", "Profile"],
  SETTING: ["Bối cảnh", "Setting"],
  HISTORY: ["Lịch sử", "History"],
  GEOGRAPHY: ["Địa lý", "Geography"],
  CULTURE: ["Văn hóa", "Culture"],
  RELIGION: ["Tín ngưỡng", "Religion"],
  ECONOMY: ["Kinh tế", "Economy"],
  POLITICS: ["Chính trị", "Politics"],
  MAGIC: ["Phép thuật", "Magic"],
  TECHNOLOGY: ["Công nghệ", "Technology"],
  LANGUAGE: ["Ngôn ngữ", "Language"],
  CALENDAR: ["Lịch pháp", "Calendar"],
  MAP: ["Bản đồ", "Map"],
  GENEALOGY: ["Gia phả", "Genealogy"],
  BESTIARY: ["Yêu thú", "Bestiary"],
  ARTIFACT: ["Pháp bảo", "Artifact"],
  TECHNIQUE: ["Công pháp", "Technique"],
  SECT: ["Tông môn", "Sect"],
  CLAN: ["Gia tộc", "Clan"],
  RACE: ["Chủng tộc", "Race"],
  REALM: ["Cảnh giới", "Realm"],
  BATTLE: ["Chiến đấu", "Battle"],
  DIALOGUE: ["Đối thoại", "Dialogue"],
  TRANSITION: ["Chuyển cảnh", "Transition"],
  EXPOSITION: ["Giới thiệu", "Exposition"],
  CLIMAX: ["Cao trào", "Climax"],
  TRAINING: ["Tu luyện", "Training"],
  JOURNEY: ["Hành trình", "Journey"],
  MEETING: ["Gặp gỡ", "Meeting"],
  CONFLICT_SCENE: ["Xung đột", "Conflict scene"],
  DAILY_LIFE: ["Đời thường", "Daily life"],
  CEREMONY: ["Lễ nghi", "Ceremony"],
  TRAVEL: ["Di chuyển", "Travel"],
  INVESTIGATION: ["Điều tra", "Investigation"],
  NEGOTIATION: ["Đàm phán", "Negotiation"],
  BETRAYAL: ["Phản bội", "Betrayal"],
  REVELATION: ["Bí mật hé lộ", "Revelation"],
  FLASHBACK: ["Hồi tưởng", "Flashback"],
  DREAM: ["Mộng cảnh", "Dream"],
  COMEDY: ["Hài hước", "Comedy"],
  TENSION: ["Căng thẳng", "Tension"],
  WORLDBUILDING: ["Xây dựng thế giới", "Worldbuilding"],
  WORLD_BUILDING: ["Xây dựng thế giới", "World building"],
  PLOT: ["Cốt truyện", "Plot"],
  PLOT_POINT: ["Điểm nút cốt truyện", "Plot point"],
  PLOT_POINTS: ["Điểm nút cốt truyện", "Plot points"],
  STORY_STRUCTURE: ["Cấu trúc truyện", "Story structure"],
  CHARACTER_DEVELOPMENT: ["Phát triển nhân vật", "Character development"],
  CHARACTER_ARC: ["Hành trình nhân vật", "Character arc"],
  THEME: ["Chủ đề", "Theme"],
  THEMES: ["Chủ đề", "Themes"],
  SETTING_DESCRIPTION: ["Mô tả bối cảnh", "Setting description"],
  ACTION: ["Hành động", "Action"],
  ACTION_SCENE: ["Cảnh hành động", "Action scene"],
  EMOTION: ["Cảm xúc", "Emotion"],
  ATMOSPHERE: ["Không khí", "Atmosphere"],
  PACING: ["Nhịp truyện", "Pacing"],
  FORESHADOWING: ["Phục bút", "Foreshadowing"],
  WORLDBUILDING_NOTES: ["Ghi chú thế giới", "Worldbuilding notes"],
  RESEARCH_NOTES: ["Ghi chú nghiên cứu", "Research notes"],
  INSPIRATION: ["Cảm hứng", "Inspiration"],
  REFERENCE_MATERIAL: ["Tư liệu tham khảo", "Reference material"],
  STYLE_REFERENCE: ["Tham chiếu phong cách", "Style reference"],
  VOICE: ["Giọng văn", "Voice"],
  TONE: ["Giọng điệu", "Tone"],
  NARRATIVE: ["Kể chuyện", "Narrative"],
  STRUCTURE: ["Cấu trúc", "Structure"],
  OUTLINE_NOTES: ["Ghi chú dàn ý", "Outline notes"],
  CHAPTER_NOTES: ["Ghi chú chương", "Chapter notes"],
};

export function localizeUiEnum(value: string | null | undefined, t: Translate) {
  if (!value) return "—";
  const normalized = value
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[\s-]+/g, "_")
    .toUpperCase();
  const pair = ENUM_LABELS[normalized];
  if (pair) return t(pair[0], pair[1]);
  // Unknown enum: never shout SCREAMING_SNAKE_CASE at the author.
  // Short words stay uppercase so acronyms survive (AI_CREDIT -> "AI credit").
  const words = normalized
    .split("_")
    .filter(Boolean)
    .map((word) => (word.length <= 3 ? word : word.toLowerCase()));
  const humanized = words.join(" ").trim();
  return humanized ? humanized.charAt(0).toUpperCase() + humanized.slice(1) : "—";
}

const TAG_PREFIX_LABELS: Record<string, readonly [string, string]> = {
  faction: ["Thế lực", "Faction"],
  location: ["Địa điểm", "Location"],
  power: ["Hệ sức mạnh", "Power"],
  character: ["Nhân vật", "Character"],
  event: ["Sự kiện", "Event"],
  item: ["Vật phẩm", "Item"],
  arc: ["Mạch truyện", "Arc"],
  theme: ["Chủ đề", "Theme"],
  world: ["Thế giới", "World"],
  canon: ["Tàng Thư Các", "Canon"],
  realm: ["Cảnh giới", "Realm"],
  sect: ["Tông môn", "Sect"],
  technique: ["Công pháp", "Technique"],
  artifact: ["Pháp bảo", "Artifact"],
  place: ["Địa điểm", "Place"],
  person: ["Nhân vật", "Person"],
  organization: ["Tổ chức", "Organization"],
  organisation: ["Tổ chức", "Organization"],
  clan: ["Gia tộc", "Clan"],
  race: ["Chủng tộc", "Race"],
  system: ["Hệ thống", "System"],
  rule: ["Quy tắc", "Rule"],
  band: ["Dải", "Band"],
  stage: ["Giai đoạn", "Stage"],
  phase: ["Giai đoạn", "Phase"],
  level: ["Cấp", "Level"],
  tier: ["Bậc", "Tier"],
  rank: ["Hạng", "Rank"],
  he: ["Hệ", "System"],
  nap: ["Nạp", "Charge"],
  volume: ["Quyển", "Volume"],
  book: ["Quyển", "Book"],
  part: ["Phần", "Part"],
  chapter: ["Chương", "Chapter"],
  scene: ["Cảnh", "Scene"],
  vol: ["Quyển", "Volume"],
  ch: ["Chương", "Chapter"],
};

// Unambiguous xianxia name syllables, so a stored slug reads as a name
// ("thien-dao-vien" -> "Thiên Đạo Viện") instead of raw slug text.
const SLUG_SYLLABLES: Record<string, string> = {
  thien: "Thiên", dao: "Đạo", vien: "Viện", men: "Mệnh", mon: "Môn",
  kiem: "Kiếm", tung: "Tung", than: "Thần", tong: "Tông", lac: "Lạc",
  hong: "Hồng", ngo: "Ngô", gia: "Gia", dong: "Động", dia: "Địa",
  diem: "Điểm", minh: "Minh", ma: "Ma", thanh: "Thánh", dien: "Điện",
  son: "Sơn", van: "Vân", tuy: "Túy", linh: "Linh", khi: "Khí",
  hoang: "Hoang", co: "Cổ", nguyen: "Nguyên", quy: "Quỷ", long: "Long",
  phat: "Phật", tien: "Tiên", nhan: "Nhân", vat: "Vật", the: "Thế",
  luc: "Lực", phap: "Pháp", bao: "Bảo", canh: "Cảnh", gioi: "Giới",
  vuong: "Vương", de: "Đế", ton: "Tôn", quan: "Quân",
  nam: "Nam", bac: "Bắc", tay: "Tây", trung: "Trung", chau: "Châu", phu: "Phủ", trang: "Trang", dinh: "Đình", cung: "Cung",
  cac: "Các", thu: "Thư", tang: "Tàng", ngoc: "Ngọc", giao: "Giao",
  tam: "Tam", xuan: "Xuân",
  ha: "Hạ", kim: "Kim", moc: "Mộc", thuy: "Thủy",
  hoa: "Hỏa", tho: "Thổ", loi: "Lôi", phong: "Phong", bang: "Băng",
  quang: "Quang", am: "Âm", duong: "Dương", hon: "Hỗn", don: "Độn",
  thai: "Thái", so: "Sơ", vo: "Vô", cuc: "Cực", cuu: "Cửu", tieu: "Tiểu",
  dai: "Đại", tu: "Tu", luyen: "Luyện", truc: "Trúc", dan: "Đan", anh: "Anh", hu: "Hư", hop: "Hợp", thua: "Thừa",
};

/** Display name for a slug value; pure codes stay out of the author surface. */
function prettifyTagValue(raw: string): string | null {
  const value = raw.trim();
  if (!value) return null;
  // Pure code values ("B7/TD9/TD8", "TD9") belong in technical details,
  // not on the author-facing chip.
  const tokens = value.split(/[\s/_-]+/).filter(Boolean);
  if (tokens.length && tokens.every((token) => /^[A-Za-z]{0,3}\d+[A-Za-z0-9]*$/.test(token))) {
    return null;
  }
  if (/^[a-z0-9]+(?:[-_][a-z0-9]+)+$/.test(value)) {
    return value
      .split(/[-_]+/)
      .map((word) => SLUG_SYLLABLES[word] ?? (word.charAt(0).toUpperCase() + word.slice(1)))
      .join(" ");
  }
  return value.replace(/[_-]+/g, " ");
}

/** Author label for a stored tag like "faction:minh-than-tong". */
export function localizeUiTag(tag: string, t: Translate) {
  const cleaned = tag.trim().replace(/^[\[\]"']+|[\[\]"']+$/g, "");
  const colon = cleaned.indexOf(":");
  const slash = cleaned.indexOf("/");
  const separator = colon > 0 ? colon
    : slash > 0 && TAG_PREFIX_LABELS[cleaned.slice(0, slash).trim().toLowerCase()] ? slash : -1;
  if (separator <= 0) {
    // Code-like tags (HE-01, Band-B7, Stage-2, NAP-001, ARC-3) read as a
    // Vietnamese group label plus its number, never as a raw code.
    const code = cleaned.match(/^([A-Za-z]+)[-_]([A-Za-z0-9][A-Za-z0-9-_]*)$/);
    if (code && !ENUM_LABELS[cleaned.replace(/[\s-]+/g, "_").toUpperCase()]) {
      const pair = TAG_PREFIX_LABELS[code[1].toLowerCase()];
      const rest = code[2].replace(/[_-]+/g, " ").toUpperCase();
      if (pair) return `${t(pair[0], pair[1])} ${rest}`;
      if (/\d/.test(code[2])) return `${t("Mã tham chiếu", "Reference")} ${code[1].toUpperCase()} ${rest}`;
    }
    return localizeUiEnum(cleaned, t);
  }
  const prefix = cleaned.slice(0, separator).trim().toLowerCase();
  const value = prettifyTagValue(cleaned.slice(separator + 1));
  const pair = TAG_PREFIX_LABELS[prefix];
  if (!pair) return value ? `${localizeUiEnum(prefix, t)}: ${value}` : localizeUiEnum(prefix, t);
  return value ? `${t(pair[0], pair[1])}: ${value}` : t(pair[0], pair[1]);
}
