import { ExternalLink, Loader2, Save } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";
import type { StudioController } from "@/modules/studio/presentation/hooks/useStudioController";
import { PublicStoryPublicationPanel } from "@/modules/publishing/presentation/components/PublicStoryPublicationPanel";
import { usePublishingTracker } from "@/modules/publishing/presentation/hooks/usePublishingTracker";
import { InstructionView } from "@/shared/presentation/InstructionView";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { EditorialPageHeader } from "@/shared/presentation/EditorialPageHeader";
import { LoadingView } from "@/shared/presentation/LoadingView";
import { InlineNotice } from "@/shared/presentation/InlineNotice";
import { SecondaryInfoButton, SecondaryInfoDrawer } from "@/shared/presentation/SecondaryInfoDrawer";
import { BuyMeACoffeeButton } from "@/shared/presentation/BuyMeACoffeeButton";

const STATUS_OPTIONS = ["NEEDS_INITIAL_AUDIT", "ACTIVE", "PAUSED", "NOT_CONFIGURED", "ERROR", "CONTRACT_HOLD"];
const STATUS_LABELS: Record<string, readonly [string, string]> = {
  NEEDS_INITIAL_AUDIT: ["Cần kiểm tra lần đầu", "Needs initial audit"],
  ACTIVE: ["Đang hoạt động", "Active"],
  PAUSED: ["Tạm dừng", "Paused"],
  NOT_CONFIGURED: ["Chưa cấu hình", "Not configured"],
  ERROR: ["Có lỗi", "Error"],
  CONTRACT_HOLD: ["Tạm giữ theo hợp đồng", "Contract hold"],
};

const LINKS: Record<string, string> = { PATREON: "https://www.patreon.com/", METRUYEN: "https://metruyensangtac.vn/", QUARTERFULL: "https://quarterfull.io/", YOUTUBE_AUDIO: "https://www.youtube.com/", FACEBOOK_AUDIO: "https://www.facebook.com/", FACEBOOK_TEXT: "https://www.facebook.com/", SPOTIFY_AUDIO: "https://open.spotify.com/" };

function configuredWebsiteUrl(config: Record<string, unknown> | null) {
  const publishing = config?.publishing && typeof config.publishing === "object" ? config.publishing as Record<string, unknown> : {};
  return String(publishing.publicWebsiteUrl ?? "").trim();
}
function channelUrl(platformKey: string, config: Record<string, unknown> | null) {
  if (platformKey === "OWN_MEMBER" || platformKey === "OWN_FREE") {
    const url = configuredWebsiteUrl(config);
    // A configured /doc/... path on the personal site returns Not Found;
    // hide the broken link instead of sending the author to a dead page.
    try {
      if (url && new URL(url).pathname.startsWith("/doc/")) return "";
    } catch {
      return "";
    }
    return url;
  }
  return LINKS[platformKey] ?? "";
}
function hasBrokenDocUrl(config: Record<string, unknown> | null) {
  const url = configuredWebsiteUrl(config);
  try {
    return Boolean(url) && new URL(url).pathname.startsWith("/doc/");
  } catch {
    return Boolean(url);
  }
}

export function PublishingTab({ studio }: { studio: StudioController }) {
  const { t } = useUiLanguage();
  const projectId = studio.data?.project.id ?? "";
  const publishing = usePublishingTracker(projectId, studio.data?.cloudSync.remoteProjectId);
  const tracker = publishing.tracker;
  const drafts = publishing.drafts;
  const saving = publishing.saving;
  const [workflowOpen, setWorkflowOpen] = useState(false);
  const [channelsOpen, setChannelsOpen] = useState(false);

  if (!tracker) {
    if (publishing.query.isLoading) return <LoadingView className="min-h-[40vh]" />;
    return <InlineNotice show tone="error" visibleClassName="" className="my-4">{publishing.query.error instanceof Error ? publishing.query.error.message : t("Không tải được dữ liệu phát hành.", "Unable to load publishing data.")}</InlineNotice>;
  }

  return (
    <div className="grid gap-4">
      <EditorialPageHeader compact eyebrow={t("Phát hành · Quy trình cuối", "Publish · Final workflow")} title={t("Phát hành", "Publishing")} description={t("Phát hành là điểm kiểm tra biên tập cuối: xác minh bản Sẵn sàng, kênh đích và trạng thái công khai trước khi ghi vào sổ theo dõi.", "Publishing is the final editorial checkpoint: verify the Ready version, destination, and public state before recording the tracker.")} actions={<InstructionView title={t("Quy tắc cập nhật phát hành", "Publishing update rules")} tooltip={t("Chỉ ghi các chương đã xác minh là công khai hoặc đã mở bán; NovelOS không tự suy đoán số chương đã đăng.", "Only record chapters verified as public/paid-live; NovelOS never guesses published chapter counts.")} label={t("Quy tắc theo dõi", "Tracker rules")} tone="info">{t("Sổ theo dõi chỉ ghi những chương bạn đã xác minh.", "The tracker only records chapters you have verified.")}</InstructionView>} />

      <PublicStoryPublicationPanel
        cloudProjectId={studio.data?.cloudSync.remoteProjectId}
        localProjectId={projectId}
        projectName={studio.data?.project.name ?? projectId}
      />

      <div className="flex flex-wrap gap-2">
        <SecondaryInfoButton label={t("Quy trình phát hành 5 bước", "5-step publishing workflow")} onClick={() => setWorkflowOpen(true)} />
        <SecondaryInfoButton label={t("Sổ theo dõi kênh ngoài", "External channel tracker")} badge={t(`${tracker.rows.length} kênh`, `${tracker.rows.length} channels`)} onClick={() => setChannelsOpen(true)} />
        <BuyMeACoffeeButton compact />
      </div>
      <SecondaryInfoDrawer open={workflowOpen} onClose={() => setWorkflowOpen(false)} title={t("Quy trình phát hành", "Publishing workflow")} wide>
      <section className="grid grid-cols-1 border-y border-border sm:grid-cols-5" aria-label={t("Quy trình phát hành", "Publishing workflow")}>
        <PublishStep number="01" label={t("Viết", "Write")} detail={t("Bản nháp", "Draft")} /><PublishStep number="02" label={t("Duyệt", "Review")} detail={t("Tác giả quyết định", "Author decision")} /><PublishStep number="03" label={t("Sẵn sàng", "Ready")} detail={t("Đã phê duyệt", "Approved material")} active /><PublishStep number="04" label={t("Phát hành", "Publish")} detail={t("Kênh đích", "Destination")} /><PublishStep number="05" label={t("Lưu trữ", "Archive")} detail={t("Sau phát hành", "After release")} />
      </section>
      </SecondaryInfoDrawer>

      {hasBrokenDocUrl(studio.data?.config ?? null) ? (
        <InlineNotice show tone="warning" visibleClassName="">
          <span>
            {t("URL web truyện đang trỏ tới đường dẫn /doc/… không mở được (Not Found) nên nút Mở kênh đã được ẩn. Sửa URL trong Cài đặt dự án.", "The story website URL points to a /doc/… path that returns Not Found, so the Open channel button is hidden. Fix the URL in project settings.")}
          </span>
          <button type="button" onClick={() => studio.setTab("settings")} className="ml-3 inline-flex min-h-11 items-center font-medium underline underline-offset-4">
            {t("Sửa URL trong Cài đặt", "Fix the URL in Settings")}
          </button>
        </InlineNotice>
      ) : null}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-3 sm:gap-x-6"><Metric label={t("Sẵn sàng phát hành", "Release ready")} value={tracker.releaseReadyChapter} /><Metric label={t("Chương trả phí mới nhất", "Paid head")} value={tracker.paidHeadChapter} /><Metric label={t("Số chương dự phòng đã biên tập", "Edited buffer")} value={tracker.editedBuffer} /></section>
      <InlineNotice show={Boolean(publishing.notice)}>{publishing.notice}</InlineNotice>
      <SecondaryInfoDrawer
        open={channelsOpen}
        onClose={() => setChannelsOpen(false)}
        title={t("Sổ theo dõi kênh ngoài", "External channel tracker")}
        description={t("Chỉ ghi chương đã xác minh công khai hoặc mở bán; lưu từng kênh ngay trong panel này.", "Only record verified public or paid-live chapters; save each channel inside this panel.")}
        wide
      >
      <section className="border-t border-border">
        {tracker.rows.map((row) => {
          const draft = drafts[row.platformKey] ?? row;
          const openUrl = channelUrl(row.platformKey, studio.data?.config ?? null);
          return (
            <article key={row.platformKey} className="border-b border-border py-5">
              <header className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-start sm:justify-between"><div className="min-w-0"><h2 className="truncate text-base font-semibold text-foreground">{row.label}</h2><div className="mt-1 truncate font-mono text-[11px] uppercase tracking-[.1em] text-muted-foreground">{row.platformKey} · {t("độ trễ", "lag")} {row.targetLag} · {row.monetization}</div></div>{openUrl ? <a href={openUrl} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center justify-center gap-1 self-start rounded-md border border-jade/20 px-2.5 text-xs text-jade hover:bg-jade/[.07]"><ExternalLink className="h-3.5 w-3.5" /> {t("Mở kênh", "Open channel")}</a> : row.platformKey === "OWN_MEMBER" || row.platformKey === "OWN_FREE" ? <button type="button" onClick={() => studio.setTab("settings")} className="self-start text-xs text-amber-ink hover:underline">{hasBrokenDocUrl(studio.data?.config ?? null) ? t("URL /doc/… hỏng — sửa trong Cài đặt", "Broken /doc/… URL — fix in Settings") : t("Nhập URL web trong Cài đặt", "Enter website URL in Settings")} →</button> : null}</header>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-[8rem_9rem_12rem_minmax(14rem,1fr)_auto] xl:items-end">
                <PublishingCell label={t("Đã đăng đến", "Published through")}><input type="number" min={0} value={draft.lastPublishedChapter} onChange={(event) => publishing.update(row.platformKey, { lastPublishedChapter: Number(event.target.value) })} /></PublishingCell>
                <PublishingCell label={t("Đang xếp hàng", "Queued")}><input type="number" min={0} value={draft.queuedChapter} onChange={(event) => publishing.update(row.platformKey, { queuedChapter: Number(event.target.value) })} /></PublishingCell>
                <PublishingCell label={t("Trạng thái", "Status")}><select value={draft.status} onChange={(event) => publishing.update(row.platformKey, { status: event.target.value })}>{STATUS_OPTIONS.map((status) => <option key={status} value={status}>{t(STATUS_LABELS[status][0], STATUS_LABELS[status][1])}</option>)}</select></PublishingCell>
                <PublishingCell label={t("URL / ID đã xác minh", "Verified URL / ID")}><input value={draft.contentUrlOrId === "—" ? "" : draft.contentUrlOrId} onChange={(event) => publishing.update(row.platformKey, { contentUrlOrId: event.target.value || "—", lastPublishedAt: new Date().toISOString() })} placeholder={t("URL chương/audio", "Chapter/audio URL")} /></PublishingCell>
                <button onClick={() => void publishing.save(row.platformKey)} disabled={saving === row.platformKey} className="inline-flex h-10 items-center justify-center gap-2 rounded-md bg-jade px-4 text-sm font-semibold text-jade-foreground hover:bg-jade/90 disabled:opacity-40 sm:col-span-2 xl:col-span-1">{saving === row.platformKey ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} {t("Lưu", "Save")}</button>
              </div>
            </article>
          );
        })}
      </section>
      </SecondaryInfoDrawer>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: number }) { return <div className="editorial-stat"><div className="editorial-stat-value">{value}</div><div className="mt-1 text-[11px] leading-4 text-muted-foreground sm:text-xs">{label}</div></div>; }
function PublishingCell({ label, children }: { label: string; children: ReactNode }) { return <label className="grid gap-1.5 [&_input]:h-10 [&_input]:w-full [&_input]:rounded-md [&_input]:border [&_input]:border-input [&_input]:bg-input [&_input]:px-3 [&_input]:text-sm [&_input]:text-foreground [&_input]:outline-none [&_input]:focus:border-jade/60 [&_select]:h-10 [&_select]:w-full [&_select]:rounded-md [&_select]:border [&_select]:border-input [&_select]:bg-input [&_select]:px-3 [&_select]:text-sm [&_select]:text-foreground [&_select]:outline-none [&_select]:focus:border-jade/60"><span className="font-mono text-[11px] uppercase tracking-[.1em] text-muted-foreground">{label}</span>{children}</label>; }
function PublishStep({ number, label, detail, active = false }: { number: string; label: string; detail: string; active?: boolean }) { return <div className={`border-b border-border px-3 py-3 last:border-b-0 sm:border-b-0 sm:border-r sm:py-4 sm:last:border-r-0 ${active ? "bg-jade/[.07]" : ""}`}><span className={`font-mono text-[11px] ${active ? "text-jade" : "text-muted-foreground"}`}>{number}</span><strong className={`mt-1 block text-sm sm:mt-2 ${active ? "text-jade" : "text-foreground"}`}>{label}</strong><small className="mt-1 block text-[11px] text-muted-foreground">{detail}</small></div>; }
