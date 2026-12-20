import { BookOpenText, CheckCircle2, ExternalLink, Globe2, Loader2, RefreshCw, Save } from "lucide-react";
import { useState } from "react";
import type { StudioController } from "@/modules/studio/presentation/hooks/useStudioController";
import { humanDate, shortHash } from "@/modules/studio/presentation/utils/studio-formatters";
import { Diagnostic, Field, Panel } from "@/modules/studio/presentation/components/StudioUi";
import { MobileCollapsible } from "@/modules/studio/presentation/components/MobileCollapsible";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { EditorialPageHeader } from "@/shared/presentation/EditorialPageHeader";
import { ProjectToolsDirectory } from "@/modules/studio/presentation/components/ProjectToolsDirectory";
import { AiSupporterLearningPreference } from "@/modules/studio/presentation/components/AiSupporterLearningPreference";
import { SecondaryInfoButton, SecondaryInfoDrawer } from "@/shared/presentation/SecondaryInfoDrawer";

const WRITING_GENRES = ["xianxia", "wuxia", "classical", "historical", "palace-intrigue", "fantasy", "urban", "romance", "mystery", "horror", "military", "apocalypse", "sci-fi", "cyberpunk", "game-system", "school-youth"];
const REGISTERS = ["colloquial", "neutral", "formal", "classical", "archaic", "technical"];

const OPTION_LABELS: Record<string, readonly [string, string]> = {
  xianxia: ["Tiên hiệp", "Xianxia"],
  wuxia: ["Võ hiệp", "Wuxia"],
  classical: ["Cổ điển", "Classical"],
  historical: ["Lịch sử", "Historical"],
  "palace-intrigue": ["Cung đấu", "Palace intrigue"],
  fantasy: ["Kỳ ảo", "Fantasy"],
  urban: ["Đô thị", "Urban"],
  romance: ["Tình cảm", "Romance"],
  mystery: ["Bí ẩn", "Mystery"],
  horror: ["Kinh dị", "Horror"],
  military: ["Quân sự", "Military"],
  apocalypse: ["Tận thế", "Apocalypse"],
  "sci-fi": ["Khoa học viễn tưởng", "Science fiction"],
  cyberpunk: ["Cyberpunk", "Cyberpunk"],
  "game-system": ["Hệ thống trò chơi", "Game system"],
  "school-youth": ["Thanh xuân học đường", "School youth"],
  colloquial: ["Khẩu ngữ", "Colloquial"],
  neutral: ["Trung tính", "Neutral"],
  formal: ["Trang trọng", "Formal"],
  archaic: ["Cổ ngữ", "Archaic"],
  technical: ["Kỹ thuật", "Technical"],
  low: ["Thấp", "Low"],
  medium: ["Vừa", "Medium"],
  high: ["Cao", "High"],
  none: ["Không dùng", "None"],
  "technical-only": ["Chỉ dùng cho thuật ngữ kỹ thuật", "Technical terms only"],
  "character-speech": ["Chỉ dùng trong lời thoại nhân vật", "Character speech only"],
  allowed: ["Cho phép", "Allowed"],
  natural: ["Tự nhiên", "Natural"],
  stylized: ["Cách điệu", "Stylized"],
  light: ["Nhẹ", "Light"],
  rich: ["Phong phú", "Rich"],
  dense: ["Dày", "Dense"],
};

export function SettingsTab({ studio }: { studio: StudioController }) {
  const { language, t } = useUiLanguage();
  const {
    data,
    busy,
    settingsDraft,
    setSettingsDraft,
    settingsDirty,
    saveSettings,
    restoreSettings,
    sync,
  } = studio;
  const [toolsOpen, setToolsOpen] = useState(false);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  if (!data || !settingsDraft) return null;

  return (
    <div className="grid gap-3 pb-24 sm:gap-4">
      <div className="flex flex-wrap gap-2">
        <SecondaryInfoButton label={t("Trung tâm công cụ dự án", "Project tool center")} onClick={() => setToolsOpen(true)} />
        <SecondaryInfoButton label={t("Quyền riêng tư AI & phong cách viết", "AI privacy & writing style")} onClick={() => setPrivacyOpen(true)} />
      </div>
      <SecondaryInfoDrawer open={toolsOpen} onClose={() => setToolsOpen(false)} title={t("Trung tâm công cụ dự án", "Project tool center")} wide>
        <ProjectToolsDirectory onSelectTab={(tab) => { setToolsOpen(false); studio.setTab(tab); }} />
      </SecondaryInfoDrawer>
      <div id="project-settings-details" className="scroll-mt-20" />
      <EditorialPageHeader
        eyebrow={t("Dự án · Vận hành", "Project · Runtime")}
        title={t("Cài đặt vận hành", "Runtime settings")}
        description={t("Cấu hình kênh phát hành và thông tin vận hành riêng cho dự án này. NovelOS cho ChatGPT được quản lý trong Cài đặt tài khoản.", "Configure this project’s publishing channel and runtime information. NovelOS for ChatGPT is managed in Account settings.")}
        compact
      />

      <div className="sticky top-[4.25rem] z-20 flex flex-wrap items-center justify-between gap-3 border-y border-border/80 bg-background/95 p-3 transition-[top,background-color,border-color] duration-200 sm:px-4">
        <div className="min-w-0">
          <div className="text-sm font-medium text-slate-200">{settingsDirty ? t("Có thay đổi vận hành chưa lưu", "Unsaved runtime changes") : t("Thiết lập vận hành đã đồng bộ", "Runtime is synchronized")}</div>
          <div className="truncate text-[11px] text-slate-600">{t("Cài đặt riêng của truyện này", "Settings for this story only")}</div>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={restoreSettings} disabled={!settingsDirty || busy !== null} className="h-9 rounded-md border border-slate-700 px-3 text-sm transition-[background-color,border-color,color,opacity] duration-200 hover:bg-slate-800 disabled:opacity-40">{t("Khôi phục", "Restore")}</button>
          <button type="button" onClick={() => void saveSettings()} disabled={!settingsDirty || busy !== null} className="inline-flex h-9 items-center justify-center gap-2 rounded-md bg-indigo-500 px-4 text-sm font-semibold text-white transition-[background-color,opacity] duration-200 hover:bg-indigo-400 disabled:opacity-40">
            {busy === "settings" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {t("Lưu thiết lập", "Save runtime")}
          </button>
        </div>
      </div>

      <SecondaryInfoDrawer
        open={privacyOpen}
        onClose={() => setPrivacyOpen(false)}
        title={t("Quyền riêng tư AI & phong cách viết", "AI privacy & writing style")}
        wide
      >
        <div className="grid gap-4">
      {data.cloudSync.remoteProjectId && (
        <AiSupporterLearningPreference projectId={data.cloudSync.remoteProjectId} localProjectId={data.project.id} />
      )}


      <Panel
        title={t("Phong cách viết", "Writing style")}
        subtitle={t("Giọng văn của tác phẩm nằm ở mục Phong cách. Chọn hồ sơ giọng văn ở đó để dùng xuyên suốt quá trình sáng tác.", "The work's voice lives under Style. Pick a voice profile there to use it throughout writing.")}
        icon={<BookOpenText className="h-4 w-4" />}
      >
        <p className="text-sm leading-6 text-slate-400">
          {t("Thiết lập này chỉ giữ các tiêu chí ngôn ngữ và thể loại dùng cho runtime cục bộ. Style Profile chính thức không lưu trong writingProfile cục bộ để tránh hai nguồn dữ liệu phong cách.", "These controls retain local language and genre preferences only. The authoritative Style Profile is not duplicated in local writingProfile settings.")}
        </p>
      </Panel>

        </div>
      </SecondaryInfoDrawer>

      <Panel
        title={t("Hồ sơ lời văn", "Project writing profile")}
        subtitle={t("Tách thể loại, phong cách và sắc thái để hệ thống tự chọn kỹ năng phù hợp với từng cảnh.", "Keep genre, style and register separate so the runtime can route scene capabilities.")}
        icon={<BookOpenText className="h-4 w-4" />}
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Field label={t("Ngôn ngữ", "Language")}><select value={settingsDraft.writingProfile.language} onChange={(event) => setSettingsDraft({ ...settingsDraft, writingProfile: { ...settingsDraft.writingProfile, language: event.target.value } })} className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm"><option value="vi">{t("Tiếng Việt", "Vietnamese")}</option></select></Field>
          <Field label={t("Thể loại chính", "Primary genre")}><select value={settingsDraft.writingProfile.primaryGenre} onChange={(event) => setSettingsDraft({ ...settingsDraft, writingProfile: { ...settingsDraft.writingProfile, primaryGenre: event.target.value } })} className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm">{WRITING_GENRES.map((genre) => <option key={genre} value={genre}>{t(OPTION_LABELS[genre][0], OPTION_LABELS[genre][1])}</option>)}</select></Field>
          <Field label={t("Thể loại phụ", "Secondary genres")} hint={t("Phân cách bằng dấu phẩy", "Comma separated")}><input value={settingsDraft.writingProfile.secondaryGenres.join(", ")} onChange={(event) => setSettingsDraft({ ...settingsDraft, writingProfile: { ...settingsDraft.writingProfile, secondaryGenres: event.target.value.split(",").map((value) => value.trim()).filter(Boolean) } })} className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm" /></Field>
          <Field label={t("Phong cách", "Writing style")} hint={t("Ví dụ: giàu hình ảnh, tiết chế", "Example: cinematic, restrained")}><input value={settingsDraft.writingProfile.styleProfile.join(", ")} onChange={(event) => setSettingsDraft({ ...settingsDraft, writingProfile: { ...settingsDraft.writingProfile, styleProfile: event.target.value.split(",").map((value) => value.trim()).filter(Boolean) } })} className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm" /></Field>
          <Field label={t("Sắc thái mặc định", "Default register")}><select value={settingsDraft.writingProfile.register} onChange={(event) => setSettingsDraft({ ...settingsDraft, writingProfile: { ...settingsDraft.writingProfile, register: event.target.value } })} className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm">{REGISTERS.map((value) => <option key={value} value={value}>{t(OPTION_LABELS[value][0], OPTION_LABELS[value][1])}</option>)}</select></Field>
          <Field label={t("Mức cổ phong (0–5)", "Classical level (0–5)")}><input type="number" min={0} max={5} value={settingsDraft.writingProfile.classicalLevel} onChange={(event) => setSettingsDraft({ ...settingsDraft, writingProfile: { ...settingsDraft.writingProfile, classicalLevel: Number(event.target.value) } })} className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm" /></Field>
        </div>
        <details className="mt-3">
          <summary className="cursor-pointer text-sm font-medium text-foreground">
            {t("Chi tiết lời văn & thuật ngữ", "Prose detail & glossary")}
          </summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <Field label={t("Mật độ Hán-Việt", "Han-Viet level")}><select value={settingsDraft.writingProfile.hanVietLevel} onChange={(event) => setSettingsDraft({ ...settingsDraft, writingProfile: { ...settingsDraft.writingProfile, hanVietLevel: event.target.value } })} className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm">{["low", "medium", "high"].map((value) => <option key={value} value={value}>{t(OPTION_LABELS[value][0], OPTION_LABELS[value][1])}</option>)}</select></Field>
          <Field label={t("Dùng tiếng Anh", "English usage")}><select value={settingsDraft.writingProfile.englishUsage} onChange={(event) => setSettingsDraft({ ...settingsDraft, writingProfile: { ...settingsDraft.writingProfile, englishUsage: event.target.value } })} className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm">{["none", "technical-only", "character-speech", "allowed"].map((value) => <option key={value} value={value}>{t(OPTION_LABELS[value][0], OPTION_LABELS[value][1])}</option>)}</select></Field>
          <Field label={t("Hội thoại", "Dialogue")}><select value={settingsDraft.writingProfile.dialogue} onChange={(event) => setSettingsDraft({ ...settingsDraft, writingProfile: { ...settingsDraft.writingProfile, dialogue: event.target.value } })} className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm">{["natural", "formal", "stylized"].map((value) => <option key={value} value={value}>{t(OPTION_LABELS[value][0], OPTION_LABELS[value][1])}</option>)}</select></Field>
          <Field label={t("Miêu tả", "Description")}><select value={settingsDraft.writingProfile.description} onChange={(event) => setSettingsDraft({ ...settingsDraft, writingProfile: { ...settingsDraft.writingProfile, description: event.target.value } })} className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm">{["light", "medium", "rich"].map((value) => <option key={value} value={value}>{t(OPTION_LABELS[value][0], OPTION_LABELS[value][1])}</option>)}</select></Field>
          <Field label={t("Mật độ lời văn", "Prose density")}><select value={settingsDraft.writingProfile.proseDensity} onChange={(event) => setSettingsDraft({ ...settingsDraft, writingProfile: { ...settingsDraft.writingProfile, proseDensity: event.target.value } })} className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm">{["light", "medium", "dense"].map((value) => <option key={value} value={value}>{t(OPTION_LABELS[value][0], OPTION_LABELS[value][1])}</option>)}</select></Field>
          <Field label={t("Thuật ngữ ưu tiên", "Preferred glossary mappings")} hint={t("Mỗi mục dạng network → mạng liên lạc; phân cách bằng dấu ;", "Use foreign → preferred; separate entries with ;")}><input value={settingsDraft.writingProfile.projectGlossary.preferred.join("; ")} onChange={(event) => setSettingsDraft({ ...settingsDraft, writingProfile: { ...settingsDraft.writingProfile, projectGlossary: { ...settingsDraft.writingProfile.projectGlossary, preferred: event.target.value.split(";").map((value) => value.trim()).filter(Boolean) } } })} className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm" /></Field>
          <Field label={t("Thuật ngữ được bảo vệ", "Protected terms")}><input value={settingsDraft.writingProfile.projectGlossary.protectedTerms.join(", ")} onChange={(event) => setSettingsDraft({ ...settingsDraft, writingProfile: { ...settingsDraft.writingProfile, projectGlossary: { ...settingsDraft.writingProfile.projectGlossary, protectedTerms: event.target.value.split(",").map((value) => value.trim()).filter(Boolean) } } })} className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm" /></Field>
          <Field label={t("Từ cấm", "Forbidden terms")}><input value={settingsDraft.writingProfile.projectGlossary.forbidden.join(", ")} onChange={(event) => setSettingsDraft({ ...settingsDraft, writingProfile: { ...settingsDraft.writingProfile, projectGlossary: { ...settingsDraft.writingProfile.projectGlossary, forbidden: event.target.value.split(",").map((value) => value.trim()).filter(Boolean) } } })} className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm" /></Field>
          <Field label={t("Tiếng Anh được phép", "Allowed English")}><input value={settingsDraft.writingProfile.projectGlossary.allowedEnglish.join(", ")} onChange={(event) => setSettingsDraft({ ...settingsDraft, writingProfile: { ...settingsDraft.writingProfile, projectGlossary: { ...settingsDraft.writingProfile.projectGlossary, allowedEnglish: event.target.value.split(",").map((value) => value.trim()).filter(Boolean) } } })} className="w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2.5 text-sm" /></Field>
          </div>
        </details>
      </Panel>

      <Panel
        title={t("Web truyện cá nhân", "Personal story website")}
        subtitle={t("URL dùng cho nút Mở kênh ở Phát hành đa kênh.", "URL used by the Open channel action in multi-channel publishing.")}
        icon={<Globe2 className="h-4 w-4" />}
        actions={
          <a href={settingsDraft.publishing.publicWebsiteUrl || undefined} target="_blank" rel="noreferrer" aria-disabled={!settingsDraft.publishing.publicWebsiteUrl} className={`inline-flex h-10 items-center justify-center gap-2 rounded-md border px-4 text-sm transition-[background-color,border-color,color,opacity] duration-200 ${settingsDraft.publishing.publicWebsiteUrl ? "border-emerald-300/20 bg-emerald-300/5 text-emerald-100 hover:bg-emerald-300/10" : "pointer-events-none border-slate-800 text-slate-700"}`}><ExternalLink className="h-4 w-4" /> {t("Mở kênh", "Open channel")}</a>
        }
      >
        <Field label={t("Web truyện cá nhân", "Personal story website")} hint={t("URL dùng cho nút Mở kênh ở Phát hành đa kênh", "URL used by the Open channel action in multi-channel publishing")}>
          <div className="flex min-w-0 gap-2">
            <div className="relative min-w-0 flex-1">
              <Globe2 className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-600" />
              <input type="url" value={settingsDraft.publishing.publicWebsiteUrl} onChange={(event) => setSettingsDraft({ ...settingsDraft, publishing: { ...settingsDraft.publishing, publicWebsiteUrl: event.target.value } })} placeholder="https://example.com" className="w-full rounded-md border border-slate-700 bg-slate-950 py-2.5 pl-10 pr-3 text-sm outline-none transition-[border-color,background-color] duration-200 focus:border-emerald-300/50" />
            </div>
          </div>
        </Field>
      </Panel>

      <div className="grid gap-3 xl:grid-cols-2">
        <MobileCollapsible title={t("Tình trạng dự án", "Project status")} icon={<CheckCircle2 className="h-4 w-4" />} collapsibleDesktop>
          <div className="grid gap-2 sm:grid-cols-2">
            <Diagnostic label={t("Thư mục dự án", "Project directory")} value={data.resolvedRoot} />
            <Diagnostic label={t("Website", "Website")} value={`${data.project.websiteRoot}/`} />
            <Diagnostic label={t("Bản thảo", "Manuscript")} value={`${data.project.manuscriptRoot}/`} />
            <Diagnostic label={t("Thư mục vận hành", "Runtime")} value={`${data.project.runtimeRoot}/`} />
          </div>
        </MobileCollapsible>

        <MobileCollapsible title={t("Đồng bộ tri thức", "Knowledge sync")} icon={<RefreshCw className="h-4 w-4" />} collapsibleDesktop>
          <div className="grid gap-3 text-sm">
            <div className="flex flex-wrap gap-x-5 gap-y-1 text-slate-400">
              <span>{t("Phiên bản", "Version")}: <b className="text-slate-200">{shortHash(data.knowledge.version, language)}</b></span>
              <span>{t("Nguồn", "Source")}: <b className="text-slate-200">{data.source.fileCount} {t("tệp", "files")}</b></span>
              <span>{t("Suy ra", "Derived")}: <b className="text-slate-200">{humanDate(data.preflight.derivedGeneratedAt, language)}</b></span>
            </div>
            <button type="button" onClick={() => void sync()} disabled={busy !== null || settingsDirty} className="inline-flex w-fit items-center gap-2 rounded-md border border-slate-700 px-4 py-2.5 text-sm transition-[background-color,border-color,color,opacity] duration-200 hover:bg-slate-800 disabled:opacity-40">
              {busy === "sync" ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />} {t("Ép đồng bộ lại", "Force resync")}
            </button>
            <InlineNotice show={settingsDirty} tone="warning" visibleClassName="" className="border-0 bg-transparent px-0 py-0 text-[11px] text-amber-300/80">
              {t("Lưu hoặc khôi phục các thay đổi vận hành trước khi đồng bộ.", "Save or restore runtime changes before syncing.")}
            </InlineNotice>
          </div>
        </MobileCollapsible>
      </div>

      <details className="border-y border-border/70 p-4">
        <summary className="cursor-pointer text-sm font-medium text-slate-400">{t("Nâng cao · JSON cấu hình", "Advanced · configuration JSON")}</summary>
        <pre className="mt-4 max-h-[45vh] overflow-auto border-l border-border bg-slate-950/45 p-4 text-xs leading-5 text-slate-500">{JSON.stringify(data.config, null, 2)}</pre>
      </details>
    </div>
  );
}
