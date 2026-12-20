import { useUiLanguage } from "@/shared/i18n/ui-language";

export function KataStudioProductAttribution() {
  const { t } = useUiLanguage();

  return (
    <div className="novelos-product-attribution">
      <span className="novelos-product-attribution__mark" aria-hidden="true" />
      <div className="novelos-product-attribution__content">
        <span className="novelos-product-attribution__label">
          {t("NovelOS là một sản phẩm của", "NovelOS is a product of")}
        </span>
        <span className="novelos-product-attribution__separator" aria-hidden="true">
          ·
        </span>
        <strong className="novelos-product-attribution__brand">
          {t("KATA Studio", "KATA Studio")}
        </strong>
      </div>
      <span
        className="novelos-product-attribution__mark novelos-product-attribution__mark--right"
        aria-hidden="true"
      />
    </div>
  );
}
