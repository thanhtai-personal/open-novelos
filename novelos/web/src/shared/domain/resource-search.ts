/** Compare resource metadata with or without Vietnamese tone marks. */
export function resourceSearchMatches(query: string, ...fields: Array<string | null | undefined>): boolean {
  const needle = normalizeResourceSearchText(query.trim());
  return !needle || fields.some((field) => normalizeResourceSearchText(field ?? "").includes(needle));
}

function normalizeResourceSearchText(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d").replace(/Đ/g, "D").toLocaleLowerCase("vi");
}
