import { useId } from "react";
import baseArtwork from "@/assets/landing-assets/cultivation-spirit-base-192.jpg";
import "@/shared/presentation/cultivation-spirit.css";

export function CultivationSpiritMark({
  size,
}: {
  size: number;
}) {
  const idPrefix = `cultivation-spirit-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const smokeGradientId = `${idPrefix}-smoke-gradient`;
  const smokeBlurId = `${idPrefix}-smoke-blur`;
  const trailGlowId = `${idPrefix}-trail-glow`;

  return (
    <span
      className="novelos-cultivation-spirit"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <img
        src={baseArtwork}
        alt=""
        width="192"
        height="192"
        loading="lazy"
        decoding="async"
        draggable={false}
      />
      <svg viewBox="0 0 1000 1000" fill="none" focusable="false">
        <defs>
          <filter id={smokeBlurId} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="12" result="blur1" />
            <feGaussianBlur stdDeviation="5" result="blur2" />
            <feMerge>
              <feMergeNode in="blur1" />
              <feMergeNode in="blur2" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id={trailGlowId} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="6" result="glow" />
            <feMerge>
              <feMergeNode in="glow" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <linearGradient id={smokeGradientId} x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#0284c7" stopOpacity="0.1" />
            <stop offset="25%" stopColor="#38bdf8" stopOpacity="0.65" />
            <stop offset="60%" stopColor="#2dd4bf" stopOpacity="0.8" />
            <stop offset="85%" stopColor="#a7f3d0" stopOpacity="0.5" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </linearGradient>
        </defs>

        <g className="spirit-rim-breath">
          <circle cx="500" cy="500" r="412" stroke={`url(#${smokeGradientId})`} strokeWidth="3" opacity="0.6" />
          <circle cx="500" cy="500" r="412" stroke="#38bdf8" strokeWidth="14" opacity="0.25" filter={`url(#${smokeBlurId})`} />
        </g>
        <g className="spirit-qi-clockwise">
          <circle cx="500" cy="500" r="414" stroke="#38bdf8" strokeWidth="3.5" strokeLinecap="round" strokeDasharray="70 240 120 320" opacity="0.55" filter={`url(#${trailGlowId})`} />
          <circle cx="500" cy="500" r="406" stroke="#2dd4bf" strokeWidth="2" strokeLinecap="round" strokeDasharray="40 180 80 400" opacity="0.4" />
        </g>
        <g className="spirit-qi-counterclockwise">
          <circle cx="500" cy="500" r="420" stroke="#0ea5e9" strokeWidth="1.8" strokeDasharray="30 160 50 280" opacity="0.35" />
        </g>
        <g className="spirit-mist-left">
          <path d="M 230 670 C 180 580, 185 450, 260 350 C 310 285, 390 220, 500 210" fill="none" stroke={`url(#${smokeGradientId})`} strokeWidth="16" strokeLinecap="round" opacity="0.5" filter={`url(#${smokeBlurId})`} />
          <path className="spirit-travel-qi-primary" d="M 230 670 C 180 580, 185 450, 260 350 C 310 285, 390 220, 500 210" fill="none" stroke="#7dd3fc" strokeWidth="3" strokeLinecap="round" strokeDasharray="50 90" opacity="0.75" filter={`url(#${trailGlowId})`} />
        </g>
        <g className="spirit-mist-right">
          <path d="M 770 670 C 820 580, 815 450, 740 350 C 690 285, 610 220, 500 210" fill="none" stroke={`url(#${smokeGradientId})`} strokeWidth="16" strokeLinecap="round" opacity="0.5" filter={`url(#${smokeBlurId})`} />
          <path className="spirit-travel-qi-secondary" d="M 770 670 C 820 580, 815 450, 740 350 C 690 285, 610 220, 500 210" fill="none" stroke="#38bdf8" strokeWidth="3" strokeLinecap="round" strokeDasharray="60 110" opacity="0.7" filter={`url(#${trailGlowId})`} />
        </g>
        <g className="spirit-mist-left spirit-seat-ripples">
          <ellipse cx="500" cy="730" rx="240" ry="48" fill="none" stroke="#0284c7" strokeWidth="12" opacity="0.3" filter={`url(#${smokeBlurId})`} />
          <ellipse className="spirit-travel-qi-primary" cx="500" cy="728" rx="210" ry="40" fill="none" stroke="#38bdf8" strokeWidth="2.5" strokeDasharray="40 70" opacity="0.6" />
        </g>
        <g className="spirit-particle-one">
          <circle cx="720" cy="340" r="3.5" fill="#bae6fd" opacity="0.85" filter={`url(#${trailGlowId})`} />
          <circle cx="680" cy="270" r="2.2" fill="#7dd3fc" opacity="0.6" />
        </g>
        <g className="spirit-particle-two">
          <circle cx="280" cy="480" r="3" fill="#38bdf8" opacity="0.75" filter={`url(#${trailGlowId})`} />
          <circle cx="330" cy="390" r="2" fill="#bae6fd" opacity="0.5" />
        </g>
        <g className="spirit-particle-one spirit-gold-particle">
          <circle cx="760" cy="420" r="2.5" fill="#fde047" opacity="0.7" filter={`url(#${trailGlowId})`} />
        </g>
      </svg>
    </span>
  );
}
