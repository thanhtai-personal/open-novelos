import { useRef, useState } from "react";
import { RotateCcw, UserPlus, UserRoundCheck, UsersRound } from "lucide-react";
import { CreateTestUserDrawer } from "@/modules/admin-users/presentation/components/CreateTestUserDrawer";
import { ManagedUsersList } from "@/modules/admin-users/presentation/components/ManagedUsersList";
import { PendingAuthorRequests } from "@/modules/admin-users/presentation/components/PendingAuthorRequests";
import { useAdminUserAccess } from "@/modules/admin-users/presentation/hooks/useAdminUserAccess";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { InlineNotice } from "@/shared/presentation/InlineNotice";

export function AdminUserAccessPanel({ currentUserId }: { currentUserId: string }) {
  const { t } = useUiLanguage();
  const access = useAdminUserAccess(true);
  const [activeTab, setActiveTab] = useState<"pending" | "users">("pending");
  const [showTestDrawer, setShowTestDrawer] = useState(false);
  const testButton = useRef<HTMLButtonElement>(null);
  const pendingCount = access.requests.filter((request) => request.status === "PENDING").length;

  const closeDrawer = () => {
    setShowTestDrawer(false);
    requestAnimationFrame(() => testButton.current?.focus());
  };

  return (
    <section className="mt-1">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-border pb-4">
        <div>
          <h2 className="text-lg font-semibold text-foreground">
            {t("Người dùng & quyền truy cập", "People & access")}
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-muted-foreground">
            {t("Xử lý yêu cầu vào Studio trước, sau đó quản lý vai trò tài khoản.", "Review Studio access requests first, then manage account roles.")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void access.load()} disabled={access.loading}
            className="inline-flex min-h-10 items-center gap-2 rounded-md border border-border px-3 text-sm text-foreground disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-primary">
            <RotateCcw className="h-4 w-4" />{t("Làm mới", "Refresh")}
          </button>
          <button ref={testButton} type="button" onClick={() => setShowTestDrawer(true)}
            className="inline-flex min-h-10 items-center gap-2 rounded-md border border-border px-3 text-sm text-foreground hover:bg-secondary focus-visible:ring-2 focus-visible:ring-primary">
            <UserPlus className="h-4 w-4" />{t("Tài khoản test", "Test account")}
          </button>
        </div>
      </div>

      <InlineNotice show={Boolean(access.error)} tone="error" visibleClassName="mt-4">{access.error}</InlineNotice>
      {access.createdTestUsername ? (
        <p role="status" className="mt-4 rounded-md border border-jade/30 bg-jade/5 p-3 text-sm text-jade">
          {t("Đã tạo tài khoản", "Account created")}: {access.createdTestUsername}
        </p>
      ) : null}

      <div role="tablist" aria-label={t("Quản lý quyền", "Access management")}
        className="mt-5 flex flex-wrap gap-2 border-b border-border pb-3">
        <button type="button" role="tab" id="pending-access-tab"
          aria-controls="pending-access-panel" aria-selected={activeTab === "pending"}
          onClick={() => setActiveTab("pending")}
          className={`inline-flex min-h-10 items-center gap-2 rounded-md px-4 text-sm font-medium focus-visible:ring-2 focus-visible:ring-primary ${activeTab === "pending" ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-secondary"}`}>
          <UserRoundCheck className="h-4 w-4" />
          {t("Chờ duyệt", "Pending")}
          <span className="rounded-full border border-current/20 px-2 py-0.5 font-mono text-xs">{access.loading && !access.requests.length ? "…" : pendingCount}</span>
        </button>
        <button type="button" role="tab" id="managed-users-tab"
          aria-controls="managed-users-panel" aria-selected={activeTab === "users"}
          onClick={() => setActiveTab("users")}
          className={`inline-flex min-h-10 items-center gap-2 rounded-md px-4 text-sm font-medium focus-visible:ring-2 focus-visible:ring-primary ${activeTab === "users" ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-secondary"}`}>
          <UsersRound className="h-4 w-4" />
          {t("Tất cả tài khoản", "All accounts")}
        </button>
      </div>
      <div id="pending-access-panel" role="tabpanel" aria-labelledby="pending-access-tab" hidden={activeTab !== "pending"}>
        {activeTab === "pending" ? <PendingAuthorRequests access={access} /> : null}
      </div>
      <div id="managed-users-panel" role="tabpanel" aria-labelledby="managed-users-tab" hidden={activeTab !== "users"}>
        {activeTab === "users" ? <ManagedUsersList access={access} currentUserId={currentUserId} /> : null}
      </div>
      {showTestDrawer ? <CreateTestUserDrawer access={access} onClose={closeDrawer} /> : null}
    </section>
  );
}
