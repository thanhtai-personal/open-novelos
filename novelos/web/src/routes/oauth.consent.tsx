import { createFileRoute } from "@tanstack/react-router";
import { OAuthConsentPage } from "@/modules/auth/presentation/pages/OAuthConsentPage";

export const Route = createFileRoute("/oauth/consent")({
  component: OAuthConsentPage,
});
