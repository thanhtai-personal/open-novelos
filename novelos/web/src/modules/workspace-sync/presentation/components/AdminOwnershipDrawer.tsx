import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowLeftRight, ShieldCheck, UserPlus, X } from "lucide-react";
import type { CloudWorkspaceSummary } from "@/modules/workspace-sync/domain/workspace-sync.types";
import { getOwnershipAction, pendingOwnerTransferFor } from "@/modules/workspace-sync/presentation/domain/admin-project-registry-policy.mjs";
import type { useWorkspaceSyncController } from "@/modules/workspace-sync/presentation/hooks/useWorkspaceSyncController";
import { useUiLanguage } from "@/shared/i18n/ui-language";

type SyncController = ReturnType<typeof useWorkspaceSyncController>;

export function AdminOwnershipDrawer({
  project,
  sync,
  onClose,
}: {
  project: CloudWorkspaceSummary;
  sync: SyncController;
  onClose: () => void;
}) {
  const { t } = useUiLanguage();
  const [targetUserId, setTargetUserId] = useState("");
  const [transferSubmitted, setTransferSubmitted] = useState(false);
  const drawerRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const action = getOwnershipAction(project);
  const chosenUserId = action === "assign" ? sync.form.claimOwnerUserId : targetUserId;
  const pending = pendingOwnerTransferFor(project.id, sync.adminOwnerTransferRequests);
  const busy = Boolean(sync.busy) || sync.ownerTransferBusy;
  const allowedAuthors = sync.assignableAuthors.filter(
    (author) => author.id !== project.ownerUserId,
  );

  useEffect(() => { closeRef.current?.focus(); }, []);

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape" && !busy) {
      event.preventDefault();
      onClose();
    }
    if (event.key !== "Tab" || !drawerRef.current) return;
    const focusable = Array.from(drawerRef.current.querySelectorAll<HTMLElement>("button:not(:disabled), select:not(:disabled)"));
    if (!focusable.length) return;
    if (event.shiftKey && document.activeElement === focusable[0]) {
      event.preventDefault();
      focusable[focusable.length - 1].focus();
    } else if (!event.shiftKey && document.activeElement === focusable[focusable.length - 1]) {
      event.preventDefault();
      focusable[0].focus();
    }
  }

  async function submit() {
    if (busy || !chosenUserId || pending || transferSubmitted || !allowedAuthors.some((author) => author.id === chosenUserId)) return;
    const author = allowedAuthors.find((candidate) => candidate.id === chosenUserId);
    const authorLabel = author?.displayName || author?.email || chosenUserId;
    if (action === "assign") {
      const confirmed = window.confirm(t(
        `Gán quyền sở hữu dự án "${project.name}" (chưa có chủ) cho ${authorLabel}? Người này sẽ được toàn quyền với dự án.`,
        `Assign ownerless project "${project.name}" to ${authorLabel}? They will become the full owner.`,
      ));
      if (!confirmed) return;
      // Form selection is committed when the author is selected, before the click event.
      // Preserve existing admin claim API and its server-side ownerless checks.
      // The action's own runBusy() updates errors and invalidates the registry.
      await sync.actions.claimLegacy();
      return;
    }
    const confirmed = window.confirm(t(
      `Gửi yêu cầu chuyển dự án "${project.name}" từ chủ hiện tại cho ${authorLabel}? Quyền chỉ thay đổi sau khi tác giả hiện tại chấp thuận.`,
      `Request transfer of "${project.name}" to ${authorLabel}? Ownership changes only if the current author approves.`,
    ));
    if (!confirmed) return;
    try {
      await sync.requestOwnerTransfer({ projectRef: project.id, requestedOwnerUserId: chosenUserId });
      setTransferSubmitted(true);
    } catch {
      // useWorkspaceOwnership surfaces mutation errors; keep drawer and selection intact.
    }
  }

  return (
    <div className="fixed inset-0 z-[80] flex justify-end">
      <button type="button" tabIndex={-1} disabled={busy} aria-label={t("Đóng bảng sở hữu", "Close ownership panel")}
        onClick={onClose} className="studio-scrim absolute inset-0 disabled:cursor-wait" />
      <aside ref={drawerRef} role="dialog" aria-modal="true" aria-labelledby="ownership-drawer-title"
        onKeyDown={onKeyDown}
        className="studio-dialog-surface relative flex h-[100dvh] w-full max-w-lg flex-col overflow-y-auto border-l p-5 sm:rounded-l-2xl sm:p-7">
        <header className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-primary">{t("Quyền sở hữu Cloud", "Cloud ownership")}</div>
            <h2 id="ownership-drawer-title" className="mt-2 text-xl font-semibold text-foreground">{project.name}</h2>
            <p className="mt-2 break-all font-mono text-xs text-muted-foreground">{project.slug} · {project.id}</p>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} disabled={busy} aria-label={t("Đóng", "Close")}
            className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-border text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-40">
            <X className="h-5 w-5" />
          </button>
        </header>
        <div className="mt-5 rounded-xl border border-border bg-secondary/60 p-4">
          <p className="text-xs text-muted-foreground">{t("Chủ sở hữu hiện tại", "Current owner")}</p>
          <p className="mt-2 break-all text-sm font-semibold text-foreground">
            {project.ownerDisplayName || project.ownerEmail || project.ownerUserId || t("Chưa có chủ", "Ownerless")}
          </p>
        </div>
        {pending || transferSubmitted ? (
          <div role="status" className="mt-4 rounded-md border border-primary/30 bg-primary/5 p-4 text-sm leading-6 text-foreground">
            {t("Đã có yêu cầu chuyển quyền đang chờ tác giả hiện tại chấp thuận. Không gửi trùng yêu cầu.", "An ownership transfer is awaiting the current author's consent. Duplicate requests are disabled.")}
          </div>
        ) : null}
        <div className="mt-6 flex items-center gap-2 text-primary">
          {action === "assign" ? <UserPlus className="h-5 w-5" /> : <ArrowLeftRight className="h-5 w-5" />}
          <h3 className="text-base font-semibold">
            {action === "assign" ? t("Gán chủ sở hữu", "Assign owner") : t("Đề nghị chuyển quyền", "Request ownership transfer")}
          </h3>
        </div>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          {action === "assign"
            ? t("Chỉ áp dụng dự án vô chủ. Xác nhận trước khi gán quyền sở hữu trực tiếp.", "For ownerless projects only. Confirm before assigning ownership directly.")
            : t("Tác giả hiện tại có quyền đồng ý hoặc từ chối; đây chỉ là gửi yêu cầu, không tự chuyển quyền.", "The current author may approve or reject. This sends a request, not a direct transfer.")}
        </p>
        <label className="mt-5 grid gap-2 text-xs text-muted-foreground">
          {t("Tác giả nhận quyền", "Proposed author")}
          <select value={chosenUserId} onChange={(event) => {
            if (action === "assign") sync.form.setClaimOwnerUserId(event.target.value);
            else setTargetUserId(event.target.value);
          }}
            disabled={sync.authorsLoading || busy || Boolean(pending) || transferSubmitted}
            className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground disabled:opacity-50">
            <option value="">{sync.authorsLoading ? t("Đang tải tác giả…", "Loading authors…") : t("Chọn tác giả", "Select author")}</option>
            {allowedAuthors.map((author) => (
              <option key={author.id} value={author.id}>{author.displayName || author.email || author.id} ({author.role})</option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => void submit()}
          disabled={busy || Boolean(pending) || transferSubmitted || !chosenUserId || sync.authorsLoading}
          className="xianxia-primary-action mt-5 inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 text-sm font-semibold disabled:opacity-40">
          <ShieldCheck className="h-4 w-4" />
          {busy ? t("Đang xử lý…", "Processing…") : action === "assign"
            ? t("Xác nhận gán chủ", "Confirm owner assignment")
            : t("Gửi đề nghị chờ chấp thuận", "Send for current owner approval")}
        </button>
        {sync.error ? <p role="alert" className="mt-4 text-sm text-destructive">{sync.error}</p> : null}
      </aside>
    </div>
  );
}
