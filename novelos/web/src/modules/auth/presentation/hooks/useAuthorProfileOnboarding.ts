import { useState } from "react";
import type {
  AuthUser,
  UpdateProfileInput,
} from "@/modules/auth/domain/auth.types";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function useAuthorProfileOnboarding({
  user,
  updateProfile,
  uploadProfileImage,
}: {
  user: AuthUser;
  updateProfile: (input: UpdateProfileInput) => Promise<AuthUser>;
  uploadProfileImage: (file: File) => Promise<AuthUser>;
}) {
  const { t } = useUiLanguage();
  const [daoName, setDaoName] = useState(user.displayName ?? "");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function finishOnboarding() {
    const normalizedName = daoName.trim();
    if (!normalizedName) {
      setError(t("Hãy nhập Đạo hiệu.", "Enter your Dao title."));
      return;
    }
    if (normalizedName.length > 120) {
      setError(
        t(
          "Đạo hiệu tối đa 120 ký tự.",
          "Dao title must be 120 characters or fewer.",
        ),
      );
      return;
    }
    if (!user.avatarUrl && !selectedFile) {
      setError(t("Hãy chọn ảnh hồ sơ.", "Choose a profile image."));
      return;
    }
    if (selectedFile && selectedFile.size > 2_097_152) {
      setError(
        t("Ảnh hồ sơ tối đa 2 MB.", "Profile image must be 2 MB or smaller."),
      );
      return;
    }

    setSaving(true);
    setError("");
    try {
      if (selectedFile) await uploadProfileImage(selectedFile);
      await updateProfile({ displayName: normalizedName });
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : t("Không thể hoàn tất hồ sơ.", "Could not complete your profile."),
      );
    } finally {
      setSaving(false);
    }
  }

  return {
    daoName,
    setDaoName,
    selectedFile,
    setSelectedFile,
    saving,
    error,
    setError,
    finishOnboarding,
  };
}
