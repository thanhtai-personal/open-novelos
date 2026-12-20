import type { StepStatus } from "./workflow-types.mjs";

export declare function resolveBubbleText(
  bubbleKey: string,
  locale?: "vi" | "en",
): string | null;

export declare function bubbleKeyForStep(
  stage: string,
  status: StepStatus,
): string | null;
