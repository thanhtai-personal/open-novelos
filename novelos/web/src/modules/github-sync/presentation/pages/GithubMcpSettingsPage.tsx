import { AlertTriangle } from "lucide-react";
import { GithubBindingPanel } from "@/modules/github-sync/presentation/components/GithubBindingPanel";
import { GithubConnectionPanel } from "@/modules/github-sync/presentation/components/GithubConnectionPanel";
import { GithubSyncPanel } from "@/modules/github-sync/presentation/components/GithubSyncPanel";
import { useGithubMcpSettings } from "@/modules/github-sync/presentation/hooks/useGithubMcpSettings";
import { WorkspaceShell } from "@/modules/studio/presentation/components/WorkspaceShell";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { EditorialPageHeader } from "@/shared/presentation/EditorialPageHeader";

export function GithubMcpSettingsPage({
  requestedProjectId,
}: {
  requestedProjectId?: string;
}) {
  const { t } = useUiLanguage();
  const controller = useGithubMcpSettings(requestedProjectId);
  const duplicateErrorDetails = controller.error
    .slice("GITHUB_SYNC_RECORD_DUPLICATE".length)
    .replace(/^:\s*/u, "");

  return (
    <WorkspaceShell
      active="github-mcp"
      title={t("GitHub MCP", "GitHub MCP")}
      description={t(
        "Kết nối GitHub theo tài khoản tác giả và đồng bộ project có chủ đích.",
        "Connect GitHub per author account and explicitly sync projects.",
      )}
    >
      <div className="grid max-w-6xl gap-5 pb-6">
        <EditorialPageHeader
          eyebrow={t("Nguồn thứ ba · Git commit", "Third source · Git commit")}
          title={t("GitHub MCP cho tác giả", "Author GitHub MCP")}
          description={t(
            "Mỗi project chọn đúng một repo, branch và thư mục gốc. NovelOS ưu tiên tạo một Git commit trực tiếp; NovelOS GPT Plugin chỉ là fallback và phải đăng nhập GitHub MCP riêng.",
            "Each project selects one repository, branch, and root. NovelOS prefers one direct Git commit; the NovelOS GPT Plugin is only a fallback and requires separate GitHub MCP authorization.",
          )}
        />
        <GithubConnectionPanel controller={controller} />
        {controller.connection?.connected ? (
          <GithubBindingPanel controller={controller} />
        ) : null}
        {controller.binding ? (
          <GithubSyncPanel controller={controller} />
        ) : null}
        {controller.busy === "load" ? (
          <p className="text-sm text-muted-foreground">
            {t("Đang tải…", "Loading…")}
          </p>
        ) : null}
        {controller.error ? (
          <div
            role="alert"
            className={`min-w-0 break-words border p-4 text-sm ${
              controller.error.startsWith("GITHUB_SYNC_RECORD_DUPLICATE")
                ? "border-amber-300/35 bg-amber-300/5 text-foreground"
                : "border-destructive/30 bg-destructive/5 text-destructive"
            }`}
          >
            {controller.error.startsWith("GITHUB_SYNC_RECORD_DUPLICATE") ? (
              <div className="flex items-start gap-3">
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0 text-amber-300"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <h2 className="font-semibold text-amber-200">
                    {t(
                      "Lưu ý đối soát đường dẫn nguồn",
                      "Source path review needed",
                    )}
                  </h2>
                  <p className="mt-1 leading-6 text-muted-foreground">
                    {t(
                      "Có nhiều bản ghi Cloud đang dùng cùng source path. Hãy lưu trữ bản trùng hoặc đổi source path trong editor Cloud, rồi chạy preview lại.",
                      "Multiple Cloud records use the same source path. Archive the duplicate or change its source path in the Cloud editor, then run preview again.",
                    )}
                  </p>
                  {duplicateErrorDetails ? (
                    <p className="mt-3 break-all border-t border-amber-300/20 pt-3 font-mono text-xs text-muted-foreground">
                      {duplicateErrorDetails}
                    </p>
                  ) : null}
                </div>
              </div>
            ) : (
              controller.error
            )}
          </div>
        ) : null}
      </div>
    </WorkspaceShell>
  );
}
