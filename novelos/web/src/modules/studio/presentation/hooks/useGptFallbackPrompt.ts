import { useState } from "react";

export function useGptFallbackPrompt(prompt: string) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return { copied, copy };
}
