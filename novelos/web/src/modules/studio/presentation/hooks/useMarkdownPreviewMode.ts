import { useState } from "react";

export type MarkdownPreviewMode = "write" | "preview";

export function useMarkdownPreviewMode() {
  return useState<MarkdownPreviewMode>("write");
}
