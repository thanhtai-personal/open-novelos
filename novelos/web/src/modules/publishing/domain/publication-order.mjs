export function sortPublicationChapters(chapters, direction = "desc") {
  const multiplier = direction === "asc" ? 1 : -1;
  return [...chapters].sort((left, right) => {
    const leftNumber = Number(left.number);
    const rightNumber = Number(right.number);
    const leftValid = Number.isFinite(leftNumber);
    const rightValid = Number.isFinite(rightNumber);

    if (leftValid && rightValid) {
      return (leftNumber - rightNumber) * multiplier;
    }
    if (leftValid) return -1;
    if (rightValid) return 1;
    return String(left.title ?? "").localeCompare(String(right.title ?? ""), "vi", { numeric: true });
  });
}
