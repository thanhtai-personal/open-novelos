import { useRef } from "react";
import { AuthModal } from "@/modules/auth/presentation/components/AuthModal";
import { IdeaToWorldPromise } from "@/modules/auth/presentation/components/IdeaToWorldPromise";
import { LandingHero } from "@/modules/auth/presentation/components/LandingHero";
import { LandingHeader } from "@/modules/auth/presentation/components/LandingHeader";
import { LandingOriginStory } from "@/modules/auth/presentation/components/LandingOriginStory";
import { useLandingParallax } from "@/modules/auth/presentation/hooks/useLandingParallax";
import { ProductStorySections } from "@/modules/auth/presentation/components/ProductStorySections";
import { useHomeAuth } from "@/modules/auth/presentation/hooks/useHomeAuth";
import { LandingClosingSections } from "@/modules/auth/presentation/components/LandingClosingSections";
import "@/modules/auth/presentation/pages/landing-stitch-fonts.css";
import "@/modules/auth/presentation/pages/landing.css";
import "@/modules/auth/presentation/pages/landing-advanced.css";
import "@/modules/auth/presentation/pages/landing-stitch.css";
import "@/modules/auth/presentation/pages/landing-core-promise.css";
import "@/modules/auth/presentation/pages/landing-origin-story.css";
import "@/modules/auth/presentation/pages/landing-outcomes.css";

export function LandingPage() {
  const auth = useHomeAuth();
  const authenticated = auth.view === "authenticated";
  const pageRef = useRef<HTMLElement>(null);
  useLandingParallax(pageRef);

  return (
    <main ref={pageRef} className="landing-page min-h-screen">
      <LandingHeader auth={auth} />
      <LandingHero auth={auth} authenticated={authenticated} />
      <IdeaToWorldPromise />
      <LandingOriginStory />

      <ProductStorySections />
      <LandingClosingSections auth={auth} authenticated={authenticated} />
      <AuthModal auth={auth} />
    </main>
  );
}
