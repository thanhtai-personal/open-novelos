import { Github, Link2, Unplug } from "lucide-react";
import type { GithubMcpSettingsController } from "@/modules/github-sync/presentation/hooks/useGithubMcpSettings";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function GithubConnectionPanel({
  controller,
}: {
  controller: GithubMcpSettingsController;
}) {
  const { t } = useUiLanguage();
  const { busy, connection } = controller;

  return (
    <section className="xianxia-panel min-w-0 overflow-hidden">
      <div className="flex flex-wrap items-center gap-3 px-4 py-4 sm:px-5">
        <div className="grid h-11 w-11 shrink-0 place-items-center rounded-md border border-jade/20 bg-jade/10">
          <Github className="h-5 w-5 text-jade" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <div className="editorial-section-label">
              {t("TÀI KHOẢN GITHUB", "GITHUB ACCOUNT")}
            </div>
            {connection?.connected ? (
              <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-jade">
                <span className="h-1.5 w-1.5 rounded-full bg-jade" />
                {t("Đã kết nối", "Connected")}
              </span>
            ) : null}
          </div>
          <h2 className="mt-1 font-semibold text-foreground">
            {t("Kết nối GitHub của tác giả", "Author GitHub connection")}
          </h2>
          <p className="mt-1 break-words text-xs leading-5 text-muted-foreground">
            {connection?.connected
              ? t(
                  `Đã kết nối @${connection.githubLogin}. Token chỉ được giữ mã hóa ở server NovelOS.`,
                  `Connected as @${connection.githubLogin}. The token remains encrypted on the NovelOS server.`,
                )
              : t(
                  "Chưa kết nối. Quyền GitHub không dùng chung với OAuth đăng nhập NovelOS.",
                  "Not connected. GitHub authorization is separate from NovelOS sign-in OAuth.",
                )}
          </p>
        </div>
        {connection?.connected ? (
          <button
            type="button"
            onClick={() => void controller.disconnect()}
            disabled={Boolean(busy)}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md border border-destructive/30 px-3 text-sm text-destructive disabled:opacity-40 sm:w-auto"
          >
            <Unplug className="h-4 w-4" />
            {t("Ngắt kết nối", "Disconnect")}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void controller.connect()}
            disabled={Boolean(busy) || connection?.configured === false}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground disabled:opacity-40 sm:w-auto"
          >
            <Link2 className="h-4 w-4" />
            {t("Đăng nhập GitHub", "Connect GitHub")}
          </button>
        )}
      </div>
      {connection?.configured === false ? (
        <p className="border-t border-destructive/20 bg-destructive/5 px-4 py-3 text-xs text-destructive sm:px-5">
          {t(
            "Server chưa cấu hình GitHub App OAuth.",
            "The server has not configured GitHub App OAuth.",
          )}
        </p>
      ) : null}
    </section>
  );
}
