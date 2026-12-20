import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { MANAGED_USERS_PAGE_SIZE } from "@/modules/admin-users/domain/admin-user.types";
import type {
  AuthorAccessRequest,
  ManagedUser,
  ManagedUserRole,
  CreateTestUserInput,
} from "@/modules/admin-users/domain/admin-user.types";
import { adminUserService } from "@/modules/admin-users/services/admin-user.service";

/** Admin state stays server-authoritative; a late page response cannot replace a newer one. */
export function useAdminUserAccess(enabled: boolean) {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [page, setPage] = useState(1);
  const [totalUsers, setTotalUsers] = useState(0);
  const [requests, setRequests] = useState<AuthorAccessRequest[]>([]);
  const [loading, setLoading] = useState(enabled);
  const [busyKeys, setBusyKeys] = useState<string[]>([]);
  const [error, setError] = useState("");
  const [createdTestUsername, setCreatedTestUsername] = useState<string | null>(null);
  const loadSequence = useRef(0);
  const inFlight = useRef(new Set<string>());
  const pageRef = useRef(page);
  pageRef.current = page;

  const load = useCallback(async (requestedPage?: number) => {
    if (!enabled) return;
    const targetPage = requestedPage ?? pageRef.current;
    const requestId = ++loadSequence.current;
    setLoading(true);
    setError("");
    try {
      const [nextUsers, nextRequests] = await Promise.all([
        adminUserService.listManagedUsers(targetPage, MANAGED_USERS_PAGE_SIZE),
        adminUserService.listAuthorAccessRequests(),
      ]);
      if (requestId !== loadSequence.current) return;
      setUsers(nextUsers.items);
      setTotalUsers(nextUsers.total);
      setRequests(nextRequests);
      const lastPage = Math.max(1, Math.ceil(nextUsers.total / MANAGED_USERS_PAGE_SIZE));
      if (targetPage > lastPage) {
        setPage(lastPage);
      }
    } catch (value) {
      if (requestId !== loadSequence.current) return;
      setError(value instanceof Error ? value.message : "ADMIN_USERS_LOAD_FAILED");
    } finally {
      if (requestId === loadSequence.current) setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    void load(page);
    return () => { loadSequence.current += 1; };
  }, [load, page]);

  const runAction = useCallback(async (
    key: string,
    action: () => Promise<unknown>,
  ): Promise<boolean> => {
    if (inFlight.current.has(key)) return false;
    inFlight.current.add(key);
    setBusyKeys((current) => [...current, key]);
    setError("");
    try {
      await action();
      await load();
      return true;
    } catch (value) {
      setError(value instanceof Error ? value.message : "ADMIN_ACTION_FAILED");
      return false;
    } finally {
      inFlight.current.delete(key);
      setBusyKeys((current) => current.filter((candidate) => candidate !== key));
    }
  }, [load]);

  const pendingByUserId = useMemo(() =>
    new Map(requests
      .filter((request) => request.status === "PENDING")
      .map((request) => [request.userId, request])),
  [requests]);

  const setRole = useCallback(
    (userId: string, role: ManagedUserRole) =>
      runAction(`role:${userId}`, () => adminUserService.updateManagedUserRole(userId, role)),
    [runAction],
  );

  const review = useCallback(
    (requestId: string, decision: "APPROVED" | "REJECTED") =>
      runAction(`request:${requestId}`, () => adminUserService.reviewAuthorAccessRequest(requestId, decision)),
    [runAction],
  );

  const createTestUser = useCallback(async (input: CreateTestUserInput) => {
    if (inFlight.current.has("create-test")) return false;
    let createdUsername: string | null = null;
    setCreatedTestUsername(null);
    const created = await runAction("create-test", async () => {
      const result = await adminUserService.createTestUser(input);
      createdUsername = result.username;
    });
    if (created) {
      setCreatedTestUsername(createdUsername);
      if (pageRef.current !== 1) setPage(1);
    }
    return created;
  }, [runAction]);

  return {
    busy: busyKeys[0] ?? (loading ? "load" : null),
    busyKeys,
    isBusy: (key: string) => busyKeys.includes(key),
    loading,
    createTestUser,
    createdTestUsername,
    error,
    load,
    page,
    pageSize: MANAGED_USERS_PAGE_SIZE,
    pendingByUserId,
    requests,
    review,
    setRole,
    setPage,
    totalPages: Math.max(1, Math.ceil(totalUsers / MANAGED_USERS_PAGE_SIZE)),
    totalUsers,
    users,
  };
}
