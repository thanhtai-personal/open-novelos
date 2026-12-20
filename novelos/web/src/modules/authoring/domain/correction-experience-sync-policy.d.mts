export type CorrectionCaptureAttempt = {
  ok: boolean;
  status: number;
  code?: string;
};

export function shouldAcknowledgeCapture(result: CorrectionCaptureAttempt): boolean;
export function shouldStopCaptureFlush(result: CorrectionCaptureAttempt): boolean;
