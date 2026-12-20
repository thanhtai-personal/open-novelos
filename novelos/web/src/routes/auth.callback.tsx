import { createFileRoute } from "@tanstack/react-router";
import { OAuthCallbackPage } from "@/modules/auth/presentation/pages/OAuthCallbackPage";

export const Route = createFileRoute("/auth/callback")({ component: OAuthCallbackPage });
