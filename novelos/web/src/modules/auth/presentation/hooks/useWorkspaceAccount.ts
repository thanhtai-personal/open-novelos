import { useStudioAccountContext } from "@/modules/auth/presentation/context/StudioAccountContext";

// Re-export the context from the same module as the consumer hook. This keeps
// the provider and consumers on one bundler module boundary, which is
// important for React context identity when route chunks are code-split.
export { StudioAccountContext } from "@/modules/auth/presentation/context/StudioAccountContext";

export function useWorkspaceAccount() {
  return useStudioAccountContext();
}
