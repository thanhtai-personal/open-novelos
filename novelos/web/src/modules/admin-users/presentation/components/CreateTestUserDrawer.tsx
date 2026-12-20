import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { UserPlus, X } from "lucide-react";
import type { useAdminUserAccess } from "@/modules/admin-users/presentation/hooks/useAdminUserAccess";
import { useUiLanguage } from "@/shared/i18n/ui-language";

type Access = ReturnType<typeof useAdminUserAccess>;

export function CreateTestUserDrawer({ access, onClose }: { access: Access; onClose: () => void }) {
  const { t } = useUiLanguage();
  const dialogRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const busy = access.isBusy("create-test");
  const usernameRequirements = t(
    "3–32 ký tự, bắt đầu bằng A–Z; chỉ chữ cái, số hoặc dấu gạch dưới (_). Không nhập email.",
    "3–32 characters, starting with A–Z; letters, numbers or underscores only. Do not use an email.",
  );

  useEffect(() => { closeRef.current?.focus(); }, []);

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape" && !busy) {
      event.preventDefault();
      onClose();
    }
    if (event.key !== "Tab" || !dialogRef.current) return;
    const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>(
      "button:not(:disabled), input:not(:disabled)",
    ));
    if (!focusable.length) return;
    if (event.shiftKey && document.activeElement === focusable[0]) {
      event.preventDefault();
      focusable[focusable.length - 1].focus();
    } else if (!event.shiftKey && document.activeElement === focusable[focusable.length - 1]) {
      event.preventDefault();
      focusable[0].focus();
    }
  }

  return (
    <div className="fixed inset-0 z-[80] flex justify-end" aria-hidden={false}>
      <button type="button" aria-label={t("Đóng biểu mẫu", "Close form")} onClick={onClose}
        disabled={busy} className="studio-scrim absolute inset-0 disabled:cursor-wait" tabIndex={-1} />
      <aside ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="test-user-drawer-title"
        onKeyDown={handleKeyDown}
        className="studio-dialog-surface relative flex h-[100dvh] w-full max-w-md flex-col overflow-y-auto border-l p-5 sm:rounded-l-2xl sm:p-7">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-primary">
              <UserPlus className="h-4 w-4" />
              {t("Công cụ quản trị", "Administration utility")}
            </div>
            <h2 id="test-user-drawer-title" className="mt-3 text-xl font-semibold text-foreground">
              {t("Tạo tài khoản test", "Create test account")}
            </h2>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} disabled={busy}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-40"
            aria-label={t("Đóng", "Close")}><X className="h-5 w-5" /></button>
        </div>
        <p className="mt-4 text-xs leading-6 text-muted-foreground">
          {t(
            "Tài khoản dùng username, không cần email. Có quyền Editor để tạo project kiểm thử nhưng không tự có quyền với project người khác. Chỉ chia sẻ mật khẩu qua kênh an toàn.",
            "Username-based account, no email required. It has Editor privileges to create test projects, not access to others' projects. Share the password securely.",
          )}
        </p>
        <form className="mt-6 grid gap-5" onSubmit={(event) => {
          event.preventDefault();
          void access.createTestUser({
            username: username.trim().toLowerCase(),
            password,
            displayName: displayName.trim() || undefined,
          }).then((created) => {
            if (created) {
              setUsername("");
              setPassword("");
              setDisplayName("");
              onClose();
            }
          });
        }}>
          <label className="grid gap-2 text-xs text-muted-foreground">
            {t("Tên đăng nhập", "Username")}
            <input required minLength={3} maxLength={32} pattern="[a-zA-Z][a-zA-Z0-9_]{2,31}"
              autoComplete="off" aria-describedby="test-username-requirements"
              value={username} onChange={(event) => setUsername(event.target.value)}
              onInput={(event) => event.currentTarget.setCustomValidity("")}
              onInvalid={(event) => {
                if (!event.currentTarget.validity.valueMissing) event.currentTarget.setCustomValidity(usernameRequirements);
              }}
              className="min-h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground" />
            <span id="test-username-requirements" className="text-xs leading-5">{usernameRequirements}</span>
          </label>
          <label className="grid gap-2 text-xs text-muted-foreground">
            {t("Tên hiển thị (tùy chọn)", "Display name (optional)")}
            <input value={displayName} onChange={(event) => setDisplayName(event.target.value)}
              className="min-h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground" />
          </label>
          <label className="grid gap-2 text-xs text-muted-foreground">
            {t("Mật khẩu tạm (ít nhất 8 ký tự)", "Temporary password (at least 8 characters)")}
            <input type="password" required minLength={8} autoComplete="new-password"
              value={password} onChange={(event) => setPassword(event.target.value)}
              className="min-h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground" />
          </label>
          <button type="submit" disabled={busy}
            className="xianxia-primary-action min-h-11 rounded-md px-4 text-sm font-semibold disabled:opacity-40">
            {busy ? t("Đang tạo tài khoản…", "Creating account…") : t("Tạo tài khoản test", "Create test account")}
          </button>
          {access.error ? <p role="alert" className="text-sm text-destructive">{access.error}</p> : null}
        </form>
      </aside>
    </div>
  );
}
