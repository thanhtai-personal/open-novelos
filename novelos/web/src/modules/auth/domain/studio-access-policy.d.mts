import type { AuthUser } from "@/modules/auth/domain/auth.types";

export function requiresStudioAuthorization(pathname: string): boolean;
export function shouldShowHelpAssistant(pathname: string): boolean;
export function canRenderWithoutStudioAccountContext(
  pathname: string,
  accessStatus: string,
): boolean;
export function requiresAdminRole(pathname: string): boolean;
export function canAccessStudioPath(pathname: string, role: string | null | undefined): boolean;
export function canEnterNovelOsStudio(
  role: AuthUser["role"] | null | undefined,
): boolean;
