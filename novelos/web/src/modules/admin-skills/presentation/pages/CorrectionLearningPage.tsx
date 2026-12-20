import { ArrowLeft, DatabaseZap } from "lucide-react";
import { CorrectionExperienceCatalog } from "@/modules/admin-skills/presentation/components/CorrectionExperienceCatalog";
import { SkillSynthesisProposalList } from "@/modules/admin-skills/presentation/components/SkillSynthesisProposalList";
import { SkillSynthesisRunPanel } from "@/modules/admin-skills/presentation/components/SkillSynthesisRunPanel";
import { useCorrectionLearningWorkspace } from "@/modules/admin-skills/presentation/hooks/useCorrectionLearningWorkspace";
import { useWorkspaceAccount } from "@/modules/auth/presentation/hooks/useWorkspaceAccount";
import { WorkspaceShell } from "@/modules/studio/presentation/components/WorkspaceShell";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { AppLink } from "@/shared/presentation/AppLink";
import { EditorialPageHeader } from "@/shared/presentation/EditorialPageHeader";
import { InlineNotice } from "@/shared/presentation/InlineNotice";

export function CorrectionLearningPage() {
  const { t, translate } = useUiLanguage();
  const account = useWorkspaceAccount();
  const admin = account.user?.role === "admin";
  const workspace = useCorrectionLearningWorkspace(admin);
  return (
    <WorkspaceShell
      active="admin-skills"
      title={translate("correctionLearning.title")}
      description={translate("correctionLearning.description")}
    >
      <EditorialPageHeader
        eyebrow={t(
          "NovelOS · Học từ yêu cầu sửa",
          "NovelOS · Learn from corrections",
        )}
        title={t("Kinh nghiệm sửa truyện", "Correction learning")}
        description={t(
          "Mỗi yêu cầu sửa được lưu cùng phân tích và thay đổi đại diện. Tác giả chỉ tiếp cận kết quả sau khi nó trở thành kỹ năng NovelOS đã xuất bản.",
          "Each correction request keeps its analysis and representative changes. Authors only receive the result after it becomes a published NovelOS skill.",
        )}
        actions={
          <AppLink
            href="/admin/skills"
            className="inline-flex h-10 items-center gap-2 rounded-md border border-border px-3 text-sm text-muted-foreground hover:bg-card hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            {t("Về thư viện kỹ năng", "Back to skill library")}
          </AppLink>
        }
      />
      <InlineNotice show={!admin} tone="warning" visibleClassName="mt-5">
        {translate("correctionLearning.privateNotice")}
      </InlineNotice>
      <InlineNotice
        show={Boolean(workspace.error)}
        tone="error"
        visibleClassName="mt-5"
      >
        {workspace.error}
      </InlineNotice>
      <InlineNotice
        show={Boolean(workspace.notice)}
        tone="success"
        visibleClassName="mt-5"
      >
        {noticeLabel(workspace.notice, t)}
      </InlineNotice>
      {admin ? (
        <div className="mt-6 space-y-5">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <DatabaseZap className="h-4 w-4 text-primary" />
            {translate("correctionLearning.versionIndependent")}
          </div>
          <CorrectionExperienceCatalog
            page={workspace.page}
            filters={workspace.filters}
            selectedId={workspace.selectedId}
            selectedIds={workspace.selectedIds}
            detail={workspace.detail}
            loadingDetail={Boolean(
              workspace.selectedId &&
              workspace.busy === `detail:${workspace.selectedId}`,
            )}
            disabled={workspace.busy === "experiences"}
            onFilter={workspace.setFilter}
            onPage={(value) => workspace.setFilter("page", value)}
            onSelect={(id) => void workspace.selectExperience(id)}
            onToggle={workspace.toggleSelected}
            onTogglePage={workspace.togglePage}
            onClearSelected={workspace.clearSelected}
            onCloseDetail={workspace.closeDetail}
          />
          <SkillSynthesisRunPanel
            selectedCount={workspace.selectedIds.size}
            run={workspace.run}
            busy={workspace.busy}
            onCreate={(input) => void workspace.createRun(input)}
            onRefresh={() => void workspace.refreshRun()}
          />
          <SkillSynthesisProposalList
            proposals={workspace.proposals}
            busy={workspace.busy}
            onReview={(id, decision, note) =>
              void workspace.reviewProposal(id, decision, note)
            }
            onOpenEvidence={(id) => void workspace.selectExperience(id)}
          />
        </div>
      ) : null}
    </WorkspaceShell>
  );
}

function noticeLabel(value: string, t: (vi: string, en: string) => string) {
  if (value === "SYNTHESIS_RUN_CREATED")
    return t(
      "Đã tổng hợp xong tập bằng chứng.",
      "Evidence synthesis completed.",
    );
  if (value === "SYNTHESIS_PROPOSAL_APPROVED")
    return t("Đã duyệt đề xuất.", "Proposal approved.");
  if (value === "SYNTHESIS_PROPOSAL_REJECTED")
    return t("Đã từ chối đề xuất.", "Proposal rejected.");
  return value;
}
