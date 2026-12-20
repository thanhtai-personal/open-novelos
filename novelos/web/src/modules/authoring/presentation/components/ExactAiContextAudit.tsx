import { Fingerprint, GitBranch, Hash, Sparkles } from "lucide-react";
import type { AiContextAuditSnapshot } from "@/modules/authoring/domain/authoring.types";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { kindLabel } from "@/modules/studio/presentation/components/graph/storyGraphLabels";

export function ExactAiContextAudit({ snapshot, chapter }: { snapshot: AiContextAuditSnapshot | null; chapter: number }) {
  const { t } = useUiLanguage();
  if (!snapshot || snapshot.chapter !== chapter) {
    return (
      <section className="grid gap-2 border-b border-border/70 pb-4">
        <h3 className="font-mono text-[11px] uppercase tracking-[.14em] text-muted-foreground">{t("Ngữ cảnh AI chính xác · lần chạy gần nhất", "Exact AI context · latest run")}</h3>
        <p className="border-l-2 border-amber-ink/60 px-3 py-1 text-xs leading-5 text-muted-foreground">{t("Chưa có yêu cầu AI nào thành công cho chương này trong phiên làm việc hiện tại. Bản xem trước phía dưới vẫn mô tả trạng thái dự án, nhưng chưa có ảnh chụp kiểm tra tại thời điểm gửi yêu cầu để đối chiếu chính xác.", "No successful AI request exists for this chapter in the current session. The preview below still describes project state, but there is no request-time audit snapshot to verify yet.")}</p>
      </section>
    );
  }

  const graph = snapshot.graphContext;
  return (
    <section className="grid gap-3 border-b border-border/70 pb-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[.14em] text-jade"><Fingerprint className="h-3.5 w-3.5" />{t("Ngữ cảnh AI chính xác · kiểm tra yêu cầu", "Exact AI context · request audit")}</h3>
          <p className="mt-1 text-[11px] leading-5 text-muted-foreground">{t("Ảnh chụp này được tạo từ đúng kết quả chuẩn bị tác vụ và các phần của gói ngữ cảnh thực tế đã gửi vào mô hình. Nội dung bản thảo, ngữ cảnh và chỉ dẫn không được lưu lại; SHA-256 chỉ giữ dấu vân tay để đối chiếu.", "This snapshot comes from the exact task-prepare result and context-package parts actually sent to the model. Manuscript/context/instruction contents are not retained; SHA-256 keeps only fingerprints for verification.")}</p>
        </div>
        <span className="border border-jade/25 bg-jade/[.06] px-2 py-1 font-mono text-[10px] uppercase tracking-[.1em] text-jade">{snapshot.provider} · {snapshot.model}</span>
      </div>

      <div className="grid grid-cols-2 gap-px overflow-hidden border border-border bg-border">
        <AuditDatum label={t("Tác vụ", "Task")} value={snapshot.taskType} />
        <AuditDatum label={t("Chương ngữ cảnh", "Context chapter")} value={graph.contextChapter ? String(graph.contextChapter) : "—"} />
        <AuditDatum label={t("Nút đồ thị", "Graph nodes")} value={String(new Set([...graph.anchorNodeIds, ...graph.outlineNodeIds, ...graph.canonNodeIds, ...graph.contextNodeIds, ...graph.styleNodeIds]).size)} />
        <AuditDatum label={t("Đường dẫn nguồn", "Source paths")} value={String(graph.sourcePaths.length)} />
        <AuditDatum label={t("Phiên bản tri thức", "Knowledge version")} value={graph.knowledgeVersion == null ? "—" : String(graph.knowledgeVersion)} />
        <AuditDatum label={t("Tính hợp lệ của đồ thị", "Graph validity")} value={graph.valid == null ? "—" : graph.valid ? t("Hợp lệ", "Valid") : t("Có lỗi", "Invalid")} />
      </div>

      <div className="grid gap-2">
        <AuditList label={t("Điểm neo", "Anchors")} values={graph.anchorNodeIds} />
        <AuditList label={t("Nút ngữ cảnh đã chọn", "Selected context nodes")} values={graph.contextNodeIds} />
        <AuditList label={t("Nút phong cách", "Style nodes")} values={graph.styleNodeIds} />
        <AuditList label={t("Đường dẫn nguồn bắt buộc", "Required source paths")} values={graph.requiredSourcePaths} />
        <AuditList label={t("Đường dẫn nguồn", "Source paths")} values={graph.sourcePaths} />
        <AuditList label={t("Cạnh đồ thị", "Graph edges")} values={graph.edgeIds} />
      </div>

      {graph.semanticEvidence.length ? (
        <div className="border border-border bg-background/55">
          <div className="border-b border-border px-3 py-2 font-mono text-[10px] uppercase tracking-[.1em] text-muted-foreground">{t("Bằng chứng ngữ nghĩa bắt buộc", "Required semantic evidence")}</div>
          {graph.semanticEvidence.slice(0, 8).map((item) => (
            <div key={item.id} className="border-b border-border/70 px-3 py-2.5 last:border-b-0">
              <div className="flex items-start gap-2"><GitBranch className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-300" /><div className="min-w-0"><div className="text-xs font-medium text-foreground">{item.label || item.id}</div><div className="mt-0.5 font-mono text-[10px] text-muted-foreground">{kindLabel(item.kind, t)} · {t("khoảng cách", "distance")} {item.distance ?? "—"}</div>{item.ownerSources.length ? <div className="mt-1 grid gap-0.5 font-mono text-[10px] text-muted-foreground/80">{item.ownerSources.map((path) => <span key={path} className="truncate">{path}</span>)}</div> : null}</div></div>
            </div>
          ))}
        </div>
      ) : null}

      <div className="grid gap-1.5 border border-border bg-background/55 px-3 py-3 font-mono text-[10px] text-muted-foreground">
        <AuditHash label={t("Chỉ dẫn", "Instruction")} hash={snapshot.instructionSha256} />
        <AuditHash label={t("Gói cảnh", "Scene envelope")} hash={snapshot.sceneEnvelopeSha256} />
        <AuditHash label={t("Gói đồ thị", "Graph envelope")} hash={snapshot.graphContextSha256} />
        <AuditHash label={t("Phần đã chọn", "Selection")} chars={snapshot.selectionChars} hash={snapshot.selectionSha256} />
        <AuditHash label={t("Ngữ cảnh", "Context")} chars={snapshot.contextChars} hash={snapshot.contextSha256} />
        <AuditHash label={t("Bản thảo", "Manuscript")} chars={snapshot.manuscriptChars} hash={snapshot.manuscriptSha256} />
        <div className="flex items-center gap-2"><Sparkles className="h-3 w-3 shrink-0" /><span>{t("Cảnh / Nhịp", "Scene / Beat")}: {snapshot.sceneId ?? "—"} / {snapshot.beatId ?? "—"}</span></div>
        <div>{t("Thời điểm chuẩn bị", "Prepared at")}: {snapshot.preparedAt}</div>
        <div className="truncate">{t("Tệp ngữ cảnh", "Context file")}: {snapshot.contextFile ?? "—"}</div>
        <div className="truncate">{t("yêu cầu", "request")}: {snapshot.requestId}</div>
      </div>
    </section>
  );
}

function AuditDatum({ label, value }: { label: string; value: string }) {
  return <div className="bg-background p-3"><div className="font-mono text-[10px] uppercase tracking-[.1em] text-muted-foreground">{label}</div><div className="mt-1 text-sm font-semibold text-foreground">{value}</div></div>;
}

function AuditList({ label, values }: { label: string; values: string[] }) {
  if (!values.length) return null;
  return <div className="border border-border bg-background/55 px-3 py-2.5"><div className="font-mono text-[10px] uppercase tracking-[.1em] text-muted-foreground">{label} · {values.length}</div><div className="mt-1.5 flex flex-wrap gap-1">{values.slice(0, 12).map((value) => <span key={value} className="max-w-full truncate border border-border px-1.5 py-1 font-mono text-[10px] text-foreground/75">{value}</span>)}</div></div>;
}

function AuditHash({ label, chars, hash }: { label: string; chars?: number; hash: string }) {
  const { t } = useUiLanguage();
  return <div className="flex min-w-0 items-center gap-2"><Hash className="h-3 w-3 shrink-0" /><span className="shrink-0">{label}{chars == null ? "" : `: ${chars} ${t("ký tự", "chars")}`}</span><span className="truncate text-muted-foreground/70">sha256:{hash}</span></div>;
}
