import { BookOpen, Check, Sparkles } from "lucide-react";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function StoryWorkspaceMockup() {
  const { t } = useUiLanguage();

  return (
    <div className="xianxia-workspace" aria-label={t("Minh họa không gian làm việc NovelOS", "NovelOS workspace illustration")}>
      <aside className="xianxia-workspace__context">
        <div>
          <span className="xianxia-panel-label">{t("Vị trí cấu trúc", "Story hierarchy")}</span>
          <div className="xianxia-context-card">
            <strong>{t("Quyển 02 · Phần 14 · Cảnh 03", "Volume 02 · Section 14 · Scene 03")}</strong>
            <span>{t("Phân đoạn: Huyền Nguyên Phá Trận", "Scene: Breaking the Huyen Nguyen Formation")}</span>
            <small>{t("Mục tiêu: Đột phá trận nhãn · POV: Tiêu Huyền", "Goal: Break the formation eye · POV: Tieu Huyen")}</small>
          </div>
        </div>

        <div>
          <span className="xianxia-panel-label">{t("Nút ngữ cảnh đang nạp", "Injected context")}</span>
          <div className="xianxia-context-list">
            <ContextRow label={t("Địa danh: Bắc Hà Cổ Vực", "Location: Bac Ha Ancient Realm")} tag={t("Cấp 3", "Tier 3")} />
            <ContextRow label={t("Cảnh giới: Hư Vô Tối Thượng", "Realm: Supreme Void")} tag={t("Tuyệt Mật", "Secret")} tone="gold" />
            <ContextRow label={t("Pháp bảo: Huyền Ngưng Kiếm", "Artifact: Huyen Ngung Sword")} tag={t("Huyền Giai", "Mystic")} />
          </div>
        </div>

        <div className="xianxia-rule-alert">
          <BookOpen />
          <div>
            <strong>{t("Quy tắc thiết kế thế giới", "World rule")}</strong>
            <p>{t("Không có kết giới ngoại lai nào xuyên Cửu Trọng Phong Ấn mà không để lại dư chấn linh lực.", "No foreign barrier crosses the Ninefold Seal without leaving a spiritual trace.")}</p>
          </div>
        </div>

        <div className="xianxia-context-footer">
          <span>{t("Bản nháp thô v2", "Raw draft v2")}</span>
          <b>{t("Đã khóa Canon", "Canon locked")}</b>
        </div>
      </aside>

      <article className="xianxia-workspace__manuscript">
        <header>
          <span>{t("CHƯƠNG 28 · QUYỂN 2", "CHAPTER 28 · VOLUME 2")}</span>
          <h2>{t("Huyền Nguyên Tỏa Trận Chi Dạ", "The Night of the Huyen Nguyen Formation")}</h2>
          <small>{t("1.842 chữ · Nhịp kịch tính 78% · Logic 100%", "1,842 words · Tension 78% · Logic 100%")}</small>
        </header>

        <div className="xianxia-prose">
          <p>
            {t(
              "Gió rít qua khe đá Huyễn Thiết, mang theo khí lạnh thấu xương của phương Bắc. Dưới chân đỉnh Lạc Tam Sơn, mây mù cuồn cuộn tựa sóng biển vỗ vào vách đá ngàn trượng.",
              "Wind screamed through the Huyen Thiet pass, carrying the northern cold. Beneath Lac Tam Son, clouds rolled like a sea against a thousand-foot cliff.",
            )}
          </p>
          <p>
            {t(
              "Tiêu Huyền đặt tay lên phiến đá khắc cổ tự. Không có kết giới phản chấn, chỉ có một luồng linh lực lạnh buốt truyền dọc sống lưng.",
              "Tieu Huyen placed a hand on the ancient stone. No barrier struck back; only a thread of freezing spiritual force ran along his spine.",
            )}
          </p>
          <p>
            {t(
              "Cánh cửa rung chuyển, bụi đá nghìn năm rơi như tuyết. Hắn biết một khi đẩy cánh cửa này ra, cục diện ba đại hoàng triều sẽ vĩnh viễn đổi khác.",
              "The gate trembled and a thousand years of dust fell like snow. Once opened, he knew the balance of the three great dynasties would change forever.",
            )}
          </p>
        </div>
      </article>

      <aside className="xianxia-workspace__canon">
        <div className="xianxia-canon-head">
          <div>
            <span className="xianxia-panel-label">{t("Ngọc giản Canon", "Canon archive")}</span>
            <strong>865 {t("thực thể", "entities")}</strong>
          </div>
          <span className="xianxia-canon-state"><Check />VERIFIED</span>
        </div>

        <CanonCard title={t("Tiêu Huyền", "Tieu Huyen")} meta={t("Nhân vật · Kim Đan hậu kỳ", "Character · Late Golden Core")} />
        <CanonCard title={t("Lạc Tam Sơn", "Lac Tam Son")} meta={t("Địa danh · Cổ vực phương Bắc", "Location · Northern ancient realm")} />
        <CanonCard title={t("Huyền Ngưng Kiếm", "Huyen Ngung Sword")} meta={t("Pháp bảo · Huyền giai", "Artifact · Mystic tier")} />

        <div className="xianxia-ai-status">
          <Sparkles />
          <div>
            <strong>{t("AI · tùy chọn", "AI · optional")}</strong>
            <small>{t("Mất mạng không làm gián đoạn bản thảo", "Offline never blocks writing")}</small>
          </div>
        </div>
      </aside>
    </div>
  );
}

function ContextRow({ label, tag, tone = "jade" }: { label: string; tag: string; tone?: "jade" | "gold" }) {
  return (
    <div className="xianxia-context-row">
      <span>{label}</span>
      <b className={tone === "gold" ? "is-gold" : ""}>{tag}</b>
    </div>
  );
}

function CanonCard({ title, meta }: { title: string; meta: string }) {
  return (
    <div className="xianxia-canon-card">
      <strong>{title}</strong>
      <small>{meta}</small>
    </div>
  );
}
