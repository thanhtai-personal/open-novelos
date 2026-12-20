import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { knowledgeSearchQuery } from "@/modules/studio/queries/knowledge.queries";

export type KnowledgeFilterKey = "all" | "canon" | "character" | "outline" | "chapter" | "writing" | "rules";

const FILTER_CATEGORIES: Record<KnowledgeFilterKey, string[]> = {
  all: [],
  canon: ["canon"],
  character: ["character"],
  outline: ["outline"],
  chapter: ["chapter-list", "prose"],
  writing: ["writing-craft", "writing-genre", "writing-example", "style"],
  rules: ["governance", "audit-rule", "writing-rule", "writing-anti-pattern", "writing-rubric"],
};

export function useSourceKnowledgeSearch(projectId: string, query: string, styleOnly: boolean) {
  const [filter, setFilter] = useState<KnowledgeFilterKey>("all");
  const [debouncedQuery, setDebouncedQuery] = useState(query);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query), 220);
    return () => window.clearTimeout(timer);
  }, [query]);

  const categories = useMemo(() => FILTER_CATEGORIES[filter], [filter]);
  const search = useQuery({
    ...knowledgeSearchQuery(projectId, debouncedQuery, categories),
    enabled: !styleOnly && Boolean(projectId && debouncedQuery),
  });

  return {
    filter,
    setFilter,
    categories,
    search,
    result: search.data ?? null,
    searching: search.isFetching,
    error: search.error instanceof Error ? search.error.message : "",
  };
}
