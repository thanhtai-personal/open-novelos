export function isStaleProposalError(error) {
  if (error && typeof error === "object" && "code" in error) {
    return error.code === "STALE_PROPOSAL";
  }
  return error instanceof Error && error.message.includes("STALE_PROPOSAL");
}
