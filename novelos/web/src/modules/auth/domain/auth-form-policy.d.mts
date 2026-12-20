export type AuthFormMode = "login" | "register" | "forgot";
export const AUTHENTICATED_APP_HREF: "/dashboard";
export type AuthFieldError =
  "INVALID_EMAIL" | "PASSWORD_TOO_SHORT" | "PASSWORDS_DO_NOT_MATCH";
export type AuthErrorCode =
  | "ACCOUNT_LOCKED"
  | "INVALID_CREDENTIALS"
  | "AUTH_RATE_LIMITED"
  | "NETWORK_ERROR"
  | "ACCOUNT_EXISTS"
  | "GOOGLE_NOT_CONFIGURED"
  | "OAUTH_FAILED"
  | "AUTHOR_ACCESS_REQUIRED"
  | "AUTH_FAILED";

export function validateAuthForm(input: {
  mode: AuthFormMode;
  displayName: string;
  email: string;
  password: string;
  confirmPassword: string;
}): Partial<Record<"email" | "password" | "confirmPassword", AuthFieldError>>;

export function friendlyAuthError(error: unknown): AuthErrorCode;
