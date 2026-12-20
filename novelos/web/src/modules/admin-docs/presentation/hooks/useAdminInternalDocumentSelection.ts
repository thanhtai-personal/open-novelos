import { useEffect, useState } from "react";
import type { AdminInternalDocument } from "@/modules/admin-docs/domain/admin-internal-docs.types";

export function useAdminInternalDocumentSelection(documents: AdminInternalDocument[]) {
  const [selectedId, setSelectedId] = useState("");
  useEffect(() => {
    if (!selectedId && documents[0]) setSelectedId(documents[0].id);
  }, [documents, selectedId]);
  return {
    selected: documents.find((document) => document.id === selectedId) ?? documents[0],
    select: setSelectedId,
  };
}
