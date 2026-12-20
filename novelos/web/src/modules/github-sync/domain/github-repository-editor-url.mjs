export function githubRepositoryEditorUrl(binding) {
  if (!binding || typeof binding !== "object") return null;
  const repository = typeof binding.repository === "string" ? binding.repository.trim() : "";
  const branch = typeof binding.branch === "string" ? binding.branch.trim() : "";
  const rootPath = typeof binding.rootPath === "string" ? binding.rootPath.trim() : "";
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u.test(repository) || !branch) return null;
  if (/[\u0000-\u001f\u007f]/u.test(branch) || branch.includes("..")) return null;
  const segments = rootPath ? rootPath.split("/") : [];
  if (segments.some((segment) => !segment || segment === "." || segment === ".." || segment.includes("\\"))) {
    return null;
  }
  const encodedRoot = segments.map(encodeURIComponent).join("/");
  return `https://github.com/${repository}/tree/${encodeURIComponent(branch)}${encodedRoot ? `/${encodedRoot}` : ""}`;
}
