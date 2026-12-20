import { useCallback, useEffect, useState } from "react";
import { friendlyAuthError } from "@/modules/auth/domain/auth-form-policy.mjs";
import { requiresStudioAuthorization } from "@/modules/auth/domain/studio-access-policy.mjs";
import { authService } from "@/modules/auth/services/auth.service";
import { useBrowserSession } from "@/modules/auth/presentation/hooks/useBrowserSession";
import { useStudioSessionStore } from "@/modules/auth/presentation/context/StudioSessionStoreContext";

type AuthorRequestState = "idle" | "sending" | "sent" | "error";
export function useStudioAccessGate(pathname: string) {
  const protectedRoute = requiresStudioAuthorization(pathname);
  const { session, ready } = useBrowserSession();
  const store = useStudioSessionStore();
  const [authorRequestState, setAuthorRequestState] = useState<AuthorRequestState>("idle");
  const [authorRequestError, setAuthorRequestError] = useState("");
  useEffect(() => {
    if (!protectedRoute || !ready) return;
    const generation = store.beginAuthorization(session);
    if (!generation || !session) return;
    store.completeAuthorization(generation, session.user);
  }, [protectedRoute, ready, session, store]);
  const signOut = useCallback(async () => { store.setSigningOut(true); try { await authService.signOut(); } finally { store.clear(); if (typeof window !== "undefined") window.location.assign("/"); } }, [store]);
  const updateProfile = useCallback(async (input: Parameters<typeof authService.updateProfile>[0]) => { const user = await authService.updateProfile(input); store.updateAuthorizedUser(user); return user; }, [store]);
  const uploadProfileImage = useCallback(async (file: File) => { const user = await authService.uploadProfileImage(file); store.updateAuthorizedUser(user); return user; }, [store]);
  const requestAuthorAccess = useCallback(async () => {
    setAuthorRequestState("sending"); setAuthorRequestError("");
    try { await authService.requestAuthorAccess(); setAuthorRequestState("sent"); }
    catch (cause) { setAuthorRequestState("error"); setAuthorRequestError(cause instanceof Error ? cause.message : friendlyAuthError(cause)); }
  }, []);
  return { protectedRoute, signOut, signingOut: store.signingOut, state: store.state, updateProfile, uploadProfileImage, requestAuthorAccess, authorRequestState, authorRequestError };
}
