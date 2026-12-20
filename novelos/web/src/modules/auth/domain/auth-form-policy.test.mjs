import assert from "node:assert/strict";
import test from "node:test";
import {
  AUTHENTICATED_APP_HREF,
  friendlyAuthError,
  validateAuthForm,
} from "./auth-form-policy.mjs";

test("authenticated entry points land on the personal dashboard", () => {
  assert.equal(AUTHENTICATED_APP_HREF, "/dashboard");
});

test("registration keeps display name optional and requires matching passwords", () => {
  assert.deepEqual(
    validateAuthForm({
      mode: "register",
      displayName: "",
      email: "writer@example.com",
      password: "long-enough",
      confirmPassword: "different",
    }),
    { confirmPassword: "PASSWORDS_DO_NOT_MATCH" },
  );
});

test("login validation requires a valid email and an eight-character password", () => {
  assert.deepEqual(
    validateAuthForm({
      mode: "login",
      displayName: "",
      email: "writer",
      password: "short",
      confirmPassword: "",
    }),
    { email: "INVALID_EMAIL", password: "PASSWORD_TOO_SHORT" },
  );
});

test("backend auth failures are converted to safe product messages", () => {
  assert.equal(
    friendlyAuthError(new Error("Invalid login credentials")),
    "INVALID_CREDENTIALS",
  );
  assert.equal(friendlyAuthError(new Error("AUTH_RATE_LIMITED")), "AUTH_RATE_LIMITED");
  assert.equal(
    friendlyAuthError(new Error("Account is locked")),
    "ACCOUNT_LOCKED",
  );
  assert.equal(
    friendlyAuthError(new TypeError("Failed to fetch")),
    "NETWORK_ERROR",
  );
});
