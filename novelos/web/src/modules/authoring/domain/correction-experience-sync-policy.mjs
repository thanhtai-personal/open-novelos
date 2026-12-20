export function shouldAcknowledgeCapture(result) {
  if (result?.ok === true) return true;
  return result?.status === 409 && result?.code === "IDEMPOTENT_REPLAY";
}

export function shouldStopCaptureFlush(result) {
  if (result?.ok === true) return false;
  return result?.status === 0 || result?.status === 401 || result?.status === 403;
}
