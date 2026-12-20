import type { CSSProperties } from "react";

export function StitchIcon({
  name,
  className = "",
  filled = false,
}: {
  name: string;
  className?: string;
  filled?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={`material-symbols-outlined inline-flex shrink-0 select-none items-center justify-center leading-none ${className}`}
      style={
        {
          fontVariationSettings: `'FILL' ${filled ? 1 : 0}, 'wght' 400, 'GRAD' 0, 'opsz' 24`,
        } as CSSProperties
      }
    >
      {name}
    </span>
  );
}
