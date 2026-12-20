function normalizeName(value) {
  return String(value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/giu, "d")
    .trim()
    .toLowerCase();
}

function sourceName(row) {
  const heading = String(row?.heading ?? "").replace(/^#+\s*/, "").trim();
  if (heading && !/^mục|^tổng|^ghi chú/iu.test(heading)) return heading;
  return String(row?.path ?? "")
    .split("/")
    .pop()
    ?.replace(/\.md$/i, "")
    .replace(/^\d+[_-]?/, "")
    .replaceAll("_", " ") || "Nhân vật";
}

export function sourceCharacterRows(sections = []) {
  return Array.from(new Map(
    sections
      .filter((row) => row?.category === "character" && String(row?.path ?? "").trim())
      .map((row) => {
        const sourcePath = String(row.path);
        return [
          sourcePath,
          {
            id: sourcePath,
            name: sourceName(row),
            aliases: [],
            location: null,
            cultivation: null,
            relationships: [],
            knownSecrets: [],
            lastAppearance: null,
            derivedFrom: [sourcePath],
            stale: true,
            source: {
              path: sourcePath,
              line: Number(row.startLine ?? 1),
            },
          },
        ];
      }),
  ).values());
}

export function mergeDashboardCharacters({
  sourceSections = [],
  storedCharacters = [],
  derivedStale = false,
} = {}) {
  const sourceRows = sourceCharacterRows(sourceSections);
  const stored = Array.isArray(storedCharacters)
    ? storedCharacters.filter((row) => row && typeof row === "object")
    : [];

  if (derivedStale || stored.length === 0) return sourceRows;

  const byPath = new Map();
  const byName = new Map();

  stored.forEach((row, index) => {
    const paths = new Set([
      ...(Array.isArray(row.derivedFrom) ? row.derivedFrom.map(String) : []),
      String(row.source?.path ?? ""),
    ].filter(Boolean));

    for (const sourcePath of paths) {
      if (!byPath.has(sourcePath)) byPath.set(sourcePath, { row, index });
    }

    const nameKey = normalizeName(row.name);
    if (nameKey && !byName.has(nameKey)) byName.set(nameKey, { row, index });
  });

  const usedStored = new Set();
  const merged = sourceRows.map((sourceRow) => {
    const sourcePath = String(sourceRow.source?.path ?? sourceRow.id ?? "");
    const match = byPath.get(sourcePath) ?? byName.get(normalizeName(sourceRow.name));
    if (!match) return sourceRow;

    usedStored.add(match.index);
    return {
      ...sourceRow,
      ...match.row,
      derivedFrom: [...new Set([
        ...(sourceRow.derivedFrom ?? []).map(String),
        ...(Array.isArray(match.row.derivedFrom) ? match.row.derivedFrom.map(String) : []),
      ])],
      source: match.row.source ?? sourceRow.source,
    };
  });

  stored.forEach((row, index) => {
    if (!usedStored.has(index)) merged.push(row);
  });

  return merged;
}
