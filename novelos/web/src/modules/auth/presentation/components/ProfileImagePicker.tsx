import { ImagePlus, UserRound } from "lucide-react";
import { useId, useState } from "react";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function ProfileImagePicker({
  avatarUrl,
  selectedFile,
  disabled = false,
  onSelect,
}: {
  avatarUrl: string | null;
  selectedFile: File | null;
  disabled?: boolean;
  onSelect: (file: File) => void;
}) {
  const inputId = useId();
  const { t } = useUiLanguage();
  // A broken avatar URL must fall back to the placeholder icon instead of
  // rendering the alt text spilling out of the round frame. Track the
  // failed URL itself so a new avatarUrl is tried again.
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const showAvatar = Boolean(avatarUrl) && avatarUrl !== failedAvatarUrl;

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-full border border-border bg-muted text-muted-foreground">
        {showAvatar ? (
          <img
            src={avatarUrl ?? undefined}
            alt=""
            loading="lazy"
            onError={() => setFailedAvatarUrl(avatarUrl)}
            className="block h-full w-full object-cover"
          />
        ) : (
          <UserRound className="h-8 w-8" />
        )}
      </div>
      <div className="grid gap-2">
        <label
          htmlFor={inputId}
          className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-md border border-border bg-background px-4 text-sm font-medium text-foreground transition-colors hover:bg-muted"
          aria-disabled={disabled}
        >
          <ImagePlus className="h-4 w-4" />
          {t("Chọn ảnh hồ sơ", "Choose profile image")}
        </label>
        <input
          id={inputId}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          disabled={disabled}
          className="sr-only"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) onSelect(file);
            event.currentTarget.value = "";
          }}
        />
        <p className="text-xs text-muted-foreground">
          {selectedFile
            ? selectedFile.name
            : t("PNG, JPG hoặc WebP · tối đa 2 MB", "PNG, JPG or WebP · up to 2 MB")}
        </p>
      </div>
    </div>
  );
}
