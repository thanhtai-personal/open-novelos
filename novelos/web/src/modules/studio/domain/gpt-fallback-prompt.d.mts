export function buildGptFallbackPrompt(input: {
  projectId?: string;
  task: string;
  instruction?: string;
  context?: string;
}): string;
