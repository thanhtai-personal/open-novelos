export function TextFileViewer({ content, label = "Văn bản", wrap = false }: { content: string; label?: string; wrap?: boolean }) {
  return (
    <div className="overflow-hidden rounded-lg border border-slate-800 bg-slate-950/70">
      <div className="border-b border-slate-800 px-4 py-2 text-[11px] font-medium uppercase tracking-wider text-slate-600">{label}</div>
      <pre className={`max-h-[76vh] overflow-auto p-5 font-mono text-xs leading-6 text-slate-300 ${wrap ? "whitespace-pre-wrap break-words" : "whitespace-pre"}`}>{content}</pre>
    </div>
  );
}
