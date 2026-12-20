import {
  BookOpenText,
  Crown,
  Feather,
  Globe2,
  HeartHandshake,
  LibraryBig,
  LogIn,
  Plug,
  ShieldCheck,
  Sparkles,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { useUiLanguage } from "@/shared/i18n/ui-language";

const NOVELOS_GPT_PLUGIN_URL =
  import.meta.env.VITE_NOVELOS_CHATGPT_APP_URL || "https://chatgpt.com/plugins";

type Outcome = {
  icon: LucideIcon;
  label: readonly [vietnamese: string, english: string];
  title: readonly [vietnamese: string, english: string];
  description: readonly [vietnamese: string, english: string];
};

const WRITING_OUTCOMES: Outcome[] = [
  {
    icon: Globe2,
    label: ["THẾ GIỚI", "WORLD"],
    title: ["Một thế giới giữ được bản sắc", "A world that keeps its identity"],
    description: [
      "Câu chuyện có thể mở rộng qua nhiều vùng đất, thời đại và biến cố mà vẫn cho cảm giác thuộc về cùng một thế giới.",
      "The story can expand across places, eras, and conflicts while still feeling like one coherent world.",
    ],
  },
  {
    icon: UsersRound,
    label: ["NHÂN VẬT", "CHARACTERS"],
    title: ["Nhân vật đổi thay mà vẫn là chính mình", "Characters change without becoming strangers"],
    description: [
      "Mỗi lựa chọn, mỗi mất mát đều để lại dấu vết trên hành trình dài của nhân vật.",
      "Every choice and loss can continue to matter throughout a character's long journey.",
    ],
  },
  {
    icon: BookOpenText,
    label: ["TRUYỆN DÀI", "LONG-FORM"],
    title: ["Qua hàng trăm chương, câu chuyện vẫn không lạc hướng", "Hundreds of chapters, one direction"],
    description: [
      "Bạn có thể viết tiếp, tạm dừng rồi trở lại mà không phải làm quen lại với chính câu chuyện của mình.",
      "Go far, take a break, and return without having to relearn your own story.",
    ],
  },
  {
    icon: Feather,
    label: ["SÁNG TÁC", "CRAFT"],
    title: ["Tự do hơn khi viết điều tiếp theo", "More freedom for what comes next"],
    description: [
      "Không còn phải ôm mọi chi tiết trong đầu, bạn có thể dành tâm trí cho cảm xúc, nhịp điệu và những lựa chọn sáng tác.",
      "When every detail no longer has to live in your head, you can focus on emotion, rhythm, and creative choices.",
    ],
  },
];

const AUTHOR_PROMISES: Outcome[] = [
  {
    icon: Feather,
    label: ["TIẾNG NÓI", "VOICE"],
    title: ["Giọng văn của bạn", "Your voice"],
    description: [
      "NovelOS nâng đỡ giọng văn của bạn, không cất lời thay bạn.",
      "NovelOS exists to support the author's voice, never replace it.",
    ],
  },
  {
    icon: Crown,
    label: ["QUYẾT ĐỊNH", "CHOICES"],
    title: ["Lựa chọn của bạn", "Your choices"],
    description: [
      "Điều gì trở thành sự thật trong câu chuyện luôn do bạn quyết định.",
      "What becomes true in the story always remains the author's decision.",
    ],
  },
  {
    icon: HeartHandshake,
    label: ["TÁC PHẨM", "OWNERSHIP"],
    title: ["Thế giới của bạn", "Your world"],
    description: [
      "Bản thảo và thế giới truyện luôn thuộc về người đã tạo nên chúng.",
      "The manuscript and its story world remain with the person who created them.",
    ],
  },
];

export function ProductStorySections() {
  const { t } = useUiLanguage();

  return (
    <div className="landing-outcomes">
      <section id="world-model" className="landing-outcomes__section">
        <div className="landing-outcomes__container">
          <header className="landing-outcomes__heading">
            <span>02 · {t("ĐIỀU THAY ĐỔI VỚI NGƯỜI VIẾT", "WHAT CHANGES FOR THE AUTHOR")}</span>
            <h2>
              {t("Viết đường dài mà vẫn giữ được", "Go farther without losing")}
              <em>{t(" điều làm nên bản sắc câu chuyện.", " what makes the story yours.")}</em>
            </h2>
            <p>
              {t(
                "NovelOS dành cho những câu chuyện cần nhiều năm, hàng trăm chương và nhiều lần trở lại mới có thể hoàn thành.",
                "NovelOS is for stories that take years, chapters, and many returns to complete.",
              )}
            </p>
          </header>

          <div className="landing-outcomes__grid">
            {WRITING_OUTCOMES.map((outcome) => {
              const copy = {
                label: t(...outcome.label),
                title: t(...outcome.title),
                description: t(...outcome.description),
              };
              const Icon = outcome.icon;
              return (
                <article key={copy.label} className="landing-outcomes__card">
                  <span><Icon aria-hidden="true" /></span>
                  <small>{copy.label}</small>
                  <h3>{copy.title}</h3>
                  <p>{copy.description}</p>
                </article>
              );
            })}
          </div>

          <aside className="landing-outcomes__manifesto">
            <Sparkles aria-hidden="true" />
            <p>
              {t(
                "Bạn tập trung kể chuyện. NovelOS giúp thế giới ấy luôn liền mạch qua từng chương.",
                "You focus on telling the story. Its world remains clear enough to keep living.",
              )}
            </p>
          </aside>
        </div>
      </section>

      <section id="sovereignty" className="landing-outcomes__section landing-outcomes__section--ownership">
        <div className="landing-outcomes__container landing-outcomes__ownership-layout">
          <header className="landing-outcomes__heading landing-outcomes__heading--left">
            <span>03 · {t("ĐIỀU LUÔN THUỘC VỀ BẠN", "WHAT ALWAYS REMAINS YOURS")}</span>
            <h2>
              {t("NovelOS đồng hành cùng bạn.", "NovelOS stands beside the author.")}
              <em>{t(" Không bao giờ viết thay bạn.", " Never in their place.")}</em>
            </h2>
            <p>
              {t(
                "Công nghệ có thể hỗ trợ một câu chuyện. Chỉ tác giả mới có thể trao cho nó ý nghĩa.",
                "Technology can support a story. Only its author can give it meaning.",
              )}
            </p>
            <strong>
              {t(
                "GIỌNG VĂN CỦA BẠN · LỰA CHỌN CỦA BẠN · THẾ GIỚI CỦA BẠN",
                "YOUR VOICE · YOUR CHOICES · YOUR WORLD",
              )}
            </strong>
          </header>

          <div className="landing-outcomes__ownership-list">
            {AUTHOR_PROMISES.map((promise) => {
              const copy = {
                label: t(...promise.label),
                title: t(...promise.title),
                description: t(...promise.description),
              };
              const Icon = promise.icon;
              return (
                <article key={copy.label}>
                  <span><Icon aria-hidden="true" /></span>
                  <div>
                    <small>{copy.label}</small>
                    <h3>{copy.title}</h3>
                    <p>{copy.description}</p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      <section className="landing-outcomes__section landing-outcomes__section--future">
        <div className="landing-outcomes__container">
          <header className="landing-outcomes__heading">
            <span>04 · {t("MỘT CÂU CHUYỆN, NHIỀU TƯƠNG LAI", "ONE STORY, MANY FUTURES")}</span>
            <h2>
              {t("Khởi đầu từ một cuốn tiểu thuyết.", "Begin with the novel.")}
              <em>{t(" Thế giới ấy có thể đi xa hơn.", " Do not end the world there.")}</em>
            </h2>
          </header>

          <div className="landing-outcomes__future-grid">
            <article id="migration-reconstruction">
              <span><LibraryBig aria-hidden="true" /></span>
              <small>{t("DÀNH CHO TÁC PHẨM ĐÃ BẮT ĐẦU · ĐANG PHÁT TRIỂN", "FOR WORK ALREADY IN MOTION · IN DEVELOPMENT")}</small>
              <h3>{t("NovelOS không chỉ dành cho những trang đầu.", "NovelOS is not only for page one.")}</h3>
              <p>
                {t(
                  "Một tác phẩm đã đi qua hàng chục hay hàng trăm chương vẫn xứng đáng có một nơi để tiếp tục lớn lên — không cần bắt đầu lại từ đầu.",
                  "A work with dozens or hundreds of chapters still deserves a place to keep growing—without starting over.",
                )}
              </p>
            </article>

            <article id="media-platform" data-vision="true">
              <span><Globe2 aria-hidden="true" /></span>
              <small>{t("TẦM NHÌN NOVELOS", "THE NOVELOS VISION")}</small>
              <h3>{t("Một thế giới sống có thể đi xa hơn một cuốn tiểu thuyết.", "A living world can travel beyond one novel.")}</h3>
              <p>
                {t(
                  "NovelOS hướng tới một nền tảng nội dung đa phương tiện, nơi một thế giới truyện có thể nuôi dưỡng nhiều tác phẩm, định dạng và trải nghiệm trong tương lai.",
                  "NovelOS is growing toward a media platform where one story world can inspire many future works, formats, and experiences.",
                )}
              </p>
            </article>
          </div>
        </div>
      </section>

      <section
        id="novelos-gpt-plugin"
        className="landing-outcomes__section landing-outcomes__section--plugin"
      >
        <div className="landing-outcomes__container landing-outcomes__ownership-layout">
          <header className="landing-outcomes__heading landing-outcomes__heading--left">
            <span>05 · {t("VIẾT CÙNG CHATGPT", "WRITE WITH CHATGPT")}</span>
            <h2>
              NovelOS <em>GPT Plugin</em>
            </h2>
            <p>
              {t(
                "Plugin kết nối ChatGPT với không gian sáng tác của bạn, đăng nhập bằng tài khoản NovelOS và chỉ truy cập các dự án thuộc đúng tác giả.",
                "The plugin connects ChatGPT to your writing workspace, signs in with your NovelOS account, and only accesses projects owned by that author.",
              )}
            </p>
            <a
              className="landing-button landing-button--hero landing-outcomes__plugin-action"
              href={NOVELOS_GPT_PLUGIN_URL}
              target="_blank"
              rel="noreferrer"
            >
              <Plug aria-hidden="true" />
              {t("Mở NovelOS GPT Plugin", "Open NovelOS GPT Plugin")}
            </a>
          </header>

          <div className="landing-outcomes__ownership-list">
            <article>
              <span><Plug aria-hidden="true" /></span>
              <div>
                <small>{t("MỘT PLUGIN CHUNG", "ONE SHARED PLUGIN")}</small>
                <h3>{t("Cài một lần cho mọi tác giả", "One installation for every author")}</h3>
                <p>
                  {t(
                    "Mọi tác giả dùng cùng một NovelOS GPT Plugin; dữ liệu được phân tách theo tài khoản sau khi đăng nhập.",
                    "Every author uses the same NovelOS GPT Plugin; data is separated by the account used to sign in.",
                  )}
                </p>
              </div>
            </article>
            <article>
              <span><LogIn aria-hidden="true" /></span>
              <div>
                <small>{t("ĐĂNG NHẬP NOVELOS", "NOVELOS SIGN-IN")}</small>
                <h3>{t("Không nhúng khóa vào bộ cài", "No credentials embedded in the package")}</h3>
                <p>
                  {t(
                    "Tác giả cấp quyền bằng luồng đăng nhập NovelOS; plugin không đóng gói token hay thông tin đăng nhập dùng chung.",
                    "Authors grant access through NovelOS sign-in; the plugin does not bundle tokens or shared credentials.",
                  )}
                </p>
              </div>
            </article>
            <article>
              <span><ShieldCheck aria-hidden="true" /></span>
              <div>
                <small>{t("QUYỀN TÁC GIẢ", "AUTHOR-SCOPED ACCESS")}</small>
                <h3>{t("Hỗ trợ sáng tác, không thay quyền quyết định", "Writing support without decision authority")}</h3>
                <p>
                  {t(
                    "Plugin chỉ được duyệt tài liệu sau khi tác giả xác nhận cấp quyền cho phiên ChatGPT hiện tại; quyền này không bao gồm từ chối hay công khai chương.",
                    "The plugin can approve documents only after the author grants permission for the current ChatGPT session; this does not include rejection or chapter publication.",
                  )}
                </p>
              </div>
            </article>
          </div>
        </div>
      </section>
    </div>
  );
}
