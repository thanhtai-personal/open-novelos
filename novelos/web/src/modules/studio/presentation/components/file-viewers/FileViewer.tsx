import type { FilePreview } from "@/modules/studio/domain/studio.types";
import { DiffFileViewer } from "@/modules/studio/presentation/components/file-viewers/DiffFileViewer";
import { JsonFileViewer } from "@/modules/studio/presentation/components/file-viewers/JsonFileViewer";
import { MarkdownFileViewer } from "@/modules/studio/presentation/components/file-viewers/MarkdownFileViewer";
import { TextFileViewer } from "@/modules/studio/presentation/components/file-viewers/TextFileViewer";

const LANGUAGE_LABELS: Record<string, string> = {
  ".ts": "TypeScript", ".tsx": "TypeScript React", ".js": "JavaScript", ".jsx": "JavaScript React",
  ".mjs": "JavaScript module", ".cjs": "CommonJS", ".css": "CSS", ".html": "HTML", ".xml": "XML",
  ".yml": "YAML", ".yaml": "YAML", ".toml": "TOML", ".sh": "Shell", ".ps1": "PowerShell",
  ".py": "Python", ".sql": "SQL", ".txt": "Văn bản", ".log": "Log",
};

function extensionOf(path: string) {
  const file = path.split(/[\\/]/).pop() ?? path;
  const dot = file.lastIndexOf(".");
  return dot >= 0 ? file.slice(dot).toLowerCase() : "";
}

export function FileViewer({ preview }: { preview: FilePreview }) {
  const extension = extensionOf(preview.path);
  if (extension === ".md" || extension === ".markdown") return <MarkdownFileViewer content={preview.content} />;
  if (extension === ".json") return <JsonFileViewer content={preview.content} />;
  if (extension === ".patch" || extension === ".diff") return <DiffFileViewer content={preview.content} />;
  return <TextFileViewer content={preview.content} label={LANGUAGE_LABELS[extension] ?? (extension ? extension.slice(1).toUpperCase() : "Văn bản")} wrap={extension === ".txt" || extension === ".log"} />;
}
