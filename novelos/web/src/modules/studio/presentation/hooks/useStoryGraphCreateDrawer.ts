import { useCallback, useState } from "react";

export function useStoryGraphCreateDrawer() {
  const [createKind, setCreateKind] = useState<string | null>(null);
  const beginCreate = useCallback((kind: string) => setCreateKind(kind), []);
  const closeCreate = useCallback(() => setCreateKind(null), []);

  return { createKind, beginCreate, closeCreate };
}
