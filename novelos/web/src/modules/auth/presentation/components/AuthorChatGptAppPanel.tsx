import { useUiLanguage } from "@/shared/i18n/ui-language";
import { StitchIcon } from "@/shared/presentation/StitchIcon";
import { useAuthorChatGptApp } from "@/modules/auth/presentation/hooks/useAuthorChatGptApp";

export function AuthorChatGptAppPanel() {
  const { t } = useUiLanguage();
  const app = useAuthorChatGptApp();

  return (
    <section className="xianxia-panel overflow-hidden">
      <header className="border-b border-border bg-panel p-4 sm:p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-jade/25 bg-jade/10">
              <StitchIcon name="extension" className="text-[24px] text-jade" />
            </div>
            <div>
              <div className="editorial-section-label">
                {t("Cấp tác giả", "Author level")}
              </div>
              <h2 className="mt-1 font-semibold text-foreground">
                {t("NovelOS cho ChatGPT", "NovelOS for ChatGPT")}
              </h2>
              <p className="mt-1 max-w-3xl text-sm leading-6 text-muted-foreground">
                {t(
                  "Cài từ ChatGPT trên web rồi đăng nhập bằng NovelOS. App chỉ thấy project tác giả sở hữu; quyền duyệt cần xác nhận riêng cho từng phiên. Không có quyền từ chối hay công khai chương.",
                  "Install from ChatGPT on the web and sign in with NovelOS. The app only sees projects owned by the author; approval requires a separate grant for each session. It cannot reject or publish chapters.",
                )}
              </p>
            </div>
          </div>
          <a
            className="xianxia-primary-action inline-flex h-10 shrink-0 items-center justify-center gap-2 px-4 text-sm font-semibold"
            href={app.appUrl}
            rel="noreferrer"
            target="_blank"
          >
            <StitchIcon name="open_in_new" className="text-[18px]" />
            {t("Mở ChatGPT Apps", "Open ChatGPT Apps")}
          </a>
        </div>
      </header>

      <div className="grid gap-3 p-4 sm:grid-cols-3 sm:p-5">
        <Capability
          icon="login"
          title={t("Đăng nhập NovelOS", "NovelOS sign-in")}
          detail={t(
            "OAuth 2.1 · xác nhận rõ client",
            "OAuth 2.1 · explicit client consent",
          )}
        />
        <Capability
          icon="shield_lock"
          title={t("Phạm vi tác giả", "Author scope")}
          detail={t(
            "Server kiểm tra owner · approve theo phiên",
            "Server-enforced ownership · session approval",
          )}
        />
        <Capability
          icon="language"
          title={t("Dùng trên web", "Works on the web")}
          detail={t(
            "Không tải ZIP hoặc desktop app",
            "No ZIP or desktop app required",
          )}
        />
      </div>

      <div className="border-t border-border p-4 sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              {t("Ứng dụng đã cấp quyền", "Authorized applications")}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {t(
                "Thu hồi một kết nối sẽ buộc ứng dụng đăng nhập và xin quyền lại.",
                "Revoking a connection requires the app to sign in and request consent again.",
              )}
            </p>
          </div>
        </div>

        {app.loading ? (
          <p className="mt-4 text-xs text-muted-foreground" role="status">
            {t("Đang tải kết nối…", "Loading connections…")}
          </p>
        ) : app.grants.length ? (
          <ul className="mt-4 grid gap-2">
            {app.grants.map((grant) => (
              <li
                key={grant.client.id}
                className="flex flex-col gap-3 rounded-lg border border-border bg-background/25 p-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="text-sm font-medium text-foreground">
                    {grant.client.name}
                  </div>
                  <div className="mt-1 break-all text-[11px] text-muted-foreground">
                    {grant.client.uri} · {grant.scopes.join(" · ")}
                  </div>
                </div>
                <button
                  className="xianxia-toolbar-control h-9 shrink-0 px-3 text-xs"
                  disabled={app.revokingClientId === grant.client.id}
                  onClick={() => void app.revoke(grant.client.id)}
                  type="button"
                >
                  {app.revokingClientId === grant.client.id
                    ? t("Đang thu hồi…", "Revoking…")
                    : t("Thu hồi quyền", "Revoke access")}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-xs text-muted-foreground">
            {t(
              "Chưa có ứng dụng nào được cấp quyền.",
              "No applications have been authorized.",
            )}
          </p>
        )}
        {app.error ? (
          <p className="mt-3 text-xs text-destructive" role="alert">
            {app.error}
          </p>
        ) : null}
      </div>
    </section>
  );
}

function Capability({
  detail,
  icon,
  title,
}: {
  detail: string;
  icon: string;
  title: string;
}) {
  return (
    <article className="rounded-lg border border-border bg-background/25 p-3.5">
      <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
        <StitchIcon name={icon} className="text-[18px] text-jade" />
        {title}
      </div>
      <p className="mt-2 text-[11px] leading-5 text-muted-foreground">
        {detail}
      </p>
    </article>
  );
}
