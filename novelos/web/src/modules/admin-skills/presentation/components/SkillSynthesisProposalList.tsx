import {
  Check,
  ExternalLink,
  FilePlus2,
  GitCompare,
  MinusCircle,
  ShieldX,
} from "lucide-react";
import type { SkillSynthesisProposal } from "@/modules/admin-skills/domain/correction-learning.types";
import { useSkillSynthesisProposals } from "@/modules/admin-skills/presentation/hooks/useSkillSynthesisProposals";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { ActionButton } from "@/shared/presentation/ActionButton";
import { AppLink } from "@/shared/presentation/AppLink";

export function SkillSynthesisProposalList({
  proposals,
  busy,
  onReview,
  onOpenEvidence,
}: {
  proposals: SkillSynthesisProposal[];
  busy: string | null;
  onReview: (
    proposalId: string,
    decision: "APPROVE" | "REJECT",
    note?: string,
  ) => void;
  onOpenEvidence: (id: string) => void;
}) {
  const { t } = useUiLanguage();
  const state = useSkillSynthesisProposals(proposals);
  const { notes, currentSkills } = state;

  if (!proposals.length) return null;
  return (
    <section className="rounded-xl border border-border/70 bg-card/70 p-5">
      <div className="mb-4">
        <h2 className="font-semibold text-foreground">
          {t("Đề xuất kỹ năng", "Skill proposals")}
        </h2>
        <p className="mt-1 text-xs text-muted-foreground">
          {t(
            "Chỉ kỹ năng đã xuất bản mới đi vào kho dùng chung của NovelOS.",
            "Only published skills enter the shared NovelOS library.",
          )}
        </p>
      </div>
      <div className="space-y-4">
        {proposals.map((proposal) => {
          const currentSkill = proposal.targetSkillId
            ? currentSkills[proposal.targetSkillId]?.skill
            : null;
          const reviewable = proposal.status === "DRAFT";
          return (
            <article
              key={proposal.id}
              className="overflow-hidden rounded-lg border border-border/70 bg-background/30"
            >
              <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border/60 p-4">
                <div className="flex items-start gap-3">
                  <ProposalIcon type={proposal.proposalType} />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-medium text-foreground">
                        {proposal.bundle?.name ??
                          typeLabel(proposal.proposalType, t)}
                      </h3>
                      <ProposalStatus value={proposal.status} />
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {typeLabel(proposal.proposalType, t)}
                      {proposal.expectedVersion != null
                        ? ` · v${proposal.expectedVersion} → v${proposal.expectedVersion + 1}`
                        : ""}
                    </p>
                  </div>
                </div>
                {proposal.publishRecommended ? (
                  <span className="rounded border border-indigo-300/25 bg-indigo-400/10 px-2 py-1 text-[11px] text-indigo-200">
                    {t("AI khuyên xuất bản", "AI recommends publish")}
                  </span>
                ) : null}
              </header>
              <div className="p-4">
                <p className="text-sm leading-6 text-foreground/85">
                  {proposal.rationale}
                </p>
                {proposal.proposalType === "IMPROVE_SKILL" ? (
                  <div className="mt-4 grid gap-3 lg:grid-cols-2">
                    <SkillSide
                      title={t("Kỹ năng hiện tại", "Current skill")}
                      description={
                        currentSkill?.description ??
                        t(
                          "Không tải được phiên bản hiện tại",
                          "Current version unavailable",
                        )
                      }
                      instruction={currentSkill?.instructionMd ?? "—"}
                    />
                    <SkillSide
                      title={t("Phiên bản đề xuất", "Proposed version")}
                      description={proposal.bundle?.description ?? "—"}
                      instruction={proposal.bundle?.instructionMd ?? "—"}
                      accent
                    />
                  </div>
                ) : proposal.bundle ? (
                  <div className="mt-4">
                    <SkillSide
                      title={t("Nội dung đề xuất", "Proposed content")}
                      description={proposal.bundle.description}
                      instruction={proposal.bundle.instructionMd}
                      accent
                    />
                  </div>
                ) : null}
                <div className="mt-4">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {t("Bằng chứng được dùng", "Evidence used")}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {proposal.evidenceIds.map((id) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onOpenEvidence(id)}
                        className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 font-mono text-[11px] text-muted-foreground hover:border-primary/40 hover:text-primary"
                      >
                        <ExternalLink className="h-3 w-3" />
                        {id.slice(0, 8)}
                      </button>
                    ))}
                  </div>
                </div>
                {proposal.status === "CONFLICT" ? (
                  <div className="mt-4 rounded border border-red-400/30 bg-red-400/5 p-3 text-xs text-red-200">
                    {t(
                      "Kỹ năng đích đã thay đổi. Đề xuất không được xuất bản để tránh ghi đè phiên bản mới hơn.",
                      "The target skill changed. This proposal was not published to avoid overwriting a newer version.",
                    )}
                  </div>
                ) : null}
                {proposal.publishedSkillId ? (
                  <AppLink
                    href={`/admin/skills?skillId=${encodeURIComponent(proposal.publishedSkillId)}`}
                    className="mt-4 inline-flex items-center gap-1 text-xs text-primary hover:underline"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    {t("Mở kỹ năng đã xuất bản", "Open published skill")} ·{" "}
                    {proposal.publishedSkillId.slice(0, 8)}
                  </AppLink>
                ) : null}
                {reviewable ? (
                  <div className="mt-4 border-t border-border/60 pt-4">
                    <textarea
                      maxLength={2000}
                      value={notes[proposal.id] ?? ""}
                      onChange={(event) => state.setNote(proposal.id, event.target.value)}
                      placeholder={t(
                        "Ghi chú duyệt (không bắt buộc)",
                        "Review note (optional)",
                      )}
                      className="min-h-20 w-full resize-y rounded-md border border-input bg-background/60 p-3 text-sm"
                    />
                    <div className="mt-2 flex flex-wrap gap-2">
                      <ActionButton
                        size="sm"
                        variant="success"
                        loading={busy === `review:${proposal.id}`}
                        icon={<Check className="h-4 w-4" />}
                        onClick={() =>
                          onReview(proposal.id, "APPROVE", notes[proposal.id])
                        }
                      >
                        {proposal.proposalType === "NO_CHANGE"
                          ? t("Xác nhận không đổi", "Confirm no change")
                          : t("Duyệt và xuất bản", "Approve and publish")}
                      </ActionButton>
                      <ActionButton
                        size="sm"
                        variant="warning"
                        loading={busy === `review:${proposal.id}`}
                        icon={<ShieldX className="h-4 w-4" />}
                        onClick={() =>
                          onReview(proposal.id, "REJECT", notes[proposal.id])
                        }
                      >
                        {t("Từ chối", "Reject")}
                      </ActionButton>
                    </div>
                  </div>
                ) : null}
                {proposal.reviewNote ? (
                  <p className="mt-3 text-xs text-muted-foreground">
                    {t("Ghi chú duyệt", "Review note")}: {proposal.reviewNote}
                  </p>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

function ProposalIcon({
  type,
}: {
  type: SkillSynthesisProposal["proposalType"];
}) {
  const Icon =
    type === "CREATE_SKILL"
      ? FilePlus2
      : type === "IMPROVE_SKILL"
        ? GitCompare
        : MinusCircle;
  return (
    <span className="grid h-9 w-9 place-items-center rounded border border-primary/20 bg-primary/5">
      <Icon className="h-4 w-4 text-primary" />
    </span>
  );
}
function ProposalStatus({
  value,
}: {
  value: SkillSynthesisProposal["status"];
}) {
  const tone =
    value === "PUBLISHED" || value === "APPROVED" || value === "AUTO_APPROVED"
      ? "border-jade/30 bg-jade/10 text-jade"
      : value === "DRAFT"
        ? "border-amber-300/25 bg-amber-300/5 text-amber-100"
        : "border-red-400/25 bg-red-400/5 text-red-200";
  return (
    <span
      className={`rounded border px-2 py-0.5 font-mono text-[11px] ${tone}`}
    >
      {value}
    </span>
  );
}
function SkillSide({
  title,
  description,
  instruction,
  accent = false,
}: {
  title: string;
  description: string;
  instruction: string;
  accent?: boolean;
}) {
  return (
    <section
      className={`rounded-lg border p-4 ${accent ? "border-primary/25 bg-primary/5" : "border-border/70 bg-black/10"}`}
    >
      <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </h4>
      <p className="mt-2 text-sm leading-5 text-foreground/80">{description}</p>
      <pre className="mt-3 max-h-72 overflow-auto whitespace-pre-wrap border-t border-border/60 pt-3 text-xs leading-5 text-foreground/75">
        {instruction}
      </pre>
    </section>
  );
}
function typeLabel(
  type: SkillSynthesisProposal["proposalType"],
  t: (vi: string, en: string) => string,
) {
  if (type === "CREATE_SKILL") return t("Tạo kỹ năng mới", "Create new skill");
  if (type === "IMPROVE_SKILL") return t("Cải thiện kỹ năng", "Improve skill");
  return t("Không cần thay đổi", "No change needed");
}
