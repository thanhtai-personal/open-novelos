import {
  ArrowDown,
  ArrowUp,
  Check,
  Circle,
  ListTree,
  Lock,
  Plus,
  Save,
  Sparkles,
  Trash2,
  Unlock,
} from "lucide-react";
import type { AuthorScene, AuthorSceneBeat } from "@/modules/authoring/domain/authoring.types";
import { ActionButton } from "@/shared/presentation/ActionButton";
import { LoadingView } from "@/shared/presentation/LoadingView";
import type { ScenePlanEditor } from "@/modules/authoring/presentation/hooks/useScenePlanEditor";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { GptFallbackPrompt } from "@/modules/studio/presentation/components/GptFallbackPrompt";

const BEAT_TYPES: Array<{ value: AuthorSceneBeat["type"]; vi: string; en: string }> = [
  { value: "action", vi: "Hành động", en: "Action" },
  { value: "reaction", vi: "Phản ứng", en: "Reaction" },
  { value: "dialogue", vi: "Đối thoại", en: "Dialogue" },
  { value: "revelation", vi: "Phát hiện", en: "Revelation" },
  { value: "decision", vi: "Quyết định", en: "Decision" },
  { value: "reversal", vi: "Đảo chiều", en: "Reversal" },
  { value: "escalation", vi: "Leo thang", en: "Escalation" },
];

function statusLabel(status: AuthorSceneBeat["status"], t: (vi: string, en: string) => string) {
  if (status === "satisfied") return t("Đã viết", "Written");
  if (status === "partial") return t("Đã viết một phần", "Partial");
  if (status === "deviated") return t("Lệch kế hoạch", "Off plan");
  return t("Chưa viết", "Not written");
}

function nextBeatStatus(status: AuthorSceneBeat["status"]): AuthorSceneBeat["status"] {
  if (status === "planned") return "partial";
  if (status === "partial") return "satisfied";
  if (status === "satisfied") return "deviated";
  return "planned";
}

function Field({
  value,
  placeholder,
  onChange,
}: {
  value: string;
  placeholder: string;
  onChange: (value: string) => void;
}) {
  return (
    <input
      value={value}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
      className="min-w-0 rounded-md border border-slate-800 bg-slate-950/70 px-2.5 py-2 text-xs text-slate-200 outline-none placeholder:text-slate-700 focus:border-indigo-400/45"
    />
  );
}

function BeatRow({
  scene,
  beat,
  isCurrent,
  editor,
}: {
  scene: AuthorScene;
  beat: AuthorSceneBeat;
  isCurrent: boolean;
  editor: ScenePlanEditor;
}) {
  const { t } = useUiLanguage();

  return (
    <div className={`grid gap-2 border-b border-l-2 p-2.5 ${isCurrent ? "border-b-slate-800 border-l-indigo-300 bg-indigo-400/5" : beat.status === "satisfied" ? "border-b-slate-800 border-l-emerald-300/50 bg-emerald-400/[.025]" : "border-b-slate-800 border-l-transparent"}`}>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          aria-label={t("Đổi trạng thái nhịp", "Change beat status")}
          onClick={() => editor.updateBeat(scene.id, beat.id, { status: nextBeatStatus(beat.status) })}
          className={`grid h-7 w-7 shrink-0 place-items-center rounded-md border ${beat.status === "satisfied" ? "border-emerald-400/25 text-emerald-300" : beat.status === "partial" ? "border-amber-300/25 text-amber-200" : beat.status === "deviated" ? "border-red-400/25 text-red-300" : "border-slate-700 text-slate-500"}`}
        >
          {beat.status === "satisfied" ? <Check className="h-3.5 w-3.5" /> : <Circle className="h-3.5 w-3.5" />}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-semibold text-slate-500">{beat.id}</span>
            {isCurrent && <span className="text-[10px] font-semibold uppercase tracking-wide text-indigo-200">{t("vị trí hiện tại", "cursor")}</span>}
            <span className="ml-auto text-[10px] text-slate-600">{statusLabel(beat.status, t)}</span>
          </div>
        </div>
        <button type="button" aria-label={beat.locked ? t("Mở khóa nhịp", "Unlock beat") : t("Khóa nhịp", "Lock beat")} onClick={() => editor.updateBeat(scene.id, beat.id, { locked: !beat.locked })} className="grid h-7 w-7 place-items-center rounded-md text-slate-500 hover:bg-slate-800 hover:text-slate-200">
          {beat.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
        </button>
      </div>

      <select
        value={beat.type}
        onChange={(event) => editor.updateBeat(scene.id, beat.id, { type: event.target.value as AuthorSceneBeat["type"] })}
        className="rounded-md border border-slate-800 bg-slate-950/70 px-2 py-1.5 text-[11px] text-slate-300 outline-none"
      >
        {BEAT_TYPES.map((row) => <option key={row.value} value={row.value}>{t(row.vi, row.en)}</option>)}
      </select>

      <textarea
        value={beat.intent}
        rows={2}
        placeholder={t("Điều gì phải xảy ra trong nhịp này?", "What must happen in this beat?")}
        onChange={(event) => editor.updateBeat(scene.id, beat.id, { intent: event.target.value })}
        className="resize-y rounded-md border border-slate-800 bg-slate-950/70 px-2.5 py-2 text-xs leading-5 text-slate-200 outline-none placeholder:text-slate-700 focus:border-indigo-400/45"
      />
      <input
        value={beat.outcome}
        placeholder={t("Trạng thái / kết quả sau nhịp", "State / outcome after this beat")}
        onChange={(event) => editor.updateBeat(scene.id, beat.id, { outcome: event.target.value })}
        className="rounded-md border border-slate-800 bg-slate-950/70 px-2.5 py-2 text-[11px] text-slate-300 outline-none placeholder:text-slate-700 focus:border-indigo-400/45"
      />

      <div className="flex justify-end gap-1">
        <button type="button" aria-label={t("Đưa nhịp lên", "Move beat up")} onClick={() => editor.moveBeat(scene.id, beat.id, -1)} className="grid h-7 w-7 place-items-center rounded-md text-slate-600 hover:bg-slate-800 hover:text-slate-200"><ArrowUp className="h-3.5 w-3.5" /></button>
        <button type="button" aria-label={t("Đưa nhịp xuống", "Move beat down")} onClick={() => editor.moveBeat(scene.id, beat.id, 1)} className="grid h-7 w-7 place-items-center rounded-md text-slate-600 hover:bg-slate-800 hover:text-slate-200"><ArrowDown className="h-3.5 w-3.5" /></button>
        <button type="button" aria-label={t("Xóa nhịp", "Delete beat")} onClick={() => editor.removeBeat(scene.id, beat.id)} className="grid h-7 w-7 place-items-center rounded-md text-slate-600 hover:bg-red-400/10 hover:text-red-300"><Trash2 className="h-3.5 w-3.5" /></button>
      </div>
    </div>
  );
}

export function SceneBeatPanel({
  editor,
  onGenerateAi,
  fallbackPrompt = "",
  onCloseFallbackPrompt,
}: {
  editor: ScenePlanEditor;
  onGenerateAi?: () => void | Promise<unknown>;
  fallbackPrompt?: string;
  onCloseFallbackPrompt?: () => void;
}) {
  const { t } = useUiLanguage();

  if (editor.pending) {
    return <LoadingView size={88} className="xianxia-panel min-h-56 p-4" message={t("Đang nạp kế hoạch cảnh…", "Loading scene plan…")} />;
  }
  if (!editor.plan) {
    return <aside className="xianxia-panel p-4 text-xs text-red-300">{t("Không mở được kế hoạch cảnh.", "Unable to open scene plan.")}</aside>;
  }

  return (
    <aside className="min-w-0 overflow-hidden">
      <div className="border-b border-slate-800/80 px-3 py-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-100"><ListTree className="h-4 w-4 shrink-0 text-indigo-300" /> {t("Cảnh / Nhịp", "Scene / Beat")}</div>
          <div className="mt-1 text-[11px] leading-4 text-slate-500">{t("Cảnh là một đơn vị truyện; tệp chính văn chỉ là từng đoạn văn bản đầu ra.", "A scene is a story unit; a prose file is only an output chunk.")}</div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          {onGenerateAi && (
            <ActionButton
              size="sm"
              variant="ai"
              loading={editor.generating}
              onClick={() => {
                if (typeof window !== "undefined" && !window.confirm(t("AI sẽ cấu trúc lại toàn bộ kế hoạch Cảnh/Nhịp của chương này. Tiếp tục?", "AI will restructure the entire Scene/Beat plan for this chapter. Continue?"))) return;
                void onGenerateAi();
              }}
              icon={<Sparkles className="h-3.5 w-3.5" />}
            >
              {t("AI chia cảnh", "AI split scenes")}
            </ActionButton>
          )}
          <ActionButton size="sm" variant={editor.dirty ? "primary" : "ghost"} loading={editor.saving} disabled={!editor.dirty} onClick={() => void editor.saveNow()} icon={<Save className="h-3.5 w-3.5" />}>{t("Lưu", "Save")}</ActionButton>
        </div>
      </div>

      {editor.error && <div className="border-b border-red-400/15 bg-red-400/5 px-3 py-2 text-[11px] text-red-200">{editor.error}</div>}
      {editor.saveNotice && <div className="border-b border-emerald-400/15 bg-emerald-400/5 px-3 py-2 text-[11px] text-emerald-100">{editor.saveNotice}</div>}
      {fallbackPrompt && onCloseFallbackPrompt && <div className="border-b border-amber-400/15 p-3"><GptFallbackPrompt prompt={fallbackPrompt} onClose={onCloseFallbackPrompt} /></div>}

      <div className="grid max-h-[calc(100dvh-9rem)] gap-3 overflow-auto p-3">
        {editor.plan.scenes.map((scene) => {
          const isCurrentScene = editor.current.sceneId === scene.id;
          return (
            <section key={scene.id} className={`grid gap-2.5 border-y p-3 ${isCurrentScene ? "border-indigo-400/35 bg-indigo-400/[.035]" : "border-slate-800 bg-slate-950/20"}`}>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-indigo-300">{scene.id}</span>
                {isCurrentScene && <span className="text-[10px] uppercase tracking-wide text-indigo-200">{t("đang viết", "writing")}</span>}
                <div className="ml-auto flex gap-1">
                  <button type="button" aria-label={t("Đưa cảnh lên", "Move scene up")} onClick={() => editor.moveScene(scene.id, -1)} className="grid h-7 w-7 place-items-center rounded-md text-slate-600 hover:bg-slate-800 hover:text-slate-200"><ArrowUp className="h-3.5 w-3.5" /></button>
                  <button type="button" aria-label={t("Đưa cảnh xuống", "Move scene down")} onClick={() => editor.moveScene(scene.id, 1)} className="grid h-7 w-7 place-items-center rounded-md text-slate-600 hover:bg-slate-800 hover:text-slate-200"><ArrowDown className="h-3.5 w-3.5" /></button>
                  <button type="button" aria-label={t("Xóa cảnh", "Delete scene")} disabled={editor.plan!.scenes.length <= 1} onClick={() => editor.removeScene(scene.id)} className="grid h-7 w-7 place-items-center rounded-md text-slate-600 hover:bg-red-400/10 hover:text-red-300 disabled:opacity-30"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              </div>

              <Field value={scene.title} placeholder={t("Tên cảnh", "Scene title")} onChange={(title) => editor.updateScene(scene.id, { title })} />
              <div className="grid grid-cols-2 gap-2">
                <Field value={scene.pov} placeholder="POV" onChange={(pov) => editor.updateScene(scene.id, { pov })} />
                <Field value={scene.location} placeholder={t("Địa điểm", "Location")} onChange={(location) => editor.updateScene(scene.id, { location })} />
              </div>
              <textarea
                value={scene.purpose}
                rows={2}
                placeholder={t("Mục đích kịch tính của cảnh", "Dramatic purpose of the scene")}
                onChange={(event) => editor.updateScene(scene.id, { purpose: event.target.value })}
                className="resize-y rounded-md border border-slate-800 bg-slate-950/70 px-2.5 py-2 text-xs leading-5 text-slate-300 outline-none placeholder:text-slate-700 focus:border-indigo-400/45"
              />
              <div className="grid grid-cols-2 gap-2">
                <Field value={scene.characterDesire} placeholder={t("Nhân vật muốn gì?", "What does the character want?")} onChange={(characterDesire) => editor.updateScene(scene.id, { characterDesire })} />
                <Field value={scene.resistance} placeholder={t("Lực cản", "Resistance")} onChange={(resistance) => editor.updateScene(scene.id, { resistance })} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Field value={scene.turn} placeholder={t("Bước ngoặt", "Turn")} onChange={(turn) => editor.updateScene(scene.id, { turn })} />
                <Field value={scene.exitState} placeholder={t("Trạng thái kết cảnh", "Exit state")} onChange={(exitState) => editor.updateScene(scene.id, { exitState })} />
              </div>

              <div className="grid gap-2">
                {scene.beats.map((beat) => (
                  <BeatRow
                    key={beat.id}
                    scene={scene}
                    beat={beat}
                    isCurrent={editor.current.sceneId === scene.id && editor.current.beatId === beat.id}
                    editor={editor}
                  />
                ))}
              </div>

              <ActionButton size="sm" variant="ghost" onClick={() => editor.addBeat(scene.id)} icon={<Plus className="h-3.5 w-3.5" />}>{t("Thêm nhịp", "Add beat")}</ActionButton>
            </section>
          );
        })}
        <ActionButton variant="secondary" onClick={editor.addScene} icon={<Plus className="h-4 w-4" />}>{t("Thêm cảnh", "Add scene")}</ActionButton>
      </div>
    </aside>
  );
}
