function lineClass(line: string) {
  if (line.startsWith("+++ ") || line.startsWith("--- ")) return "bg-info/10 text-info";
  if (line.startsWith("@@")) return "bg-indigo-ink/10 text-indigo-ink";
  if (line.startsWith("+")) return "bg-emerald-400/10 text-emerald-200";
  if (line.startsWith("-")) return "bg-destructive/10 text-destructive";
  if (line.startsWith("diff ") || line.startsWith("index ")) return "bg-slate-800/70 text-slate-300";
  return "text-slate-400";
}

export function DiffFileViewer({ content }: { content: string }) {
  const lines = content.replace(/\r\n?/g, "\n").split("\n");
  return (
    <div className="max-h-[76vh] overflow-auto rounded-lg border border-slate-800 bg-slate-950/70 font-mono text-xs leading-6">
      {lines.map((line, index) => (
        <div key={`${index}-${line.slice(0, 24)}`} className={`grid min-w-max grid-cols-[4rem_minmax(0,1fr)] border-b border-slate-900/70 last:border-0 ${lineClass(line)}`}>
          <span className="select-none border-r border-slate-800/80 px-3 text-right text-slate-700">{index + 1}</span>
          <span className="whitespace-pre px-3">{line || " "}</span>
        </div>
      ))}
    </div>
  );
}
