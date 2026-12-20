import { useEffect, useState } from "react";
import { AI_PLATFORM_TERMS_VERSION, type AiCreditAccount, type AiCreditPackage, type AiCreditPayment, type AiExecutionMode, type AiPlatformStatus, type AiProvider } from "@/modules/ai-credits/domain/ai-credits.types";
import { aiCreditsService } from "@/modules/ai-credits/services/ai-credits.service";
import { analyticsClient } from "@/modules/analytics/services/analytics.service";

export function useAiCreditsPanel(projectId: string) {
  const [account, setAccount] = useState<AiCreditAccount | null>(null);
  const [packages, setPackages] = useState<AiCreditPackage[]>([]);
  const [platformStatus, setPlatformStatus] = useState<AiPlatformStatus>({ enabled: false, providers: [], termsVersion: AI_PLATFORM_TERMS_VERSION });
  const [payment, setPayment] = useState<AiCreditPayment | null>(null);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [provider, setProvider] = useState<AiProvider>("openai");
  const [mode, setMode] = useState<AiExecutionMode>("byok");
  const [model, setModel] = useState("gpt-4o-mini");
  const [apiKey, setApiKey] = useState("");
  const [endpoint, setEndpoint] = useState("");
  const [message, setMessage] = useState("");
  const [context, setContext] = useState("");
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([aiCreditsService.getPackages(), aiCreditsService.getAccount(), aiCreditsService.getPlatformStatus()])
      .then(([nextPackages, nextAccount, nextStatus]) => {
        if (!active) return;
        setPackages(nextPackages); setAccount(nextAccount); setPlatformStatus(nextStatus);
      })
      .catch((cause) => active && setError(errorText(cause)));
    return () => { active = false; };
  }, []);

  const reloadAccount = () => aiCreditsService.getAccount().then(setAccount).catch((cause) => setError(errorText(cause)));
  const acknowledgeTerms = async (checked: boolean) => {
    setTermsAccepted(checked);
    if (!checked || !platformStatus.enabled) return;
    setBusy("terms"); setError("");
    try { await aiCreditsService.acceptTerms(AI_PLATFORM_TERMS_VERSION); } catch (cause) { setTermsAccepted(false); setError(errorText(cause)); } finally { setBusy(""); }
  };
  const buy = async (packageId: string) => {
    if (!platformStatus.enabled) { setError("AI_PLATFORM_CREDITS_DISABLED"); return; }
    if (!termsAccepted) { setError("AI_PLATFORM_TERMS_REQUIRED"); return; }
    setBusy("buy"); setError("");
    try { setPayment(await aiCreditsService.createPayment(packageId)); } catch (cause) { setError(errorText(cause)); } finally { setBusy(""); }
  };
  const submitPayment = async () => {
    if (!payment) return;
    setBusy("submit"); setError("");
    try { setPayment(await aiCreditsService.submitPayment(payment.order_code)); } catch (cause) { setError(errorText(cause)); } finally { setBusy(""); }
  };
  const run = async () => {
    if (!message.trim() || (mode === "platform_credits" && (!platformStatus.enabled || !platformStatus.providers.includes(provider as "openai" | "anthropic")))) return;
    const trackedProvider = provider === "openai" ? "openai_api" : provider === "anthropic" ? "claude_api" : null;
    const startedAt = performance.now();
    setBusy("execute"); setError(""); setResult("");
    if (trackedProvider) analyticsClient.track("ai_task_started", { projectId, properties: { provider: trackedProvider, model, task_type: "brainstorm" } });
    try {
      const response = await aiCreditsService.execute({ apiKey: apiKey || undefined, context: context || undefined, endpoint: provider === "openai_compatible" ? endpoint || undefined : undefined, message, mode, model, platformTermsAccepted: termsAccepted, projectId, provider, requestId: crypto.randomUUID() });
      if (trackedProvider) analyticsClient.track("ai_task_completed", { projectId, properties: { provider: trackedProvider, model, task_type: "brainstorm", duration_ms: Math.round(performance.now() - startedAt) } });
      setResult(response.content);
      if (response.debitCredits) await reloadAccount();
    } catch (cause) {
      if (trackedProvider) analyticsClient.track("ai_task_failed", { projectId, properties: { provider: trackedProvider, model, task_type: "brainstorm", duration_ms: Math.round(performance.now() - startedAt), failure_category: "provider_error", recoverable: true } });
      setError(errorText(cause));
    } finally { setBusy(""); }
  };
  return { account, packages, platformStatus, payment, termsAccepted, provider, setProvider, mode, setMode, model, setModel, apiKey, setApiKey, endpoint, setEndpoint, message, setMessage, context, setContext, result, busy, error, acknowledgeTerms, buy, submitPayment, run };
}

function errorText(cause: unknown) { return cause instanceof Error ? cause.message : "AI_REQUEST_FAILED"; }
