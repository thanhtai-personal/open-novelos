import { ShieldCheck, UserRoundCheck } from "lucide-react";
import { formatPendingIdentity } from "@/modules/admin-users/presentation/admin-users-ux-policy.mjs";
import type { useAdminUserAccess } from "@/modules/admin-users/presentation/hooks/useAdminUserAccess";
import { useUiLanguage } from "@/shared/i18n/ui-language";

type Access = ReturnType<typeof useAdminUserAccess>;

export function PendingAuthorRequests({ access }: { access: Access }) {
  const { t } = useUiLanguage();
  const requests = access.requests.filter((request) => request.status === "PENDING");
  return (
    <section aria-labelledby="pending-author-title" className="mt-4">
      <div className="flex items-center gap-3 border-b border-border pb-4">
        <UserRoundCheck className="h-5 w-5 text-primary" />
        <div>
          <h2 id="pending-author-title" className="text-base font-semibold text-foreground">
            {t("Yêu cầu quyền tác giả", "Author access requests")}
          </h2>
          <p className="mt-1 text-xs leading-5 text-muted-foreground">
            {t("Hiển thị toàn bộ yêu cầu đang chờ, không phụ thuộc trang danh sách người dùng.", "All pending requests, regardless of the current users page.")}
          </p>
        </div>
      </div>
      {access.loading && requests.length === 0 ? (
        <p role="status" className="py-8 text-sm text-muted-foreground">{t("Đang tải yêu cầu…", "Loading requests…")}</p>
      ) : requests.length ? (
        <div className="divide-y divide-border">
          {requests.map((request) => {
            const user = access.users.find((candidate) => candidate.id === request.userId);
            const key = `request:${request.id}`;
            return (
              <article key={request.id} className="grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-foreground">{formatPendingIdentity(request, user)}</p>
                  <p className="mt-1 break-all text-xs text-muted-foreground">
                    {t("Mã người dùng", "User ID")}: {request.userId}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t("Đề nghị: Editor", "Requested: Editor")} · {new Date(request.requestedAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void access.review(request.id, "APPROVED")}
                    disabled={access.isBusy(key)}
                    className="inline-flex min-h-10 items-center gap-2 rounded-md border border-jade/30 bg-jade/10 px-3 text-xs font-semibold text-jade disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    {t("Duyệt Editor", "Approve Editor")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (window.confirm(t(
                        `Từ chối yêu cầu quyền Editor của ${formatPendingIdentity(request, user)}?`,
                        `Reject Editor access request for ${formatPendingIdentity(request, user)}?`,
                      ))) void access.review(request.id, "REJECTED");
                    }}
                    disabled={access.isBusy(key)}
                    className="min-h-10 rounded-md border border-destructive/30 px-3 text-xs font-semibold text-destructive disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    {t("Từ chối", "Reject")}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-border px-6 py-10 text-center text-sm text-muted-foreground">
          {t("Không có yêu cầu chờ duyệt.", "No pending requests.")}
        </div>
      )}
    </section>
  );
}
