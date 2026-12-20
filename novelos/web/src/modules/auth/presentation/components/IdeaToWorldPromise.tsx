import {
  BookOpenText,
  Crown,
  Globe2,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { useUiLanguage } from "@/shared/i18n/ui-language";

type PromiseStage = {
  index: string;
  icon: LucideIcon;
  label: readonly [vietnamese: string, english: string];
  title: readonly [vietnamese: string, english: string];
  description: readonly [vietnamese: string, english: string];
  detail: readonly [vietnamese: string, english: string];
};

const PROMISE_STAGES: PromiseStage[] = [
  {
    index: "01",
    icon: Globe2,
    label: ["Thế giới sống", "Living world"],
    title: ["Một thế giới đủ sức lớn lên", "A world that can grow"],
    description: [
      "Từ một ý tưởng, câu chuyện có thể lớn dần về quy mô và chiều sâu mà vẫn giữ được bản sắc.",
      "The first idea has room to become a deep, long-form story without losing its identity.",
    ],
    detail: ["NHẤT QUÁN · RỘNG MỞ · SỐNG ĐỘNG", "COHERENT · EXPANSIVE · ALIVE"],
  },
  {
    index: "02",
    icon: UsersRound,
    label: ["Nhân vật", "Characters"],
    title: ["Hành trình nhân vật không bị đứt đoạn", "Characters keep a continuous journey"],
    description: [
      "Nhân vật có thể đổi thay mà vẫn mang theo quá khứ, động cơ và bản sắc của mình.",
      "People in the story can change while preserving their history, motivation, and identity.",
    ],
    detail: ["QUÁ KHỨ · TRƯỞNG THÀNH · BẢN SẮC", "HISTORY · GROWTH · IDENTITY"],
  },
  {
    index: "03",
    icon: BookOpenText,
    label: ["Truyện dài", "Long-form story"],
    title: ["Viết đường dài mà không lạc hướng", "Go farther without losing the way"],
    description: [
      "Dù tạm dừng hay đã đi qua hàng trăm chương, bạn vẫn biết câu chuyện của mình đang hướng về đâu.",
      "Even after hundreds of chapters or a long pause, you can still see where your story is going.",
    ],
    detail: ["PHƯƠNG HƯỚNG · LIỀN MẠCH · TIẾP NỐI", "CLARITY · CONTINUITY · MOMENTUM"],
  },
  {
    index: "04",
    icon: Crown,
    label: ["Quyền tác giả", "Author control"],
    title: ["Tiểu thuyết vẫn thuộc về bạn", "The novel remains yours"],
    description: [
      "NovelOS gìn giữ một không gian sáng tác nơi giọng kể và mọi quyết định cuối cùng luôn thuộc về tác giả.",
      "NovelOS protects a creative space where the voice and every final decision belong to the author.",
    ],
    detail: ["GIỌNG VĂN · THẾ GIỚI · TÁC PHẨM CỦA BẠN", "YOUR VOICE · YOUR WORLD · YOUR NOVEL"],
  },
];

export function IdeaToWorldPromise() {
  const { t } = useUiLanguage();

  return (
    <section
      id="idea-to-world"
      className="landing-idea-promise"
      aria-labelledby="idea-to-world-title"
    >
      <div className="landing-idea-promise__container">
        <header className="landing-idea-promise__heading">
          <span>01 · {t("NOVELOS LÀ GÌ", "WHAT NOVELOS IS")}</span>
          <h2
            id="idea-to-world-title"
            aria-label={t(
              "Nơi thế giới trong tiểu thuyết sống và lớn lên.",
              "A home for the world behind your novel.",
            )}
          >
            {t("Nơi thế giới trong tiểu thuyết", "A home for the world")}
            <br />
            <em>{t("sống và lớn lên.", "behind your novel.")}</em>
          </h2>
          <p>
            {t(
              "NovelOS quy tụ và gìn giữ những gì làm nên bản sắc câu chuyện, để bạn có thể theo đuổi truyện dài mà không phải ôm cả thế giới trong đầu.",
              "NovelOS keeps the things that define your story together, so you can write long-form fiction without carrying the entire world in your head.",
            )}
          </p>
        </header>

        <div
          className="landing-idea-promise__flow"
          aria-label={t("Hành trình từ ý tưởng đến tiểu thuyết", "Journey from idea to novel")}
        >
          {PROMISE_STAGES.map((stage, stageIndex) => {
            const copy = {
              label: t(...stage.label),
              title: t(...stage.title),
              description: t(...stage.description),
              detail: t(...stage.detail),
            };
            const Icon = stage.icon;
            return (
              <div className="landing-idea-promise__step-wrap" key={stage.index}>
                <article
                  className="landing-idea-promise__step"
                  data-final={stageIndex === PROMISE_STAGES.length - 1 ? "true" : undefined}
                >
                  {/* The final step is jade-highlighted as the journey's
                      destination; the label says so, or the highlight reads
                      as an inconsistent card. */}
                  {stageIndex === PROMISE_STAGES.length - 1 && (
                    <span className="landing-idea-promise__final-label">
                      {t("ĐÍCH ĐẾN", "THE DESTINATION")}
                    </span>
                  )}
                  <div className="landing-idea-promise__step-meta">
                    <span>{stage.index}</span>
                    <small>{copy.label}</small>
                  </div>
                  <span className="landing-idea-promise__icon" aria-hidden="true">
                    <Icon />
                  </span>
                  <h3>{copy.title}</h3>
                  <p>{copy.description}</p>
                  <code>{copy.detail}</code>
                </article>
              </div>
            );
          })}
        </div>

        <aside className="landing-idea-promise__ownership">
          <span className="landing-idea-promise__ownership-icon" aria-hidden="true">
            <Crown />
          </span>
          <div>
            <strong>{t("Bạn viết nên tác phẩm. NovelOS giúp bạn luôn nắm chắc thế giới của mình.", "You write the novel. NovelOS keeps its world within reach.")}</strong>
            <p>
              {t(
                "NovelOS không viết thay tác giả. Đây là nơi một ý tưởng được bồi đắp thành thế giới mà vẫn mang trọn giọng kể của người sáng tạo.",
                "This is not a machine that writes instead of the author, but a space where an idea can grow without losing its creator's voice.",
              )}
            </p>
          </div>
          <div
            className="landing-idea-promise__ownership-tags"
            aria-label={t("Quyền của tác giả", "Author ownership")}
          >
            <span>{t("Thế giới nhất quán", "A coherent world")}</span>
            <span>{t("Nhân vật có chiều sâu", "Characters with depth")}</span>
            <span>{t("Tiểu thuyết của bạn", "Your novel")}</span>
          </div>
        </aside>
      </div>
    </section>
  );
}
