import { useState } from "react";
import type { StudioAccountContextValue } from "@/modules/auth/presentation/context/StudioAccountContext";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function useAccountProfileEditor(account: StudioAccountContextValue) {
  const { t } = useUiLanguage();
  const [daoName, setDaoName] = useState(account.user.displayName ?? "");
  const [selectedAvatar, setSelectedAvatar] = useState<File | null>(null);
  const [profileError, setProfileError] = useState("");
  const [profileSaveState, setProfileSaveState] = useState<
    "idle" | "saving" | "saved"
  >("idle");

  async function saveProfile() {
    const normalizedName = daoName.trim();
    if (!normalizedName) {
      setProfileError(
        t("Đạo hiệu không được để trống.", "Dao title cannot be empty."),
      );
      setProfileSaveState("idle");
      return;
    }
    if (normalizedName.length > 120) {
      setProfileError(
        t(
          "Đạo hiệu tối đa 120 ký tự.",
          "Dao title must be 120 characters or fewer.",
        ),
      );
      setProfileSaveState("idle");
      return;
    }
    if (selectedAvatar && selectedAvatar.size > 2_097_152) {
      setProfileError(
        t("Ảnh hồ sơ tối đa 2 MB.", "Profile image must be 2 MB or smaller."),
      );
      setProfileSaveState("idle");
      return;
    }

    setProfileError("");
    setProfileSaveState("saving");
    try {
      if (selectedAvatar) await account.uploadProfileImage(selectedAvatar);
      await account.updateProfile({ displayName: normalizedName });
      setDaoName(normalizedName);
      setSelectedAvatar(null);
      setProfileSaveState("saved");
    } catch (cause) {
      setProfileSaveState("idle");
      setProfileError(
        cause instanceof Error
          ? cause.message
          : t("Không thể lưu hồ sơ.", "Could not save profile."),
      );
    }
  }

  return {
    daoName,
    setDaoName,
    selectedAvatar,
    setSelectedAvatar,
    profileError,
    setProfileError,
    profileSaveState,
    setProfileSaveState,
    saveProfile,
  };
}
