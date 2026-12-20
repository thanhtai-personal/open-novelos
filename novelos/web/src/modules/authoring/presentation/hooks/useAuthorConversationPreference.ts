import { useState } from "react";
import { useWorkspaceAccount } from "@/modules/auth/presentation/hooks/useWorkspaceAccount";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function useAuthorConversationPreference() {
  const { t } = useUiLanguage();
  const account = useWorkspaceAccount();
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function update(enabled: boolean) {
    setSaving(true);
    setError("");
    try {
      await account.updateProfile({ vietnameseAuthorConversationEnabled: enabled });
      return true;
    } catch {
      setError(t("Không lưu được lựa chọn. Hãy thử lại.", "Could not save your choice. Please try again."));
      return false;
    } finally {
      setSaving(false);
    }
  }

  return { account, error, saving, update };
}
