import { LivingStoryEmblem } from "@/shared/presentation/LivingStoryEmblem";

export function LoadingView({
  message = "Hệ thống đang tải, vui lòng đợi",
  size = 120,
  className = "",
}: {
  message?: string;
  size?: number;
  className?: string;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={`grid min-h-64 w-full place-items-center px-5 py-8 text-center ${className}`}
    >
      <div className="flex flex-col items-center gap-4">
        <LivingStoryEmblem size={size} />
        <p className="text-sm font-medium tracking-wide text-[#c0ccd4]">
          {message ?? "Hệ thống đang tải, vui lòng đợi"}
        </p>
      </div>
    </div>
  );
}
