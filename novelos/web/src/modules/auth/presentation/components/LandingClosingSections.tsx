import { useUiLanguage } from "@/shared/i18n/ui-language";
import type { HomeAuthController } from "@/modules/auth/presentation/hooks/useHomeAuth";
import novelOsMark from "@/assets/brand/novelos-mark-128.png";

export function LandingClosingSections({
  auth,
  authenticated,
}: {
  auth: HomeAuthController;
  authenticated: boolean;
}) {
  const { t, translate } = useUiLanguage();
  return (
    <>
      <section
        className="landing-final-cta landing-stitch-final"
        id="get-started"
      >
        <div className="landing-final-cta__content">
          <span className="landing-index">
            {t("TỪ HẠT GIỐNG ĐẾN TIỂU THUYẾT", "FROM SEED TO NOVEL")}
          </span>
          <h2>
            {t("Ý tưởng của bạn", "Your idea")}
            <br />
            <em>{t("xứng đáng có cả một thế giới.", "deserves an entire world.")}</em>
          </h2>
          <p>
            {t(
              "NovelOS cùng bạn bồi đắp một ý tưởng thành thế giới đủ sâu để theo đuổi qua nhiều năm — và dù trở lại bao nhiêu lần, bạn vẫn nhận ra đó là câu chuyện của mình.",
              "NovelOS helps an idea become a world deep enough to write for years, return to many times, and still recognize as your own.",
            )}
          </p>
          <div className="landing-final-cta__actions">
            <button
              type="button"
              className="landing-button landing-button--hero"
              onClick={
                authenticated
                  ? auth.actions.openProjects
                  : auth.actions.openSignIn
              }
            >
              {authenticated
                ? t("Mở NovelOS", "Open NovelOS")
                : t("Bắt đầu từ một ý tưởng", "Start with an idea")}
            </button>
            <a
              href="#origin-story"
              className="landing-button landing-button--quiet"
            >
              {t("Đọc câu chuyện ra đời của NovelOS", "Read the NovelOS story")}
            </a>
          </div>
          <small className="landing-stitch-final__note">
            {t(
              "Dành cho tác giả của những câu chuyện dài hơi",
              "For authors of stories built to last",
            )}
          </small>
        </div>
      </section>

      <footer className="landing-footer">
        <div className="landing-footer__top">
          <div className="landing-footer__brand-block">
            <span className="landing-footer__brand">
              <img
                src={novelOsMark}
                alt=""
                width="128"
                height="128"
                loading="lazy"
                decoding="async"
              />
              <b>NovelOS</b>
              <i>·</i>
              <em>
                {t(
                  "Từ một ý tưởng đến một thế giới sống",
                  "From one idea to a living world",
                )}
              </em>
            </span>
            <p className="landing-footer__tagline">
              {t(
                "Nơi tác giả bồi đắp một ý tưởng thành thế giới đủ sâu để theo đuổi qua nhiều năm — và vẫn nhận ra đó là câu chuyện của mình.",
                "Where authors grow an idea into a world deep enough to write for years — and still recognize it as their own story.",
              )}
            </p>
          </div>
          <div className="landing-footer__nav-groups">
            <nav aria-label={t("Sản phẩm", "Product")}>
              <h3>{t("Sản phẩm", "Product")}</h3>
              <a href="#idea-to-world">{t("NovelOS là gì", "What NovelOS is")}</a>
              <a href="#world-model">{t("Giá trị cho tác giả", "Author outcomes")}</a>
              <a href="#sovereignty">{t("Quyền tác giả", "Author control")}</a>
              <a href="#novelos-gpt-plugin">NovelOS GPT Plugin</a>
            </nav>
            <nav aria-label={t("Câu chuyện", "Story")}>
              <h3>{t("Câu chuyện", "Story")}</h3>
              <a href="#origin-story">{t("Câu chuyện hình thành", "Our origin")}</a>
              <a href="#migration-reconstruction">
                {t("Tác phẩm đã bắt đầu", "Existing work")}
              </a>
              <a href="#media-platform">{t("Tầm nhìn đa phương tiện", "Media platform vision")}</a>
            </nav>
          </div>
        </div>
        <div className="landing-footer__meta">
          <span>
            © {new Date().getFullYear()} NovelOS ·{" "}
            {translate("landing.authorAuthority")}
          </span>
          <span className="landing-footer__links">
            <span>
              {t(
                "● THẾ GIỚI TRUYỆN THUỘC VỀ TÁC GIẢ",
                "● AUTHOR-OWNED STORY WORLDS",
              )}
            </span>
            <i>/</i>
            <span>
              {t("Một ý tưởng · Nhiều tương lai", "One idea · Many futures")}
            </span>
          </span>
        </div>
      </footer>
    </>
  );
}
