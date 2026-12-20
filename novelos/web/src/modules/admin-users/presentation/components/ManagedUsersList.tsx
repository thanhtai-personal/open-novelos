import { useState } from "react";
import { ChevronLeft, ChevronRight, Search, UsersRound } from "lucide-react";
import type { ManagedUser, ManagedUserRole, RegistrationSite } from "@/modules/admin-users/domain/admin-user.types";
import type { useAdminUserAccess } from "@/modules/admin-users/presentation/hooks/useAdminUserAccess";
import { useUiLanguage } from "@/shared/i18n/ui-language";

type Access = ReturnType<typeof useAdminUserAccess>;
const ROLES: ManagedUserRole[] = ["reader", "editor", "admin"];

function registrationSiteLabel(site: RegistrationSite, t: (vi: string, en: string) => string) {
  if (site === "novelos") return "NovelOS";
  if (site === "demo_story") return "Demo Story";
  return t("Không xác định", "Unknown");
}

export function ManagedUsersList({ access, currentUserId }: { access: Access; currentUserId: string }) {
  const { t } = useUiLanguage();
  const [query, setQuery] = useState("");
  const filtered = access.users.filter((user) => {
    const term = query.trim().toLocaleLowerCase();
    return !term || [user.display_name, user.username, user.email, user.id]
      .some((value) => String(value ?? "").toLocaleLowerCase().includes(term));
  });

  const requestRole = (user: ManagedUser, role: ManagedUserRole) => {
    if (user.id === currentUserId || role === user.role) return;
    const identity = user.display_name || user.username || user.email || user.id;
    if (window.confirm(t(
      `Thay đổi vai trò của ${identity} từ ${user.role} thành ${role}?`,
      `Change ${identity}'s role from ${user.role} to ${role}?`,
    ))) void access.setRole(user.id, role);
  };

  return (
    <section aria-labelledby="managed-users-title" className="mt-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
        <div className="flex items-center gap-2">
          <UsersRound className="h-5 w-5 text-primary" />
          <div>
            <h2 id="managed-users-title" className="text-base font-semibold text-foreground">{t("Danh sách tài khoản", "Managed accounts")}</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {t(`Tổng số: ${access.totalUsers} · Trang ${access.page}/${access.totalPages}`, `Total: ${access.totalUsers} · Page ${access.page}/${access.totalPages}`)}
            </p>
          </div>
        </div>
        <label className="relative block w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
          <span className="sr-only">{t("Tìm trong trang hiện tại", "Search current page")}</span>
          <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
            placeholder={t("Tìm trong trang hiện tại", "Search current page")}
            className="min-h-10 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" />
        </label>
      </div>
      <p className="py-3 text-xs leading-5 text-muted-foreground">
        {t("Bộ lọc chỉ áp dụng với các tài khoản của trang hiện tại; dùng phân trang để xem những người dùng khác.", "Search filters only the current page; use pagination for other accounts.")}
      </p>
      {access.loading && access.users.length === 0 ? (
        <div role="status" className="py-10 text-center text-sm text-muted-foreground">{t("Đang tải tài khoản…", "Loading accounts…")}</div>
      ) : filtered.length ? (
        <div className="divide-y divide-border border-y border-border">
          {filtered.map((user) => (
            <article key={user.id} className="grid min-w-0 gap-3 px-3 py-4 sm:grid-cols-[minmax(0,1fr)_11rem] sm:items-center">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">{user.display_name || user.username || user.email || user.id}</p>
                <p className="mt-1 truncate text-xs text-muted-foreground">{user.username || user.email || user.id} · {user.status}</p>
                <p className="mt-1 text-xs text-muted-foreground">{t("Nguồn đăng ký", "Registered via")}: {registrationSiteLabel(user.registration_site, t)}</p>
                {user.id === currentUserId ? (
                  <span className="mt-1 inline-flex text-xs text-primary">{t("Tài khoản quản trị hiện tại", "Your admin account")}</span>
                ) : null}
              </div>
              <label className="grid gap-1 text-xs text-muted-foreground">
                {t("Vai trò", "Role")}
                <select
                  aria-label={t(`Vai trò của ${user.display_name || user.username || user.id}`, `Role for ${user.display_name || user.username || user.id}`)}
                  value={user.role}
                  disabled={user.id === currentUserId || access.isBusy(`role:${user.id}`)}
                  onChange={(event) => requestRole(user, event.target.value as ManagedUserRole)}
                  className="min-h-10 rounded-md border border-input bg-background px-3 text-sm text-foreground disabled:opacity-50"
                >
                  {ROLES.map((role) => <option key={role} value={role}>{role}</option>)}
                </select>
              </label>
            </article>
          ))}
        </div>
      ) : (
        <div className="border-y border-border px-4 py-10 text-center text-sm text-muted-foreground">
          {access.users.length
            ? t("Không có tài khoản khớp bộ lọc trên trang hiện tại.", "No matching accounts on this page.")
            : t("Chưa có tài khoản người dùng.", "No accounts found.")}
        </div>
      )}
      {access.totalUsers > 0 ? (
        <footer className="mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
          <span>
            {t("Hiển thị", "Showing")} {Math.min((access.page - 1) * access.pageSize + 1, access.totalUsers)}–{Math.min(access.page * access.pageSize, access.totalUsers)} {t("trong", "of")} {access.totalUsers}
          </span>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => { setQuery(""); access.setPage((page) => Math.max(1, page - 1)); }}
              disabled={access.page <= 1 || access.loading}
              aria-label={t("Trang trước", "Previous page")}
              className="inline-flex min-h-10 items-center gap-1 rounded border border-border px-3 disabled:opacity-40">
              <ChevronLeft className="h-4 w-4" />{t("Trước", "Previous")}
            </button>
            <span className="min-w-20 text-center font-mono text-foreground" aria-current="page">{access.page}/{access.totalPages}</span>
            <button type="button" onClick={() => { setQuery(""); access.setPage((page) => Math.min(access.totalPages, page + 1)); }}
              disabled={access.page >= access.totalPages || access.loading}
              aria-label={t("Trang sau", "Next page")}
              className="inline-flex min-h-10 items-center gap-1 rounded border border-border px-3 disabled:opacity-40">
              {t("Tiếp", "Next")}<ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </footer>
      ) : null}
    </section>
  );
}
