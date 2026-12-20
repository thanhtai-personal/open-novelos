const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

export const AUTHENTICATED_APP_HREF = "/dashboard";

export function validateAuthForm(input) {
  const errors = {};
  if (!EMAIL_PATTERN.test(input.email.trim())) errors.email = "INVALID_EMAIL";
  if (input.mode !== "forgot" && input.password.length < 8) {
    errors.password = "PASSWORD_TOO_SHORT";
  }
  if (input.mode === "register" && input.password !== input.confirmPassword) {
    errors.confirmPassword = "PASSWORDS_DO_NOT_MATCH";
  }
  return errors;
}

export function friendlyAuthError(error) {
  const message = error instanceof Error ? error.message.toLowerCase() : "";
  if (message.includes("auth_rate_limited")) return "AUTH_RATE_LIMITED";
  if (message.includes("author access request")) {
    return "AUTHOR_ACCESS_REQUIRED";
  }
  if (message.includes("locked")) return "ACCOUNT_LOCKED";
  if (
    message.includes("invalid login credentials") ||
    message.includes("invalid credentials")
  ) {
    return "INVALID_CREDENTIALS";
  }
  if (
    message.includes("failed to fetch") ||
    message.includes("network") ||
    message.includes("load failed")
  ) {
    return "NETWORK_ERROR";
  }
  if (
    message.includes("already registered") ||
    message.includes("already exists")
  ) {
    return "ACCOUNT_EXISTS";
  }
  if (message.includes("google_auth_not_configured")) {
    return "GOOGLE_NOT_CONFIGURED";
  }
  if (message.includes("oauth")) return "OAUTH_FAILED";
  return "AUTH_FAILED";
}
