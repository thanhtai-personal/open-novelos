import { useState } from "react";
import type { CreateSkillSynthesisRunInput } from "@/modules/admin-skills/domain/correction-learning.types";

export function useSkillSynthesisRunForm(
  selectedCount: number,
  onCreate: (input: Omit<CreateSkillSynthesisRunInput, "experienceIds">) => void,
) {
  const [provider, setProvider] = useState<CreateSkillSynthesisRunInput["provider"]>("openai");
  const [mode, setMode] = useState<CreateSkillSynthesisRunInput["mode"]>("byok");
  const [model, setModel] = useState("gpt-5-mini");
  const [apiKey, setApiKey] = useState("");
  const [endpoint, setEndpoint] = useState("");
  const [billingProjectId, setBillingProjectId] = useState("");
  const [approvalPolicy, setApprovalPolicy] = useState<CreateSkillSynthesisRunInput["approvalPolicy"]>("MANUAL");
  const [accepted, setAccepted] = useState(false);
  const canRun = selectedCount > 0
    && Boolean(model.trim())
    && (mode === "platform_credits" ? Boolean(billingProjectId && accepted) : Boolean(apiKey.trim()))
    && (provider !== "openai_compatible" || endpoint.startsWith("https://"));

  function submit() {
    onCreate({
      approvalPolicy,
      provider,
      mode,
      model: model.trim(),
      platformTermsAccepted: mode === "platform_credits" ? accepted : false,
      ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
      ...(provider === "openai_compatible" && endpoint.trim() ? { endpoint: endpoint.trim() } : {}),
      ...(mode === "platform_credits" && billingProjectId.trim() ? { billingProjectId: billingProjectId.trim() } : {}),
    });
  }

  return {
    provider, setProvider, mode, setMode, model, setModel, apiKey, setApiKey,
    endpoint, setEndpoint, billingProjectId, setBillingProjectId,
    approvalPolicy, setApprovalPolicy, accepted, setAccepted, canRun, submit,
  };
}
