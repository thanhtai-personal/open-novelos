import {
  ArrowDownToLine,
  ArrowUpFromLine,
  CheckCircle2,
  ExternalLink,
  FileText,
  RefreshCcw,
} from "lucide-react";
import type {
  GithubSyncDirection,
  GithubSyncPreview,
} from "@/modules/github-sync/domain/github-sync.types";
import type { GithubMcpSettingsController } from "@/modules/github-sync/presentation/hooks/useGithubMcpSettings";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { AppLink } from "@/shared/presentation/AppLink";

export function GithubSyncPanel({
  controller,
}: {
  controller: GithubMcpSettingsController;
}) {
  const { t } = useUiLanguage();
  const { busy, preview, result } = controller;

  return (
    <section
      className="xianxia-panel min-w-0 overflow-hidden"
      aria-busy={Boolean(busy)}
    >
      <div className="border-b border-border px-4 py-5 sm:px-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 max-w-3xl">
            <div className="editorial-section-label">
              {t("ĐỒNG BỘ CÓ CHỦ ĐÍCH", "EXPLICIT SYNC")}
            </div>
            <h2 className="xianxia-literary mt-2 text-2xl font-medium text-foreground sm:text-3xl">
              {t("Xem trước rồi đồng bộ", "Preview, then sync")}
            </h2>
            <p className="mt-3 text-sm leading-6 text-muted-foreground">
              {t(
                "Không có đồng bộ nền. Mỗi lần chạy đều kiểm tra lại commit HEAD và knowledge version. Sửa nội dung ở editor Cloud trước, rồi preview để đẩy sang repo.",
                "There is no background sync. Every run rechecks commit HEAD and knowledge version. Edit content in the Cloud editor, then preview before pushing it to the repository.",
              )}
            </p>
          </div>
          {controller.projectId && controller.binding ? (
            <AppLink
              href={`/projects/${encodeURIComponent(controller.projectId)}?tab=source`}
              className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-md border border-jade/30 bg-jade/10 px-3 text-xs font-medium text-jade hover:bg-jade/15"
            >
              {t("Mở editor Cloud", "Open Cloud editor")}
              <ExternalLink className="h-3.5 w-3.5" />
            </AppLink>
          ) : null}
        </div>
      </div>
      <div className="grid gap-3 px-4 py-4 sm:grid-cols-2 sm:px-5">
        {SYNC_DIRECTIONS.map(({ direction, icon: Icon }) => (
          <button
            key={direction}
            type="button"
            onClick={() => void controller.inspect(direction)}
            disabled={Boolean(busy)}
            aria-pressed={preview?.direction === direction}
            className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-md border px-4 text-sm font-medium transition-colors disabled:opacity-40 ${
              preview?.direction === direction
                ? "border-jade/45 bg-jade/15 text-jade"
                : "border-border bg-background/30 text-foreground hover:border-jade/30 hover:bg-jade/5"
            }`}
          >
            {busy === `preview:${direction}` ? (
              <RefreshCcw className="h-4 w-4 animate-spin motion-reduce:animate-none" />
            ) : (
              <Icon className="h-4 w-4" />
            )}
            {direction === "CLOUD_TO_GITHUB"
              ? "Cloud → GitHub"
              : "GitHub → Cloud"}
          </button>
        ))}
      </div>
      {preview ? (
        <div className="mx-4 mb-5 min-w-0 border border-border bg-background/35 sm:mx-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                {t("Bản xem trước đã sẵn sàng", "Preview ready")}
              </div>
              <div className="mt-1 text-sm font-medium text-foreground">
                {preview.direction === "CLOUD_TO_GITHUB"
                  ? "Cloud → GitHub"
                  : "GitHub → Cloud"}
              </div>
            </div>
            <CheckCircle2 className="h-5 w-5 text-jade" aria-hidden="true" />
          </div>
          <div className="grid grid-cols-2 border-b border-border sm:grid-cols-4">
            {PREVIEW_COUNT_ORDER.map((name) => (
              <div
                key={name}
                className="min-w-0 border-b border-r border-border px-3 py-3 last:border-r-0 sm:border-b-0"
              >
                <div className="text-[11px] leading-4 text-muted-foreground">
                  {countLabel(name, t)}
                </div>
                <div className="xianxia-literary mt-1 text-2xl text-foreground">
                  {preview.counts[name]}
                </div>
              </div>
            ))}
          </div>
          {preview.actions?.length ? (
            <details open className="group border-b border-border">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-medium text-foreground marker:hidden">
                <FileText className="h-4 w-4 text-jade" aria-hidden="true" />
                <span>{t("Xem file thay đổi", "View file changes")}</span>
                <span className="ml-auto text-xs font-normal text-muted-foreground">
                  {preview.actions.length} {t("file", "files")}
                </span>
              </summary>
              <ul className="grid max-h-72 overflow-y-auto border-t border-border">
                {preview.actions.map((item) => (
                  <li
                    key={`${item.action}:${item.path}`}
                    className="flex min-w-0 flex-wrap items-start gap-2 border-b border-border/70 px-4 py-3 last:border-b-0 sm:flex-nowrap"
                  >
                    <span className="min-w-0 flex-1 break-all font-mono text-[11px] leading-5 text-foreground">
                      {item.path}
                    </span>
                    <span
                      className={`shrink-0 border px-2 py-1 text-[11px] font-semibold uppercase tracking-wide ${actionTone(item.action)}`}
                    >
                      {actionLabel(item.action, t)}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          <div className="p-4">
            <button
              type="button"
              onClick={() => void controller.synchronize()}
              disabled={Boolean(busy)}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-40 sm:w-auto"
            >
              <RefreshCcw
                className={`h-4 w-4 ${busy === "sync" ? "animate-spin motion-reduce:animate-none" : ""}`}
              />
              {busy === "sync"
                ? t("Đang đồng bộ…", "Syncing…")
                : t("Thực hiện đồng bộ", "Run sync")}
            </button>
          </div>
        </div>
      ) : null}
      {result ? (
        <div className="px-4 pb-5 sm:px-5">
          <GithubSyncResult controller={controller} />
        </div>
      ) : null}
    </section>
  );
}

const SYNC_DIRECTIONS: Array<{
  direction: GithubSyncDirection;
  icon: typeof ArrowUpFromLine;
}> = [
  { direction: "CLOUD_TO_GITHUB", icon: ArrowUpFromLine },
  { direction: "GITHUB_TO_CLOUD", icon: ArrowDownToLine },
];

const PREVIEW_COUNT_ORDER: Array<keyof GithubSyncPreview["counts"]> = [
  "CREATE",
  "UPDATE",
  "DELETE",
  "NOOP",
];

type GithubSyncAction = NonNullable<
  GithubSyncPreview["actions"]
>[number]["action"];

function countLabel(
  value: keyof GithubSyncPreview["counts"],
  t: (vi: string, en: string) => string,
) {
  if (value === "CREATE") return t("Tạo mới", "Create");
  if (value === "UPDATE") return t("Cập nhật", "Update");
  if (value === "DELETE") return t("Xóa", "Delete");
  return t("Không đổi", "Unchanged");
}

function actionLabel(
  value: GithubSyncAction,
  t: (vi: string, en: string) => string,
) {
  if (value === "CREATE") return t("Tạo mới", "Create");
  if (value === "UPDATE") return t("Cập nhật", "Update");
  if (value === "DELETE") return t("Xóa", "Delete");
  return t("Không đổi", "No change");
}

function actionTone(value: GithubSyncAction) {
  if (value === "DELETE") {
    return "border-destructive/25 bg-destructive/10 text-destructive";
  }
  if (value === "NOOP") {
    return "border-border bg-background/50 text-muted-foreground";
  }
  return "border-jade/25 bg-jade/10 text-jade";
}

function GithubSyncResult({
  controller,
}: {
  controller: GithubMcpSettingsController;
}) {
  const { t } = useUiLanguage();
  const result = controller.result;
  if (!result) return null;
  return (
    <div
      role="status"
      className={`rounded-md border p-4 text-sm ${result.status === "PLUGIN_REQUIRED" ? "border-amber-300/30 bg-amber-300/5 text-amber-100" : "border-jade/30 bg-jade/5 text-jade"}`}
    >
      <div className="font-medium">
        {result.status} · {result.mode}
      </div>
      {result.status === "PLUGIN_REQUIRED" ? (
        <p className="mt-2 text-xs leading-5">
          {t(
            "Direct Git commit không khả dụng. Mở NovelOS GPT Plugin, cấp quyền GitHub MCP riêng và dùng handoff ID",
            "Direct Git commit is unavailable. Open the NovelOS GPT Plugin, authorize GitHub MCP separately, and use handoff ID",
          )}{" "}
          <code>{result.handoff?.id}</code>.{" "}
          {t(
            "Không có GitHub token nào trong handoff.",
            "No GitHub token is included in the handoff.",
          )}
        </p>
      ) : (
        <p className="mt-2 text-xs">
          {t(
            `Đã xử lý ${result.changedCount ?? 0} thay đổi.`,
            `Processed ${result.changedCount ?? 0} changes.`,
          )}
        </p>
      )}
    </div>
  );
}
