import { useEffect, useMemo, useState } from "react";
import type { UiLanguage } from "@/shared/i18n/ui-language";
import { useOverlayPresence } from "@/shared/presentation/hooks/useOverlayPresence";
import { HELP_FAQS, filterHelpFaqsForRoute, searchHelpFaqs } from "@/modules/help-assistant/domain/help-faq.mjs";

export function useHelpAssistant(language: UiLanguage, routeHref: string) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const presence = useOverlayPresence(open);
  const results = useMemo(() =>
    searchHelpFaqs(filterHelpFaqsForRoute(HELP_FAQS, routeHref), query, language),
    [language, query, routeHref]);
  const selected = results.find((faq) => faq.id === selectedId) ?? null;

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [open]);

  return {
    open,
    presence,
    query,
    results,
    selected,
    setOpen,
    setQuery,
    select: (id: string) => setSelectedId(id),
    clearSelection: () => setSelectedId(null),
  };
}
