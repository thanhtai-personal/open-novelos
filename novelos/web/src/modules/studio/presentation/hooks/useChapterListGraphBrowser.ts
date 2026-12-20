import { useMemo, useState } from "react";
import type { ChapterRegistryRow } from "@/modules/studio/domain/chapter-registry.types";
import { compareChapterRegistryRows } from "@/modules/studio/domain/chapter-registry-ordering.mjs";
import type { StoryGraphView } from "@/modules/studio/domain/studio.types";

export function useChapterListGraphBrowser(rows: ChapterRegistryRow[], graph: StoryGraphView | undefined) {
  const [displayMode, setDisplayMode] = useState<"graph" | "list">("list");
  const [chapterQuery, setChapterQuery] = useState("");
  const [chapterStatus, setChapterStatus] = useState("all");
  const [outlineFilter, setOutlineFilter] = useState("all");

  const outlineNodes = useMemo(() => graph?.nodes.filter((node) => node.kind === "outline") ?? [], [graph]);
  const chapterGraphNodes = useMemo(() => graph?.nodes.filter((node) => node.kind === "chapter") ?? [], [graph]);
  const chapterGraphByNumber = useMemo(() => {
    const map = new Map<number, (typeof chapterGraphNodes)[number]>();
    for (const node of chapterGraphNodes) {
      const data = node.data && typeof node.data === "object" && !Array.isArray(node.data) ? node.data as Record<string, unknown> : {};
      const chapter = Number(data.chapter ?? node.id.match(/(\d+)/)?.[1] ?? 0);
      if (chapter > 0) map.set(chapter, node);
    }
    return map;
  }, [chapterGraphNodes]);
  const outlineIdsByChapter = useMemo(() => {
    const map = new Map<number, string[]>();
    if (!graph) return map;
    for (const node of chapterGraphNodes) {
      const data = node.data && typeof node.data === "object" && !Array.isArray(node.data) ? node.data as Record<string, unknown> : {};
      const chapter = Number(data.chapter ?? node.id.match(/(\d+)/)?.[1] ?? 0);
      if (!chapter) continue;
      const ids = graph.edges
        .filter((edge) => edge.from === node.id && (edge.kind === "chapter_candidate_outline" || edge.kind === "chapter_uses_outline"))
        .map((edge) => edge.to);
      map.set(chapter, [...new Set(ids)]);
    }
    return map;
  }, [chapterGraphNodes, graph]);

  const filteredRowEntries = useMemo(() => {
    const query = chapterQuery.trim().toLocaleLowerCase("vi");
    return rows.map((row, index) => ({ row, index })).filter(({ row }) => {
      const graphNode = chapterGraphByNumber.get(row.chapter);
      const graphStatus = graphNode?.status ?? "";
      if (chapterStatus === "planned" && graphStatus !== "planned") return false;
      if (chapterStatus === "settled" && graphStatus !== "settled") return false;
      if (outlineFilter !== "all" && !(outlineIdsByChapter.get(row.chapter) ?? []).includes(outlineFilter)) return false;
      if (!query) return true;
      return `${row.chapter} ${row.title} ${row.summary} ${row.pov} ${row.ending} ${row.constraints} ${graphStatus} ${(outlineIdsByChapter.get(row.chapter) ?? []).join(" ")}`
        .toLocaleLowerCase("vi")
        .includes(query);
    }).sort((left, right) => compareChapterRegistryRows(left.row, right.row) || left.index - right.index);
  }, [chapterGraphByNumber, chapterQuery, chapterStatus, outlineFilter, outlineIdsByChapter, rows]);

  const filteredChapterGraphNodes = useMemo(() => {
    const query = chapterQuery.trim().toLocaleLowerCase("vi");
    return chapterGraphNodes.filter((node) => {
      const data = node.data && typeof node.data === "object" && !Array.isArray(node.data) ? node.data as Record<string, unknown> : {};
      const chapter = Number(data.chapter ?? node.id.match(/(\d+)/)?.[1] ?? 0);
      const row = rows.find((item) => item.chapter === chapter);
      if (chapterStatus === "planned" && node.status !== "planned") return false;
      if (chapterStatus === "settled" && node.status !== "settled") return false;
      if (outlineFilter !== "all" && !(outlineIdsByChapter.get(chapter) ?? []).includes(outlineFilter)) return false;
      if (!query) return true;
      return `${node.id} ${node.label} ${node.status} ${JSON.stringify(node.data)} ${row?.title ?? ""} ${row?.summary ?? ""}`.toLocaleLowerCase("vi").includes(query);
    }).sort((left, right) => {
      const leftData = left.data && typeof left.data === "object" && !Array.isArray(left.data) ? left.data as Record<string, unknown> : {};
      const rightData = right.data && typeof right.data === "object" && !Array.isArray(right.data) ? right.data as Record<string, unknown> : {};
      const leftChapter = Number(leftData.chapter ?? left.id.match(/(\d+)/)?.[1] ?? 0);
      const rightChapter = Number(rightData.chapter ?? right.id.match(/(\d+)/)?.[1] ?? 0);
      return leftChapter - rightChapter;
    });
  }, [chapterGraphNodes, chapterQuery, chapterStatus, outlineFilter, outlineIdsByChapter, rows]);

  return {
    displayMode, setDisplayMode,
    chapterQuery, setChapterQuery,
    chapterStatus, setChapterStatus,
    outlineFilter, setOutlineFilter,
    outlineNodes,
    chapterGraphNodes,
    filteredRowEntries,
    filteredChapterGraphNodes,
    chapterGraphOrder: graph?.linkedLists.chapter.nodeIds ?? [],
  };
}
