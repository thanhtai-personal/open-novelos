import { useEffect, useState } from "react";
import { readLastOpenedProject } from "@/modules/studio/domain/author-project-navigation";

export function useLastOpenedProject(userId: string): string | null {
  const [recent, setRecent] = useState<string | null>(null);
  useEffect(() => {
    setRecent(readLastOpenedProject(userId));
  }, [userId]);
  return recent;
}
