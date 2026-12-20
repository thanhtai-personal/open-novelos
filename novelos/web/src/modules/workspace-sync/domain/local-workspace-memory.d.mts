export type ActiveLocalWorkspace = {
  workspaceId: string;
  name: string;
  savedAt: string;
};

type WorkspaceStorage = Pick<Storage, "getItem" | "setItem">;

export function rememberActiveLocalWorkspace(
  storage: WorkspaceStorage,
  workspace: ActiveLocalWorkspace,
): void;

export function readActiveLocalWorkspace(
  storage: WorkspaceStorage,
): ActiveLocalWorkspace | null;

export function includeActiveLocalWorkspace<T extends ActiveLocalWorkspace>(
  recents: T[],
  active: ActiveLocalWorkspace | null,
): Array<T | ActiveLocalWorkspace>;
