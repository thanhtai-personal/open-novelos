import { useEffect, useState } from "react";
import { aiSupporterLearningService } from "@/modules/studio/services/ai-supporter-learning.service";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function useAiSupporterLearningPreference(projectId: string, localProjectId: string) {
  const { t } = useUiLanguage();
  const [enabled, setEnabled] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [outboxWarning, setOutboxWarning] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    void aiSupporterLearningService.preference(projectId)
      .then((preference) => {
        if (active) setEnabled(preference.enabled);
      })
      .catch(() => {
        if (active) setError(t("Không tải được tùy chọn học hỏi. Hãy thử tải lại trang.", "Could not load the learning preference. Please reload the page."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [projectId, t]);

  async function toggle(nextEnabled: boolean) {
    const previous = enabled;
    setEnabled(nextEnabled);
    setSaving(true);
    setError(null);
    setSaved(false);
    try {
      const preference = await aiSupporterLearningService.updatePreference(projectId, nextEnabled);
      setEnabled(preference.enabled);
      setOutboxWarning(false);
      if (!nextEnabled) {
        try {
          await aiSupporterLearningService.discardPendingExperiences(localProjectId);
        } catch {
          setOutboxWarning(true);
        }
      }
      setSaved(true);
    } catch {
      setEnabled(previous);
      setError(t("Không lưu được tùy chọn. Vui lòng thử lại.", "Could not save this preference. Please try again."));
    } finally {
      setSaving(false);
    }
  }

  return { enabled, loading, saving, error, saved, outboxWarning, toggle };
}
