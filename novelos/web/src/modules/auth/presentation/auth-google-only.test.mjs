import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const componentSources = await Promise.all(
  [
    "components/AuthPanel.tsx",
    "components/AuthModal.tsx",
    "components/LandingHeader.tsx",
    "components/LandingHero.tsx",
    "pages/LandingPage.tsx",
    "components/LandingClosingSections.tsx",
  ].map((path) => readFile(new URL(`./${path}`, import.meta.url), "utf8")),
);
const source = componentSources.join("\n");
const authModalSource = componentSources[1];
const landingPageSource = componentSources[4];
const landingCtaSources = componentSources.slice(2).join("\n");
const oauthCallbackSource = await readFile(
  new URL("./pages/OAuthCallbackPage.tsx", import.meta.url),
  "utf8",
);
const homeAuthSource = await readFile(
  new URL("./hooks/useHomeAuth.ts", import.meta.url),
  "utf8",
);

test("NovelOS sign-in offers username and password or Google without registration", () => {
  assert.match(source, /continueWithGoogle/u);
  assert.match(source, /<form[^>]*onSubmit=/u);
  assert.match(source, /autoComplete="username"/u);
  assert.match(source, /autoComplete="current-password"/u);
  assert.match(source, /signInWithPassword/u);
  assert.match(source, /"Sign in"/u);
  assert.match(source, /"Sign in with Google"/u);
  assert.doesNotMatch(componentSources[0], /"[^"]*test account[^"]*"/iu);
  assert.match(homeAuthSource, /authService\.signInWithPassword\(/u);
  assert.doesNotMatch(source, /signUp|register|confirmPassword/u);
});

test("NovelOS landing opens sign-in in a modal instead of rendering the form inline", () => {
  assert.match(landingPageSource, /<AuthModal auth=\{auth\}/u);
  assert.doesNotMatch(landingPageSource, /<AuthPanel auth=\{auth\}/u);
  assert.match(authModalSource, /role="dialog"/u);
  assert.match(authModalSource, /aria-modal="true"/u);
  assert.match(authModalSource, /Escape/u);
  assert.match(landingCtaSources, /auth\.actions\.openSignIn/u);
  assert.doesNotMatch(landingCtaSources, /auth\.actions\.continueWithGoogle/u);
});

test("OAuth callback reports an API or CORS failure separately from an expired Google code", () => {
  assert.match(oauthCallbackSource, /error === "NETWORK_ERROR"/u);
  assert.match(oauthCallbackSource, /Google.+NovelOS Server/su);
  assert.match(oauthCallbackSource, /href="\/#auth"/u);
});

test("OAuth consent keeps its reviewer sign-in tied to the pending authorization", async () => {
  const consent = await readFile(new URL("./pages/OAuthConsentPage.tsx", import.meta.url), "utf8");
  assert.match(consent, /signInReviewer/u);
  assert.match(consent, /reviewerMode/u);
  assert.match(consent, /authorizationId/u);
  assert.doesNotMatch(source, /reviewerPassword/u);
});
