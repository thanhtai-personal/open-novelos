import { Code2, Loader2, TerminalSquare } from "lucide-react";
import type { StudioController } from "@/modules/studio/presentation/hooks/useStudioController";
import { statusLabel } from "@/modules/studio/presentation/utils/studio-formatters";
import { Panel, StatusPill } from "@/modules/studio/presentation/components/StudioUi";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function CodexJobsTab({ studio }: { studio: StudioController }) {
  const { language, t } = useUiLanguage();
  const { data, busy, codexTitle, setCodexTitle, codexPrompt, setCodexPrompt, createCodexTask, runCodexTask } = studio;
  if (!data) return null;
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Panel title={t("Tầng kỹ thuật Codex", "Codex technical layer")} icon={<Code2 className="h-4 w-4" />}>
        <StatusPill ok={data.codex.available}>{data.codex.available ? data.codex.version || t("Codex sẵn sàng", "Codex ready") : t("Codex CLI chưa sẵn sàng", "Codex CLI unavailable")}</StatusPill>
        <p className="mt-4 text-sm leading-6 text-slate-400">{t("Codex xử lý các tác vụ kỹ thuật và nguồn. Trước khi tạo hoặc chạy tác vụ, NovelOS tự kiểm tra trạng thái đồng bộ; Ollama không chạy tác vụ kỹ thuật và Codex không chen vào quy trình viết chương.", "Codex handles technical/source tasks. NovelOS checks synchronization before creating or running a task; Ollama does not run technical tasks and Codex does not intercept the chapter-writing flow.")}</p>
        <input value={codexTitle} onChange={(event) => setCodexTitle(event.target.value)} placeholder={t("Tên tác vụ (không bắt buộc)", "Task name (optional)")} className="mt-4 w-full rounded-md border border-slate-700 bg-slate-950 px-4 py-2.5 text-sm outline-none transition-[border-color,background-color] duration-200 focus:border-emerald-300/50" />
        <textarea value={codexPrompt} onChange={(event) => setCodexPrompt(event.target.value)} rows={7} placeholder={t("Ví dụ: Rà soát dàn ý Chương 135–180 và sửa các điểm lệch Canon. Không viết chính văn.", "Example: Review the outline for Chapters 135–180 and fix canon drift. Do not write prose.")} className="mt-3 w-full resize-y rounded-md border border-slate-700 bg-slate-950 p-4 text-sm leading-6 outline-none transition-[border-color,background-color] duration-200 focus:border-emerald-300/50" />
        <button onClick={() => void createCodexTask()} disabled={busy !== null || !data.codex.available || !codexPrompt.trim()} className="mt-3 inline-flex items-center gap-2 rounded-md border border-indigo-400/30 bg-indigo-400/10 px-4 py-2.5 text-sm font-semibold text-indigo-200 transition-[background-color,border-color,opacity] duration-200 hover:bg-indigo-400/15 disabled:opacity-40">
          {busy === "codex" ? <Loader2 className="h-4 w-4 animate-spin" /> : <TerminalSquare className="h-4 w-4" />} {t("Tạo tác vụ Codex", "Create Codex task")}
        </button>
      </Panel>
      <Panel title={`${t("Tác vụ gần đây", "Recent tasks")} (${data.jobs.length})`} icon={<TerminalSquare className="h-4 w-4" />}>
        <div className="max-h-[70vh] overflow-auto">
          {data.jobs.length ? data.jobs.slice(0, 30).map((job, index) => {
            const id = String(job.id ?? `job-${index}`);
            const status = String(job._status ?? job.status ?? "unknown");
            return (
              <div key={id} className="mb-2 rounded-lg border border-slate-800 bg-slate-950/45 p-3 text-xs transition-[background-color,border-color] duration-200 hover:border-slate-700 hover:bg-slate-900/45">
                <div className="flex items-start justify-between gap-3">
                  <div><div className="font-medium text-slate-200">{String(job.title ?? id)}</div><div className="mt-1 text-slate-600">{id}</div></div>
                  <span className="rounded-full border border-slate-700 px-2 py-1 text-[11px] text-slate-400">{statusLabel(status, language)}</span>
                </div>
                {typeof job.prompt === "string" && <p className="mt-2 line-clamp-3 leading-5 text-slate-500">{job.prompt}</p>}
                {status === "pending" && <button onClick={() => void runCodexTask(id)} disabled={busy !== null || !data.codex.available} className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 transition-[background-color,border-color,color,opacity] duration-200 hover:bg-slate-800 disabled:opacity-40"><Code2 className="h-3.5 w-3.5" /> {t("Chạy tác vụ", "Run task")}</button>}
              </div>
            );
          }) : <p className="text-sm text-slate-500">{t("Chưa có tác vụ Codex.", "No Codex tasks yet.")}</p>}
        </div>
      </Panel>
    </div>
  );
}
