import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { OPTIMAL_AI_ROUTING, type AiRoutingMap } from "@/modules/studio/domain/ai-routing";
import { aiRoutingQuery, aiRoutingQueryKeys } from "@/modules/studio/queries/ai-routing.queries";
import { aiRoutingService } from "@/modules/studio/services/ai-routing.service";
import { syncLocalSaveToCloud, localSaveOutcomeMessage } from "@/modules/workspace-sync/services/local-save-cloud-sync.service";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function useAiTaskRoutingSettings(projectId: string, onSaved?: (next: { baseUrl: string; routes: AiRoutingMap }) => void | Promise<void>, remoteProjectId?: string | null) {
  const queryClient = useQueryClient();
  const { t } = useUiLanguage();
  const query = useQuery(aiRoutingQuery(projectId));
  const [baseUrl, setBaseUrl] = useState("http://127.0.0.1:11434");
  const [routes, setRoutes] = useState<AiRoutingMap>(OPTIMAL_AI_ROUTING);
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState<"save" | "scan" | null>(null);

  useEffect(() => {
    if (!query.data) return;
    setBaseUrl(query.data.baseUrl);
    setRoutes(query.data.routes);
  }, [query.dataUpdatedAt]);

  const installedSet = useMemo(() => new Set(query.data?.installedModels ?? []), [query.data?.installedModels]);

  async function scan() {
    setBusy("scan");
    setNotice("");
    try {
      const result = await query.refetch();
      const next = result.data;
      if (next) setNotice(next.online ? `Ollama online · thấy ${next.installedModels.length} model.` : `Ollama chưa sẵn sàng: ${next.error ?? "không rõ lỗi"}`);
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : "Không đọc được AI routing.");
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    setBusy("save");
    setNotice("");
    try {
      const next = await aiRoutingService.save(projectId, baseUrl, routes);
      const cloudOutcome = await syncLocalSaveToCloud(
        remoteProjectId,
        [".novelos/config/novel-os.json"],
      );
      queryClient.setQueryData(aiRoutingQueryKeys.settings(projectId), next);
      setRoutes(next.routes);
      setNotice(`${t("Đã lưu model/context riêng cho từng tác vụ.", "Saved per-task model/context settings.")} ${localSaveOutcomeMessage(cloudOutcome, t)}`);
      await onSaved?.({ baseUrl: next.baseUrl, routes: next.routes });
    } catch (caught) {
      setNotice(caught instanceof Error ? `Lưu Local thất bại: ${caught.message}` : "Lưu Local thất bại: không ghi được AI routing.");
    } finally {
      setBusy(null);
    }
  }

  function restoreOptimal() {
    setRoutes(OPTIMAL_AI_ROUTING);
    setNotice("Đã nạp bộ phối hợp tối ưu; bấm Lưu routing để áp dụng.");
  }

  return {
    query,
    baseUrl,
    setBaseUrl,
    routes,
    setRoutes,
    installedSet,
    online: query.data?.online ?? false,
    notice,
    busy,
    scan,
    save,
    restoreOptimal,
  };
}
