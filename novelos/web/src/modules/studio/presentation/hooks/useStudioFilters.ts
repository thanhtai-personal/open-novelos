import { useMemo, useState } from "react";
import type { ProjectDashboard } from "@/modules/studio/domain/studio.types";
import { sourceOf, textOf } from "@/modules/studio/presentation/utils/studio-formatters";

export function useStudioFilters(data: ProjectDashboard | null) {
  const [sourceQuery, setSourceQuery] = useState("");
  const [characterQuery, setCharacterQuery] = useState("");
  const [timelineQuery, setTimelineQuery] = useState("");
  const [foreshadowingQuery, setForeshadowingQuery] = useState("");
  const [foreshadowingStatus, setForeshadowingStatus] = useState("all");

  const sourceFiles = useMemo(() => {
    if (!data) return [];
    const query = sourceQuery.trim().toLocaleLowerCase("vi");
    return (query ? data.source.files.filter((row) => row.path.toLocaleLowerCase("vi").includes(query)) : data.source.files).slice(0, 300);
  }, [data, sourceQuery]);

  const characters = useMemo(() => {
    if (!data) return [];
    const query = characterQuery.trim().toLocaleLowerCase("vi");
    return data.inspector.characters.filter((row) => {
      if (!query) return true;
      const aliases = Array.isArray(row.aliases) ? row.aliases : [];
      const derivedFrom = Array.isArray(row.derivedFrom) ? row.derivedFrom : [];
      return `${textOf(row, "name")} ${aliases.join(" ")} ${derivedFrom.join(" ")}`.toLocaleLowerCase("vi").includes(query);
    });
  }, [characterQuery, data]);

  const timeline = useMemo(() => {
    if (!data) return [];
    const query = timelineQuery.trim().toLocaleLowerCase("vi");
    return data.inspector.timeline.filter((row) => (
      !query || `${textOf(row, "label")} ${sourceOf(row).path}`.toLocaleLowerCase("vi").includes(query)
    ));
  }, [data, timelineQuery]);

  const foreshadowing = useMemo(() => {
    if (!data) return [];
    const query = foreshadowingQuery.trim().toLocaleLowerCase("vi");
    return data.inspector.foreshadowing.filter((row) => {
      const status = textOf(row, "status") || "open";
      if (foreshadowingStatus !== "all" && status !== foreshadowingStatus) return false;
      return !query || `${textOf(row, "setup")} ${sourceOf(row).path}`.toLocaleLowerCase("vi").includes(query);
    });
  }, [data, foreshadowingQuery, foreshadowingStatus]);

  return {
    sourceQuery, setSourceQuery, sourceFiles,
    characterQuery, setCharacterQuery, characters,
    timelineQuery, setTimelineQuery, timeline,
    foreshadowingQuery, setForeshadowingQuery,
    foreshadowingStatus, setForeshadowingStatus,
    foreshadowing,
  };
}
