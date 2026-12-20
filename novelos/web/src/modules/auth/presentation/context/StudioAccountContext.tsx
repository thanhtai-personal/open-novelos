import { createContext, useContext } from "react";
import type {
  AuthUser,
  UpdateProfileInput,
} from "@/modules/auth/domain/auth.types";

export type StudioAccountContextValue = {
  user: AuthUser;
  hasSession: true;
  signingOut: boolean;
  signOut: () => Promise<void>;
  updateProfile: (input: UpdateProfileInput) => Promise<AuthUser>;
  uploadProfileImage: (file: File) => Promise<AuthUser>;
};

export const StudioAccountContext =
  createContext<StudioAccountContextValue | null>(null);

export function useStudioAccountContext(): StudioAccountContextValue {
  const account = useContext(StudioAccountContext);
  if (!account) {
    throw new Error("STUDIO_ACCOUNT_CONTEXT_MISSING");
  }
  return account;
}
