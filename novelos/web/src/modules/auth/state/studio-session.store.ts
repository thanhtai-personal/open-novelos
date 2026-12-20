import { makeAutoObservable } from "mobx";
import type { AuthErrorCode } from "@/modules/auth/domain/auth-form-policy.mjs";
import type { BrowserAuthSession, AuthUser } from "@/modules/auth/domain/auth.types";
import { canEnterNovelOsStudio } from "@/modules/auth/domain/studio-access-policy.mjs";

export type StudioAccessState = { status: "checking" } | { status: "authorized"; user: AuthUser } | { status: "anonymous" } | { status: "denied"; error: AuthErrorCode };

export class StudioSessionStore {
  state: StudioAccessState = { status: "checking" };
  signingOut = false;
  private generation = 0;
  private pendingGeneration: number | null = null;

  constructor() { makeAutoObservable(this, { pendingGeneration: false, generation: false } as never, { autoBind: true }); }

  beginAuthorization(session: BrowserAuthSession | null): number | null {
    if (!session) { this.clear(); return null; }
    this.generation += 1;
    this.pendingGeneration = this.generation;
    if (this.state.status !== "authorized" && this.state.status !== "denied") this.state = { status: "checking" };
    return this.generation;
  }
  completeAuthorization(generation: number, user: AuthUser): void {
    if (this.pendingGeneration !== generation) return;
    this.pendingGeneration = null;
    this.state = canEnterNovelOsStudio(user.role) ? { status: "authorized", user } : { status: "denied", error: "AUTHOR_ACCESS_REQUIRED" };
  }
  rejectAuthorization(generation: number, error: AuthErrorCode): void {
    if (this.pendingGeneration !== generation) return;
    this.pendingGeneration = null;
    this.state = { status: "denied", error };
  }
  acceptVerifiedSession(_session: BrowserAuthSession, user: AuthUser): void {
    this.pendingGeneration = null;
    this.state = canEnterNovelOsStudio(user.role) ? { status: "authorized", user } : { status: "denied", error: "AUTHOR_ACCESS_REQUIRED" };
  }
  setSigningOut(value: boolean): void { this.signingOut = value; }
  updateAuthorizedUser(user: AuthUser): void { if (this.state.status === "authorized") this.state = { status: "authorized", user }; }
  clear(): void { this.signingOut = false; this.pendingGeneration = null; this.state = { status: "anonymous" }; }
}
