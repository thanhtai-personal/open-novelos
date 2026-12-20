import { useCallback, useMemo, useState } from "react";
import type { WorkspaceShellConfig } from "@/modules/studio/presentation/components/WorkspaceShell";

type RegisteredWorkspaceShell = WorkspaceShellConfig & { pathname: string };

export function useWorkspaceShellRegistration(pathname: string) {
  const [registered, setRegistered] = useState<RegisteredWorkspaceShell | null>(
    null,
  );
  const register = useCallback(
    (config: WorkspaceShellConfig) => {
      setRegistered((current) => {
        if (
          current?.pathname === pathname &&
          current.active === config.active &&
          current.title === config.title &&
          current.description === config.description
        ) {
          return current;
        }
        return { pathname, ...config };
      });
    },
    [pathname],
  );
  const context = useMemo(() => ({ register }), [register]);
  return { context, registered };
}
