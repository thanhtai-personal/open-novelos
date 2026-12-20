import {
  Bot,
  Check,
  Copy,
  Download,
  KeyRound,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import {
  AUTHOR_SKILLS_BUNDLE_VERSION,
  OPENAI_PLUGIN_VERSION,
  resolveAuthorMcpUrl,
} from "@/modules/auth/presentation/author-plugin-builder-kit";
import { useWorkspaceAccount } from "@/modules/auth/presentation/hooks/useWorkspaceAccount";
import { WorkspaceShell } from "@/modules/studio/presentation/components/WorkspaceShell";
import { formatUiDate } from "@/shared/i18n/formatters";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { localizeUiEnum } from "@/shared/i18n/ui-enum-labels";
import { ActionButton } from "@/shared/presentation/ActionButton";
import { useAdminGptSettings } from "@/modules/auth/presentation/hooks/useAdminGptSettings";
import { useCopyFeedback } from "@/modules/auth/presentation/hooks/useCopyFeedback";
import { InlineNotice } from "@/shared/presentation/InlineNotice";

export function AdminGptSettingsPage() {
  const account = useWorkspaceAccount();
  const { language, t } = useUiLanguage();
  const settings = useAdminGptSettings(account.user.role === "admin");
  const { keys, createdKey, busy } = settings;
  const authorMcpUrl = resolveAuthorMcpUrl();
  const authorOpenAiPluginFilename = `novelos-author-openai-plugin-v${OPENAI_PLUGIN_VERSION}.zip`;
  const authorClaudePluginFilename = `novelos-author-claude-plugin-v${AUTHOR_SKILLS_BUNDLE_VERSION}.zip`;
  const authorGrokSkillFilename = `novelos-author-grok-skill-v${AUTHOR_SKILLS_BUNDLE_VERSION}.zip`;
  return (
    <WorkspaceShell
      active="admin-gpts"
      title={t("GPT quản trị", "Admin GPT")}
      description={t(
        "Quản lý khóa truy cập và gói tích hợp NovelOS.",
        "Manage access keys and NovelOS integration packages.",
      )}
    >
      <div className="mx-auto max-w-5xl">
        <nav className="mb-5 inline-flex flex-wrap items-center gap-1 rounded-xl border border-border bg-secondary/60 p-1 text-xs font-medium text-muted-foreground" aria-label={t("Các nhóm cài đặt", "Settings sections")}>
          <a href="#admin-gpt-keys" className="rounded-lg px-3 py-2 transition-colors hover:bg-card hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary">{t("Khóa truy cập", "Access keys")}</a>
          <a href="#admin-gpt-bundles" className="rounded-lg px-3 py-2 transition-colors hover:bg-card hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary">{t("Gói tích hợp NovelOS", "NovelOS integration packages")}</a>
        </nav>
        <header className="editorial-page-header">
          <div className="min-w-0">
            <div className="editorial-kicker">
              {t("Quản trị hệ thống", "System administration")}
            </div>
            <h1 className="editorial-page-title">
              {t("GPT quản trị", "Admin GPT")}
            </h1>
            <p className="editorial-page-copy">
              {t(
                "Quản lý khóa truy cập và các gói tích hợp cho trợ lý NovelOS.",
                "Manage access keys and integration packages for the NovelOS assistant.",
              )}
            </p>
          </div>
          {account.user.role === "admin" ? (
            <ActionButton
              loading={busy}
              icon={<KeyRound className="h-4 w-4" />}
              onClick={() => void settings.create()}
            >
              {t("Tạo API key", "Create API key")}
            </ActionButton>
          ) : null}
        </header>

        {account.user.role !== "admin" ? (
          <div className="mt-5 rounded-xl border border-l-4 border-destructive/30 border-l-destructive bg-destructive/8 px-4 py-3 text-sm text-destructive">
            {t(
              "Khu vực GPT quản trị chỉ dành cho tài khoản quản trị viên.",
              "The admin GPT area is available only to administrator accounts.",
            )}
          </div>
        ) : (
          <>
            <InlineNotice show={Boolean(settings.error)} tone="error" visibleClassName="mt-4">
              {settings.error}
            </InlineNotice>
            <section id="admin-gpt-keys" aria-labelledby="admin-gpt-keys-heading" className="py-6">
              <h2 id="admin-gpt-keys-heading" className="sr-only">{t("Quản lý khóa truy cập", "Access key management")}</h2>
              <div className="mb-4 flex items-start gap-3">
                <Bot className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                <div>
                  <h2 className="text-base font-semibold text-foreground">
                    {t("Khóa truy cập", "Access keys")}
                  </h2>
                  <p className="mt-1 text-sm leading-6 text-muted-foreground">
                    {t(
                      "Mỗi khóa cấp quyền quản trị qua API. Máy chủ vẫn áp dụng authorization và chặn xóa vĩnh viễn.",
                      "Each key grants administrative API access. Server authorization remains enforced and permanent deletion stays blocked.",
                    )}
                  </p>
                </div>
              </div>

              <div className="mb-4 flex items-start gap-2 border-l border-amber-400/50 pl-3 text-xs leading-5 text-muted-foreground">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                <span>
                  {t(
                    "API key chỉ hiển thị đầy đủ một lần. Lưu ở nơi an toàn và thu hồi khi không còn dùng.",
                    "The API key is shown in full only once. Store it safely and revoke it when no longer needed.",
                  )}
                </span>
              </div>

              {createdKey ? (
                <div role="status" className="mb-4 border border-primary/30 bg-primary/[.04] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-primary">
                    <span>{t(
                      "API key mới — sao chép ngay",
                      "New API key — copy it now",
                    )}</span>
                    <button type="button" onClick={settings.dismissCreatedKey}
                      aria-label={t("Ẩn API key mới", "Dismiss new API key")}
                      className="inline-flex min-h-9 items-center gap-1 rounded border border-border px-2 text-xs text-muted-foreground hover:bg-secondary focus-visible:ring-2 focus-visible:ring-primary">
                      <X className="h-4 w-4" /> {t("Đã lưu an toàn · Ẩn khóa", "Stored safely · Dismiss key")}
                    </button>
                  </div>
                  <div className="mt-2 flex gap-2">
                    <code className="min-w-0 flex-1 overflow-auto bg-black/20 p-2 text-xs">
                      {createdKey}
                    </code>
                    <CopyButton
                      value={createdKey}
                      label={t("Sao chép API key", "Copy API key")}
                    />
                  </div>
                </div>
              ) : null}

              <div className="divide-y divide-border/70 border-y border-border/70">
                {keys.length ? (
                  keys.map((key) => (
                    <div
                      key={key.id}
                      className="flex items-center justify-between gap-4 py-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-foreground">
                            {key.label ?? "Admin GPT"}
                          </span>
                          <span className="text-xs text-muted-foreground">
                            {localizeUiEnum(key.status, t)}
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-xs text-muted-foreground">
                          {key.tokenPrefix}
                        </div>
                        <div className="mt-1 text-xs leading-5 text-muted-foreground">
                          {t("Hết hạn", "Expires")}:{" "}
                          {formatUiDate(key.expiresAt, language)}
                          <span className="px-1.5">·</span>
                          {t("Dùng gần nhất", "Last used")}:{" "}
                          {key.lastUsedAt
                            ? formatUiDate(key.lastUsedAt, language)
                            : t("chưa dùng", "never")}
                        </div>
                      </div>
                      {key.status === "active" ? (
                        <button
                          type="button"
                          title={t("Thu hồi khóa truy cập này", "Revoke this access key")}
                          aria-label={t("Thu hồi API key", "Revoke API key")}
                          disabled={busy}
                          onClick={() => {
                            if (window.confirm(t(
                              `Thu hồi khóa ${key.label ?? "Admin GPT"} (${key.tokenPrefix})? Tất cả kết nối dùng khóa này sẽ mất quyền truy cập.`,
                              `Revoke ${key.label ?? "Admin GPT"} key (${key.tokenPrefix})? Integrations using this key will lose access.`,
                            ))) void settings.revoke(key.id);
                          }}
                          className="grid h-9 w-9 shrink-0 place-items-center rounded border border-destructive/25 text-destructive transition-colors hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive disabled:opacity-40"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      ) : null}
                    </div>
                  ))
                ) : (
                  <div className="py-4 text-sm text-muted-foreground">
                    {t("Chưa có API key quản trị.", "No admin API keys yet.")}
                  </div>
                )}
              </div>
            </section>

            <section id="admin-gpt-bundles" aria-labelledby="admin-gpt-bundles-heading" className="border-t border-border/70 pt-6">
              <h2 id="admin-gpt-bundles-heading" className="sr-only">{t("Gói tích hợp NovelOS", "NovelOS integration packages")}</h2>
              <div className="mb-4">
                <h2 className="text-base font-semibold text-foreground">
                  {t("Gói tích hợp NovelOS", "NovelOS integration packages")}
                </h2>
                <p className="mt-1 text-sm leading-6 text-muted-foreground">
                  {t(
                    "Dùng GPT ZIP cho OpenAI/ChatGPT, Claude ZIP cho Claude Code và Grok ZIP cho Skills trên grok.com. Kết nối MCP production bên dưới riêng trong từng nền tảng.",
                    "Use the GPT ZIP for OpenAI/ChatGPT, the Claude ZIP for Claude Code, and the Grok ZIP for Skills on grok.com. Connect the production MCP below separately in each platform.",
                  )}
                </p>
                <div className="mt-3 flex min-w-0 items-center gap-2 rounded border border-border bg-background/40 p-2">
                  <code className="min-w-0 flex-1 overflow-x-auto text-xs text-foreground">
                    {authorMcpUrl}
                  </code>
                  <CopyButton
                    value={authorMcpUrl}
                    label={t("Sao chép MCP URL", "Copy MCP URL")}
                  />
                </div>
              </div>
              <div className="border-y border-border/70 py-4">
                <div className="flex flex-col gap-4 bg-background p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">
                      {t("GPT Plugin (OpenAI)", "GPT Plugin (OpenAI)")}{" "}
                      <span className="font-normal text-muted-foreground">
                        v{OPENAI_PLUGIN_VERSION}
                      </span>
                    </h3>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">
                      {t(
                        "Gói ZIP cập nhật production có plugin.json, mcp.json (chỉ giữ URL MCP HTTPS), icon và năm skill. ZIP không chứa OAuth override vì plugin production đã có xác thực. Cập nhật kết nối OAuth cũ trong plugin hiện tại trên OpenAI Platform trước khi quét lại.",
                        "Production update ZIP includes plugin.json, mcp.json (HTTPS MCP URL only), icon and five skills. It does not override OAuth because the existing production plugin already has authentication. Update the saved OAuth connection in OpenAI Platform before rescanning.",
                      )}
                    </p>
                    <p className="mt-2 text-xs leading-5 text-amber-ink">
                      {t(
                        "Chỉ upload gói hoàn chỉnh một lần trong mỗi draft. Không xóa từng skill: nếu portal báo ‘missing plugin release skill’, hãy hủy draft version bị lỗi và tạo draft/version mới trước khi upload lại.",
                        "Upload the final bundle only once per draft. Do not delete individual skills: if the portal reports ‘missing plugin release skill’, discard the broken draft version and create a fresh draft/version before uploading again.",
                      )}
                    </p>
                  </div>
                  <a
                    href={`/novelos-author-openai-plugin.zip?v=${encodeURIComponent(OPENAI_PLUGIN_VERSION)}`}
                    download={authorOpenAiPluginFilename}
                    className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded border border-border px-3 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <Download className="h-4 w-4" />
                    {t("Tải GPT ZIP", "Download GPT ZIP")}
                  </a>
                </div>
                <div className="flex flex-col gap-4 border-t border-border/70 bg-background p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">
                      {t("Bộ plugin Claude Code", "Claude Code plugin bundle")}{" "}
                      <span className="font-normal text-muted-foreground">
                        v{AUTHOR_SKILLS_BUNDLE_VERSION}
                      </span>
                    </h3>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">
                      {t(
                        "ZIP cài cho Claude Code sau khi giải nén. Gói chứa .claude-plugin/plugin.json, .mcp.json trỏ tới MCP production bằng HTTP và năm skill hướng dẫn Claude dùng quy trình, API NovelOS. Skill sáng tác dùng chung được tải qua MCP; gói không chứa credential hoặc metadata OpenAI-only.",
                        "A Claude Code plugin ZIP to use after extraction. It contains .claude-plugin/plugin.json, an HTTP .mcp.json pointing to the production MCP, and five Claude workflow and API adapter skills. Shared NovelOS craft skills are loaded through MCP; the ZIP contains no credentials or OpenAI-only metadata.",
                      )}
                    </p>
                    <p className="mt-2 text-xs leading-5 text-muted-foreground">
                      {t(
                        "Sau khi giải nén, chạy claude --plugin-dir <thư-mục-plugin> để load local plugin. Claude Code sẽ yêu cầu tin cậy project và hoàn tất OAuth khi MCP cần xác thực; kiểm tra kết nối bằng /mcp.",
                        "After extraction, run claude --plugin-dir <plugin-directory> to load the local plugin. Claude Code will ask you to trust the project and complete OAuth when the MCP requires authentication; verify the connection with /mcp.",
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void settings.downloadPrivateArtifact(
                        "author-claude-plugin",
                        authorClaudePluginFilename,
                      )
                    }
                    className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded border border-border px-3 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40"
                  >
                    <Download className="h-4 w-4" />
                    {t("Tải Claude ZIP", "Download Claude ZIP")}
                  </button>
                </div>
                <div className="flex flex-col gap-4 border-t border-border/70 bg-background p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-foreground">
                      {t("Skill Grok", "Grok skill")}{" "}
                      <span className="font-normal text-muted-foreground">
                        v{AUTHOR_SKILLS_BUNDLE_VERSION}
                      </span>
                    </h3>
                    <p className="mt-1 text-xs leading-5 text-muted-foreground">
                      {t(
                        "ZIP dành cho Upload Skill trên grok.com, có SKILL.md ở gốc và năm tài liệu quy trình trong references/. Kết nối NovelOS MCP bằng URL phía trên ở mục Connectors của Grok trước khi dùng skill.",
                        "A ZIP for Upload Skill on grok.com, with root SKILL.md and five workflow references. Connect NovelOS MCP using the URL above in Grok Connectors before using the skill.",
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void settings.downloadPrivateArtifact(
                        "author-grok-skill",
                        authorGrokSkillFilename,
                      )
                    }
                    className="inline-flex h-9 shrink-0 items-center justify-center gap-2 rounded border border-border px-3 text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-40"
                  >
                    <Download className="h-4 w-4" />
                    {t("Tải Grok ZIP", "Download Grok ZIP")}
                  </button>
                </div>
              </div>
            </section>

          </>
        )}
      </div>
    </WorkspaceShell>
  );
}

function CopyButton({ value, label }: { value: string; label: string }) {
  const { t } = useUiLanguage();
  const { copied, copyFailed, copy } = useCopyFeedback(value);

  return (
    <button
      type="button"
      aria-label={copied ? t("Đã sao chép", "Copied") : label}
      onClick={() => void copy()}
      className={`inline-flex h-9 items-center gap-2 rounded border px-3 text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${copied ? "border-primary/40 bg-primary/10 text-primary" : copyFailed ? "border-destructive/40 text-destructive" : "border-border text-muted-foreground hover:bg-secondary hover:text-foreground"}`}
    >
      {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
      <span aria-live="polite">
        {copied
          ? t("Đã sao chép", "Copied")
          : copyFailed
            ? t("Không thể sao chép", "Copy failed")
            : t("Sao chép", "Copy")}
      </span>
    </button>
  );
}
