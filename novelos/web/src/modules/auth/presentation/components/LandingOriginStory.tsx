import {
  Compass,
  Network,
  PenTool,
  type LucideIcon,
} from "lucide-react";
import { useUiLanguage } from "@/shared/i18n/ui-language";

type OriginChapter = {
  index: string;
  icon: LucideIcon;
  label: readonly [vietnamese: string, english: string];
  title: readonly [vietnamese: string, english: string];
  description: readonly [vietnamese: string, english: string];
};

const ORIGIN_CHAPTERS: OriginChapter[] = [
  {
    index: "01",
    icon: PenTool,
    label: ["NHU CẦU ĐẦU TIÊN", "THE FIRST NEED"],
    title: [
      "Tôi muốn viết một bộ truyện dài — rồi không còn quản lý nổi nó.",
      "I wanted to write a long novel—then I could no longer manage it.",
    ],
    description: [
      "Câu chuyện càng lớn, trí nhớ và những ghi chép rời rạc càng không đủ để tôi theo sát thế giới mình đang viết.",
      "As the story grew, memory and scattered documents were no longer enough to hold the whole world I wanted to tell.",
    ],
  },
  {
    index: "02",
    icon: Compass,
    label: ["NOVELOS THÀNH HÌNH", "NOVELOS TOOK SHAPE"],
    title: ["Từ một điểm tham khảo đến một hướng đi riêng.", "One reference point, two fields of experience."],
    description: [
      "inkOS là một điểm tham khảo ban đầu; kinh nghiệm đọc và viết truyện cho tôi biết người viết cần gì, còn kinh nghiệm xây dựng hệ thống phần mềm giúp tôi biến nhu cầu ấy thành NovelOS.",
      "inkOS was an early reference point. Reading and writing fiction showed me what authors need; building software systems helped me turn that need into NovelOS.",
    ],
  },
  {
    index: "03",
    icon: Network,
    label: ["TẦM NHÌN MỞ RỘNG", "THE VISION EXPANDED"],
    title: [
      "NovelOS dần mở ra một tầm nhìn lớn hơn: nền tảng nội dung đa phương tiện.",
      "A writing tool grew into a media platform.",
    ],
    description: [
      "Tôi nhận ra một thế giới truyện được xây dựng vững vàng có thể đi xa hơn tiểu thuyết, trở thành nền móng chung cho nhiều tác phẩm, định dạng và trải nghiệm trong tương lai.",
      "I realized that a well-structured story world can serve more than a novel. It can become the shared foundation for future works, formats, and media experiences.",
    ],
  },
];

export function LandingOriginStory() {
  const { t } = useUiLanguage();

  return (
    <section
      id="origin-story"
      className="landing-origin-story"
      aria-labelledby="origin-story-title"
    >
      <div className="landing-origin-story__container">
        <header className="landing-origin-story__note">
          <span>{t("GHI CHÚ TỪ NGƯỜI XÂY DỰNG", "A BUILDER'S NOTE")}</span>
          <h2 id="origin-story-title">
            {t("NovelOS không khởi đầu như một nền tảng.", "NovelOS did not begin as a platform.")}
            <em>{t(" Nó khởi đầu từ một câu chuyện quá lớn để một người có thể nhớ hết.", " It began with a story too large to remember alone.")}</em>
          </h2>
          <blockquote>
            “{t(
              "Tôi chỉ muốn viết cho xong một bộ truyện dài. Khi không còn quản lý nổi thế giới ấy, tôi bắt đầu xây dựng NovelOS.",
              "I simply wanted to finish a long novel. Being unable to manage that world is what made me start building NovelOS.",
            )}”
          </blockquote>
          <small>
            {t(
              "MỘT CÂU CHUYỆN → THẾ GIỚI SỐNG → NỀN TẢNG ĐA PHƯƠNG TIỆN",
              "ONE STORY → LIVING WORLD → MEDIA PLATFORM",
            )}
          </small>
        </header>

        <ol className="landing-origin-story__timeline">
          {ORIGIN_CHAPTERS.map((chapter, chapterIndex) => {
            const copy = {
              label: t(...chapter.label),
              title: t(...chapter.title),
              description: t(...chapter.description),
            };
            const Icon = chapter.icon;
            const isLast = chapterIndex === ORIGIN_CHAPTERS.length - 1;
            return (
              <li key={chapter.index}>
                <span className="landing-origin-story__marker">
                  <Icon aria-hidden="true" />
                  <b>{chapter.index}</b>
                </span>
                <article>
                  {/* The last chapter is jade-highlighted as the present
                      day; the label says so, or the highlight reads as an
                      inconsistent card. */}
                  {isLast && (
                    <span className="landing-origin-story__now-label">
                      {t("HIỆN TẠI", "NOW")}
                    </span>
                  )}
                  <small>{copy.label}</small>
                  <h3>{copy.title}</h3>
                  <p>{copy.description}</p>
                </article>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
