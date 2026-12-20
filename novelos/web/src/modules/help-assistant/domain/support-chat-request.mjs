export function buildSupportChatRequest(input) {
  return {
    ...(input.cloudProjectId
      ? { projectId: input.cloudProjectId }
      : { apiKey: input.apiKey }),
    history: input.history || undefined,
    message: input.message,
    mode: "byok",
    model: input.model,
    platformTermsAccepted: false,
    provider: input.provider,
    requestId: input.requestId,
  };
}
