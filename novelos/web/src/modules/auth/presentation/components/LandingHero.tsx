import { LANDING_STITCH_ASSETS } from "@/modules/auth/presentation/components/landing-assets";
import type { HomeAuthController } from "@/modules/auth/presentation/hooks/useHomeAuth";
import { OfficeCanvas } from "@/modules/creative-office/presentation/OfficeCanvas";
import { useUiLanguage } from "@/shared/i18n/ui-language";

export function LandingHero({
  auth,
  authenticated,
}: {
  auth: HomeAuthController;
  authenticated: boolean;
}) {
  const { t } = useUiLanguage();
  return (
    <section className="landing-hero landing-stitch-hero" id="top">
      <div className="landing-hero__art" aria-hidden="true">
        <img
          src={LANDING_STITCH_ASSETS.stitchHero}
          alt=""
          width="512"
          height="286"
          loading="eager"
          decoding="async"
          fetchPriority="high"
          data-landing-parallax
        />
        <div className="landing-hero__veil" />
        <div className="landing-stitch-grid" />
        <div className="landing-stitch-glow landing-stitch-glow--amber" />
        <div className="landing-stitch-glow landing-stitch-glow--jade" />
      </div>

      <div className="landing-hero__content">
        <div className="landing-stitch-hero__copy">
          <div className="landing-stitch-eyebrow">
            <span />
            {t(
              "NOVELOS · TỪ Ý TƯỞNG ĐẾN THẾ GIỚI TRUYỆN",
              "NOVELOS · IDEA TO LIVING STORY WORLD",
            )}
          </div>
          <h1>
            {t("Bắt đầu với một ý tưởng.", "Give NovelOS an idea.")}
            <br />
            <em>{t("Cùng dựng nên cả một thế giới.", "Together, we build its world.")}</em>
          </h1>
          <p className="landing-stitch-hero__lead">
            {t(
              "Từ hạt giống ấy, NovelOS cùng bạn dựng nên một thế giới đủ sâu để trở thành cuốn tiểu thuyết chỉ bạn mới có thể viết.",
              "NovelOS develops that seed into a world deep enough to become the novel only you can write.",
            )}
          </p>
          <p className="landing-stitch-hero__description">
            {t(
              "NovelOS dành cho tác giả muốn theo đuổi truyện dài mà không đánh mất tính nhất quán của thế giới, hành trình nhân vật hay giọng kể riêng.",
              "For authors who want to write long-form fiction without losing their world's logic, their characters' journeys, or their own voice.",
            )}
          </p>

          <div className="landing-hero__actions landing-stitch-hero__actions">
            <button
              type="button"
              className="landing-button landing-button--hero"
              onClick={
                authenticated ? auth.actions.openProjects : auth.actions.openSignIn
              }
            >
              {authenticated
                ? t("Mở NovelOS", "Open NovelOS")
                : t("Bắt đầu từ một ý tưởng", "Start with an idea")}
            </button>
            <a className="landing-button landing-button--quiet" href="#idea-to-world">
              {t("Xem ý tưởng hóa thành thế giới", "See an idea become a world")}
            </a>
          </div>

          <div className="landing-stitch-hero__proof">
            <span>❖ {t("Khởi đầu từ ý tưởng", "Idea-first")}</span>
            <i>✦</i>
            <span>❖ {t("Thế giới truyện sống", "Living Story World")}</span>
            <i>✦</i>
            <span>❖ {t("Tác phẩm thuộc về tác giả", "Author-owned Novel")}</span>
          </div>
        </div>
      </div>

      {/* The Creative Office Simulator: fullwidth, directly under the hero
          copy. The landing variant is an ambient advertising showcase
          that runs entirely in the browser: random requests keep the
          office alive and the author gate resolves itself — no demo
          banner, no step list, no manual controls. The section name
          hangs inside the canvas as a signboard (see OfficeCanvas), so
          there is no heading block above the frame. */}
      <div className="landing-stitch-office">
        <OfficeCanvas variant="landing" />
        <div className="landing-stitch-office__legend">
          <span>❖ {t("10 phòng ban · đại sảnh · 4 khối", "10 departments · great hall · 4 blocks")}</span>
          <i>✦</i>
          <span>❖ {t("1 người đưa yêu cầu = 1 lượt việc", "1 requester = 1 work pass")}</span>
          <i>✦</i>
          <span>❖ {t("Chạy hoàn toàn trên trình duyệt", "Runs entirely in the browser")}</span>
        </div>
      </div>
    </section>
  );
}
