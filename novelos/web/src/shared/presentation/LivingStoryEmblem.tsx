import { useId } from "react";
import emblemArtwork from "@/assets/landing-assets/novelos-living-story-emblem.png";
import "@/shared/presentation/living-story-emblem.css";

export function LivingStoryEmblem({ size }: { size?: number }) {
  const idPrefix = `living-story-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const auraGradientId = `${idPrefix}-aura-gradient`;
  const orbitGradientId = `${idPrefix}-orbit-gradient`;
  const circuitGradientId = `${idPrefix}-circuit-gradient`;
  const nibGradientId = `${idPrefix}-nib-gradient`;
  const pagesGradientId = `${idPrefix}-pages-gradient`;
  const softGlowId = `${idPrefix}-soft-glow`;
  const auraGlowId = `${idPrefix}-aura-glow`;

  return (
    <span
      className="novelos-living-story-emblem"
      style={size ? { width: size, height: size } : undefined}
      aria-hidden="true"
    >
      <img src={emblemArtwork} alt="" loading="lazy" draggable={false} />
      <svg viewBox="0 0 1000 1000" fill="none" focusable="false">
        <defs>
          <filter id={softGlowId} x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <filter id={auraGlowId} x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="24" result="ambient-aura" />
            <feMerge>
              <feMergeNode in="ambient-aura" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <radialGradient id={auraGradientId} cx="50%" cy="40%" r="42%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.45" />
            <stop offset="45%" stopColor="#0284c7" stopOpacity="0.22" />
            <stop offset="85%" stopColor="#070b0f" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={orbitGradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#d4aa66" stopOpacity="0" />
            <stop offset="40%" stopColor="#fef08a" stopOpacity="0.75" />
            <stop offset="50%" stopColor="#ffffff" />
            <stop offset="60%" stopColor="#fef08a" stopOpacity="0.75" />
            <stop offset="100%" stopColor="#d4aa66" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={circuitGradientId} x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#0284c7" stopOpacity="0" />
            <stop offset="40%" stopColor="#38bdf8" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#ffffff" />
          </linearGradient>
          <linearGradient id={nibGradientId} x1="0%" y1="100%" x2="0%" y2="0%">
            <stop offset="0%" stopColor="#d4aa66" stopOpacity="0" />
            <stop offset="50%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#ecc079" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={pagesGradientId} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0" />
            <stop offset="50%" stopColor="#bae6fd" stopOpacity="0.7" />
            <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
          </linearGradient>
        </defs>

        <g className="living-emblem-aura">
          <ellipse cx="500" cy="390" rx="145" ry="210" fill={`url(#${auraGradientId})`} filter={`url(#${auraGlowId})`} />
        </g>
        <g filter={`url(#${softGlowId})`}>
          <path className="living-emblem-orbit" d="M 285 410 C 248 300 310 160 450 112 C 555 76 680 120 730 225 C 768 305 735 410 705 450" stroke={`url(#${orbitGradientId})`} strokeDasharray="110 500" strokeLinecap="round" strokeWidth="3.5" />
        </g>
        <g>
          <path className="living-emblem-circuit-left" d="M 148 405 L 148 460 L 190 500 L 190 535" stroke={`url(#${circuitGradientId})`} strokeDasharray="32 120" strokeLinecap="round" strokeWidth="2.5" />
          <path className="living-emblem-circuit-right" d="M 852 405 L 852 460 L 810 500 L 810 535" stroke={`url(#${circuitGradientId})`} strokeDasharray="32 120" strokeLinecap="round" strokeWidth="2.5" />
          <circle cx="148" cy="405" r="4" fill="#38bdf8" opacity="0.85" filter={`url(#${softGlowId})`} />
          <circle cx="852" cy="405" r="4" fill="#38bdf8" opacity="0.85" filter={`url(#${softGlowId})`} />
        </g>
        <g className="living-emblem-polaris">
          <circle cx="500" cy="115" r="4.2" fill="#ffffff" filter={`url(#${softGlowId})`} />
          <circle cx="500" cy="115" r="11" fill="#fef08a" opacity="0.45" />
        </g>
        <path className="living-emblem-nib" d="M 500 780 L 500 665 L 500 520 L 535 340 L 585 240" stroke={`url(#${nibGradientId})`} strokeDasharray="50 220" strokeLinecap="round" strokeWidth="3.2" />
        <circle cx="500" cy="668" r="7.5" fill="#ffffff" opacity="0.9" filter={`url(#${softGlowId})`} />
        <circle cx="500" cy="668" r="14" fill="#ecc079" opacity="0.4" />
        <g className="living-emblem-pages">
          <path d="M 130 580 C 230 650 370 690 480 770" stroke={`url(#${pagesGradientId})`} strokeLinecap="round" strokeWidth="2.6" />
          <path d="M 870 580 C 770 650 630 690 520 770" stroke={`url(#${pagesGradientId})`} strokeLinecap="round" strokeWidth="2.6" />
        </g>
      </svg>
    </span>
  );
}
