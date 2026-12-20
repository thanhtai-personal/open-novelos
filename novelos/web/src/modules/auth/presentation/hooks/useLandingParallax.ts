import { useEffect, type RefObject } from "react";
import { calculateLandingParallaxOffset } from "@/modules/auth/domain/landing-parallax.mjs";

export function useLandingParallax(rootRef: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const images = Array.from(
      root.querySelectorAll<HTMLElement>("[data-landing-parallax]"),
    );
    const motionPreference = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    );
    let animationFrame = 0;

    const update = () => {
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
      animationFrame = window.requestAnimationFrame(() => {
        animationFrame = 0;
        const viewportHeight = window.innerHeight;

        images.forEach((image) => {
          if (motionPreference.matches) {
            image.style.setProperty("--landing-parallax-y", "0px");
            return;
          }

          const section = image.closest<HTMLElement>("section") ?? image;
          const { top, bottom } = section.getBoundingClientRect();
          const offset =
            bottom <= 0 || top >= viewportHeight
              ? 0
              : calculateLandingParallaxOffset(top);
          image.style.setProperty("--landing-parallax-y", `${offset}px`);
        });
      });
    };

    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update, { passive: true });
    motionPreference.addEventListener("change", update);

    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
      motionPreference.removeEventListener("change", update);
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
      images.forEach((image) =>
        image.style.removeProperty("--landing-parallax-y"),
      );
    };
  }, [rootRef]);
}
