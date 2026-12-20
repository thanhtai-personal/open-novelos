export const NOVEL_OS_MODEL_POOL = [
  "hf.co/mradermacher/Qwen3.5-9B-Claude-4.6-HighIQ-INSTRUCT-HERETIC-UNCENSORED-GGUF:Q4_K_M",
  "hf.co/mradermacher/EVA-Qwen2.5-14B-v0.2-GGUF:Q4_K_M",
  "qwen3.5-inkos:9b",
] as const;

export type NovelOsLocalModel = typeof NOVEL_OS_MODEL_POOL[number];
export type AiRoutingKey = "outline" | "arc" | "chapterList" | "chapterSeed" | "scenePlan" | "writer" | "critic" | "revise" | "continuity" | "characterState" | "timelineSync";
export type AiRoutingRow = { model: NovelOsLocalModel; numCtx: number; temperature: number };
export type AiRoutingMap = Record<AiRoutingKey, AiRoutingRow>;

export const AI_ROUTE_META: ReadonlyArray<{ key: AiRoutingKey; label: string; labelEn: string; hint: string; hintEn: string }> = [
  { key: "outline", label: "Dàn ý tổng", labelEn: "Master outline", hint: "Logic, cấu trúc dài hạn", hintEn: "Logic and long-term structure" },
  { key: "arc", label: "Thiết kế arc", labelEn: "Arc design", hint: "Nhịp arc, mục tiêu và chuyển đoạn", hintEn: "Arc pacing, goals, and transitions" },
  { key: "chapterList", label: "Danh sách chương", labelEn: "Chapter list", hint: "Chia chương theo arc", hintEn: "Split arcs into chapters" },
  { key: "chapterSeed", label: "Tiêu đề + tóm tắt", labelEn: "Title + summary", hint: "Ngữ cảnh tùy chọn cho một chương", hintEn: "Optional context for a chapter" },
  { key: "scenePlan", label: "Kế hoạch file/cảnh", labelEn: "File / scene plan", hint: "Lập nhịp cho một file prose", hintEn: "Plan pacing for one prose file" },
  { key: "writer", label: "Viết chính văn", labelEn: "Prose writer", hint: "Sinh prose tiếng Việt", hintEn: "Generate project-language prose" },
  { key: "critic", label: "Kiểm tra", labelEn: "Critic", hint: "Canon, continuity, mục đích cảnh", hintEn: "Canon, continuity, and scene purpose" },
  { key: "revise", label: "Sửa văn", labelEn: "Revision", hint: "Chải prose sau critic", hintEn: "Polish prose after critique" },
  { key: "continuity", label: "Continuity", labelEn: "Continuity", hint: "Tóm tắt chương đã duyệt", hintEn: "Summarize approved chapters" },
  { key: "characterState", label: "Sync nhân vật", labelEn: "Character sync", hint: "Cập nhật một nhân vật theo chính văn mới nhất", hintEn: "Update one character from the latest manuscript" },
  { key: "timelineSync", label: "Sync timeline", labelEn: "Timeline sync", hint: "Cập nhật dòng thời gian theo chính văn mới nhất", hintEn: "Update the timeline from the latest manuscript" },
];

const HIGH_IQ = NOVEL_OS_MODEL_POOL[0];
const EVA = NOVEL_OS_MODEL_POOL[1];
const INKOS = NOVEL_OS_MODEL_POOL[2];

export const OPTIMAL_AI_ROUTING: AiRoutingMap = {
  outline: { model: HIGH_IQ, numCtx: 16384, temperature: 0.35 },
  arc: { model: HIGH_IQ, numCtx: 16384, temperature: 0.4 },
  chapterList: { model: HIGH_IQ, numCtx: 16384, temperature: 0.35 },
  chapterSeed: { model: HIGH_IQ, numCtx: 8192, temperature: 0.35 },
  scenePlan: { model: HIGH_IQ, numCtx: 8192, temperature: 0.3 },
  writer: { model: EVA, numCtx: 16384, temperature: 0.75 },
  critic: { model: HIGH_IQ, numCtx: 12288, temperature: 0.2 },
  revise: { model: EVA, numCtx: 16384, temperature: 0.6 },
  continuity: { model: INKOS, numCtx: 8192, temperature: 0.15 },
  characterState: { model: HIGH_IQ, numCtx: 12288, temperature: 0.2 },
  timelineSync: { model: HIGH_IQ, numCtx: 12288, temperature: 0.2 },
};

export type AiRoutingSettingsView = {
  baseUrl: string;
  routes: AiRoutingMap;
  installedModels: string[];
  online: boolean;
  error?: string;
};
