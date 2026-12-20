import assert from "node:assert/strict";
import test from "node:test";
import { buildSupportChatRequest } from "./support-chat-request.mjs";

test("linked and Cloud-only chats identify the Cloud project without sending its saved key or story source", () => {
  const request = buildSupportChatRequest({
    apiKey: "",
    cloudProjectId: "cloud-project-1",
    history: "User: Help with this scene\nAssistant: Start with a reveal.",
    message: "Suggest the next beat.",
    model: "gpt-5.6",
    provider: "openai",
    requestId: "request-1",
  });

  assert.deepEqual(request, {
    projectId: "cloud-project-1",
    history: "User: Help with this scene\nAssistant: Start with a reveal.",
    message: "Suggest the next beat.",
    mode: "byok",
    model: "gpt-5.6",
    platformTermsAccepted: false,
    provider: "openai",
    requestId: "request-1",
  });
  assert.equal("apiKey" in request, false);
  assert.equal("context" in request, false);
});

test("an unlinked Local project continues to send its browser-local key for the request", () => {
  assert.deepEqual(buildSupportChatRequest({
    apiKey: "local-session-key",
    cloudProjectId: null,
    message: "Plan a scene.",
    model: "claude-sonnet-4-20250514",
    provider: "anthropic",
    requestId: "request-2",
  }), {
    apiKey: "local-session-key",
    history: undefined,
    message: "Plan a scene.",
    mode: "byok",
    model: "claude-sonnet-4-20250514",
    platformTermsAccepted: false,
    provider: "anthropic",
    requestId: "request-2",
  });
});
