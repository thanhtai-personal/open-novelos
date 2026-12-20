import { Blocks, ExternalLink, Eye, Link2, RefreshCw, Unplug } from "lucide-react";
import { WorkspaceShell } from "@/modules/studio/presentation/components/WorkspaceShell";
import { useNotionSyncSettings } from "@/modules/notion-sync/presentation/hooks/useNotionSyncSettings";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { EditorialPageHeader } from "@/shared/presentation/EditorialPageHeader";
import { AppLink } from "@/shared/presentation/AppLink";
import { safeNotionEditorUrl } from "@/modules/notion-sync/domain/notion-editor-url.mjs";

export function NotionSyncSettingsPage({
  requestedProjectId,
}: {
  requestedProjectId?: string;
}) {
  const { t } = useUiLanguage();
  const controller = useNotionSyncSettings(requestedProjectId);
  const { connection, busy, binding, projects, pages, preview, result } = controller;
  const notionEditorUrl = safeNotionEditorUrl(binding?.pageUrl);

  return (
    <WorkspaceShell
      active="notion-mcp"
      title="Notion"
      description={t("Kết nối và đồng bộ Cloud project với Notion.", "Connect and sync Cloud projects with Notion.")}
    >
      <div className="grid max-w-6xl gap-5">
        <EditorialPageHeader
          eyebrow={t("Nguồn thứ tư · Cloud workspace", "Fourth storage provider · Cloud workspace")}
          title={t("Đồng bộ Notion", "Notion sync")}
          description={t(
            "Chọn một trang gốc đã chia sẻ với NovelOS cho mỗi Cloud project. Preview trước khi đồng bộ; thay đổi xung đột sẽ không bị ghi đè tự động.",
            "Choose a root page shared with NovelOS for each Cloud project. Preview before syncing; conflicting edits are never overwritten automatically.",
          )}
        />

        <section className="xianxia-panel grid gap-4 p-5">
          <div className="flex flex-wrap items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-lg border border-border bg-background/50">
              <Blocks className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-semibold">{t("Kết nối Notion của tác giả", "Author Notion connection")}</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                {connection?.connected
                  ? t(`Đã kết nối workspace ${connection.workspaceName || "Notion"}. Token được mã hóa và chỉ giữ tại server.`, `Connected to ${connection.workspaceName || "Notion"}. Tokens are encrypted and stored only on the server.`)
                  : t("Mỗi tác giả cấp quyền riêng cho NovelOS qua Notion OAuth.", "Each author grants NovelOS separate access through Notion OAuth.")}
              </p>
            </div>
            {connection?.connected ? (
              <button type="button" onClick={() => void controller.disconnect()} disabled={Boolean(busy)} className="inline-flex h-10 items-center gap-2 rounded-md border border-destructive/30 px-3 text-sm text-destructive disabled:opacity-40">
                <Unplug className="h-4 w-4" />{t("Ngắt kết nối", "Disconnect")}
              </button>
            ) : (
              <button type="button" onClick={() => void controller.connect()} disabled={Boolean(busy) || connection?.configured === false} className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-40">
                <Link2 className="h-4 w-4" />{t("Kết nối Notion", "Connect Notion")}
              </button>
            )}
          </div>
          {connection?.configured === false ? (
            <p className="text-xs text-destructive">
              {t("Server chưa cấu hình Notion public OAuth connection.", "The server has not configured a Notion public OAuth connection.")}
            </p>
          ) : null}
        </section>

        {connection?.connected ? (
          <section className="xianxia-panel grid gap-4 p-5">
            <h2 className="font-semibold">{t("Ràng buộc Cloud project", "Cloud project binding")}</h2>
            <div className="grid gap-3 md:grid-cols-2">
              <label className="grid gap-1.5 text-xs text-muted-foreground">
                <span>{t("Cloud project", "Cloud project")}</span>
                <select value={controller.projectId} onChange={(event) => controller.selectProject(event.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
                  {projects.map((project) => <option key={project.id} value={project.id}>{project.name}</option>)}
                </select>
              </label>
              <label className="grid gap-1.5 text-xs text-muted-foreground">
                <span>{t("Trang gốc đã cấp quyền", "Authorized root page")}</span>
                <select value={controller.pageId} onChange={(event) => controller.setPageId(event.target.value)} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
                  <option value="">{t("Chọn trang Notion", "Select a Notion page")}</option>
                  {pages.map((page) => <option key={page.id} value={page.id}>{page.title}</option>)}
                </select>
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button type="button" onClick={() => void controller.bind()} disabled={!controller.projectId || !controller.pageId || Boolean(busy)} className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-40">
                {t("Lưu ràng buộc", "Save binding")}
              </button>
              {binding ? <span className="text-xs text-muted-foreground">{binding.pageTitle} · {t("Knowledge", "Knowledge")} v{binding.lastSyncedKnowledgeVersion ?? "—"}</span> : null}
              {notionEditorUrl ? <a href={notionEditorUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-primary">{t("Mở editor Notion", "Open Notion editor")}<ExternalLink className="h-3 w-3" /></a> : null}
            </div>
          </section>
        ) : null}

        {binding ? (
          <section className="xianxia-panel grid gap-4 p-5">
            <h2 className="font-semibold">{t("Đồng bộ hai chiều", "Two-way sync")}</h2>
            <div className="flex flex-wrap items-center gap-3">
              <label className="grid gap-1.5 text-xs text-muted-foreground">
                <span>{t("Hướng đồng bộ", "Sync direction")}</span>
                <select value={controller.direction} onChange={(event) => controller.setDirection(event.target.value as "CLOUD_TO_NOTION" | "NOTION_TO_CLOUD")} className="h-10 rounded-md border border-input bg-background px-3 text-sm">
                  <option value="CLOUD_TO_NOTION">{t("Đám mây → Notion", "Cloud → Notion")}</option>
                  <option value="NOTION_TO_CLOUD">{t("Notion → Đám mây", "Notion → Cloud")}</option>
                </select>
              </label>
              <button type="button" onClick={() => void controller.inspect()} disabled={Boolean(busy)} className="mt-auto inline-flex h-10 items-center gap-2 rounded-md border border-border px-4 text-sm disabled:opacity-40">
                <Eye className="h-4 w-4" />{busy.startsWith("preview:") ? t("Đang preview…", "Previewing…") : t("Preview", "Preview")}
              </button>
              {controller.projectId ? (
                <AppLink href={`/projects/${encodeURIComponent(controller.projectId)}?tab=source`} className="mt-auto inline-flex h-10 items-center rounded-md border border-jade/30 bg-jade/10 px-3 text-xs font-medium text-jade hover:bg-jade/15">
                  {t("Mở editor Cloud", "Open Cloud editor")}
                </AppLink>
              ) : null}
              {preview ? (
                <button type="button" onClick={() => void controller.synchronize()} disabled={Boolean(busy) || preview.conflicts.length > 0} className="mt-auto inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-40">
                  <RefreshCw className="h-4 w-4" />{busy === "sync" ? t("Đang đồng bộ…", "Syncing…") : t("Đồng bộ", "Sync")}
                </button>
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">{t("Cloud là bản nội dung chính. Hãy sửa trong editor Cloud, sau đó preview và đồng bộ sang Notion; Notion → Cloud chỉ nhập thay đổi sau khi đã kiểm tra xung đột.", "Cloud is the canonical content. Edit in the Cloud editor, then preview and sync to Notion; Notion → Cloud imports changes only after conflict review.")}</p>
            {preview ? (
              <div className="grid gap-3 rounded-md border border-border bg-background/30 p-4">
                <p className="text-sm">
                  {preview.pageTitle}{" "}
                  {t("· Phiên bản tri thức: ", "· Knowledge v")}
                  {preview.knowledgeVersion}
                </p>
                <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                  {Object.entries(preview.counts).map(([action, count]) => <span key={action}>{action}: {count}</span>)}
                  <span>{t("Trang Notion chưa quản lý", "Unmanaged Notion pages")}: {preview.unmanagedPages}</span>
                </div>
                {preview.conflicts.length ? (
                  <div role="alert" className="grid gap-1 text-sm text-destructive">
                    <p>{t("Có xung đột. Hãy xử lý trước; NovelOS không tự ghi đè.", "Conflicts found. Resolve them first; NovelOS will not overwrite automatically.")}</p>
                    <ul className="max-h-32 list-inside list-disc overflow-auto text-xs">
                      {preview.conflicts.slice(0, 50).map((conflict) => <li key={`${conflict.syncId}:${conflict.reason}`}>{conflict.reason} · {conflict.syncId}</li>)}
                    </ul>
                  </div>
                ) : null}
                <ul className="max-h-56 overflow-auto text-xs text-muted-foreground">
                  {preview.actions.filter((item) => item.action !== "NOOP").slice(0, 100).map((item) => <li key={`${item.syncId}:${item.action}`} className="py-1">{item.action} · {item.title}</li>)}
                </ul>
              </div>
            ) : null}
            {result ? <p role="status" className="text-sm text-emerald-300">{result.status} · {result.changedCount} {t("bản ghi thay đổi", "records changed")}</p> : null}
          </section>
        ) : null}

        {controller.notice ? <p role="status" className="text-sm text-emerald-300">{controller.notice === "connected" ? t("Kết nối Notion thành công.", "Notion connected successfully.") : t("Bạn đã hủy cấp quyền Notion.", "You cancelled Notion authorization.")}</p> : null}
        {busy === "load" ? <p className="text-sm text-muted-foreground">{t("Đang tải…", "Loading…")}</p> : null}
        {controller.error ? <div role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{controller.error}</div> : null}
      </div>
    </WorkspaceShell>
  );
}
