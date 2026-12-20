import type { LucideIcon } from "lucide-react";
import {
  ArrowLeft,
  CircleHelp,
  FileText,
  LifeBuoy,
  Link2,
  LockKeyhole,
  ShieldCheck,
} from "lucide-react";
import novelOsMark from "@/assets/brand/novelos-mark.png";
import { LanguageSwitcher } from "@/shared/i18n/LanguageSwitcher";
import { useUiLanguage } from "@/shared/i18n/ui-language";
import { AppLink } from "@/shared/presentation/AppLink";
import { ThemeToggle } from "@/shared/presentation/ThemeToggle";

type Copy = { en: string; vi: string };
type PolicySection = { body: Copy[]; title: Copy };

const UPDATED_AT = "2026-12-11";
const supportSectionIcons = [Link2, ShieldCheck, CircleHelp];

const policies: Record<
  "privacy" | "support" | "terms",
  {
    eyebrow: Copy;
    icon: LucideIcon;
    intro: Copy;
    sections: PolicySection[];
    title: Copy;
  }
> = {
  privacy: {
    eyebrow: { vi: "Quyền riêng tư", en: "Privacy" },
    icon: LockKeyhole,
    title: { vi: "Chính sách quyền riêng tư", en: "Privacy Policy" },
    intro: {
      vi: "Chính sách này giải thích dữ liệu NovelOS xử lý khi bạn dùng Studio hoặc kết nối NovelOS với ChatGPT, vì sao dữ liệu được xử lý, bên nào có thể nhận dữ liệu và cách bạn kiểm soát dữ liệu đó.",
      en: "This policy explains the data NovelOS processes when you use Studio or connect NovelOS to ChatGPT, why it is processed, which parties may receive it, and how you can control it.",
    },
    sections: [
      {
        title: { vi: "Các loại dữ liệu được xử lý", en: "Categories of data processed" },
        body: [
          {
            vi: "Thông tin tài khoản và xác thực: mã người dùng NovelOS, email, thông tin hồ sơ và thông tin xác thực do nhà cung cấp đăng nhập xử lý. Khi kết nối ChatGPT, NovelOS cũng xử lý mã định danh OAuth client, phạm vi quyền đã cấp và trạng thái kết nối.",
            en: "Account and authentication data: NovelOS user ID, email, profile information, and authentication information handled by the sign-in provider. When you connect ChatGPT, NovelOS also processes the OAuth client identifier, granted scopes, and connection status.",
          },
          {
            vi: "Dữ liệu nội dung và dự án: thông tin project, tài liệu, dàn ý, chương, canon, kỹ năng, ý tưởng, motif, trạng thái workflow và metadata phiên bản mà bạn tạo, mở hoặc thay đổi trong NovelOS.",
            en: "Project and content data: project information, documents, outlines, chapters, canon, skills, ideas, motifs, workflow states, and version metadata that you create, open, or change in NovelOS.",
          },
          {
            vi: "Dữ liệu quyền và bảo mật: mã định danh client, phạm vi quyền, mã băm SHA-256 của mã cuộc trò chuyện ChatGPT đối với quyền tạm thời, thời điểm cấp/hết hạn/thu hồi quyền và bản ghi bảo mật cần thiết để kiểm tra việc truy cập. NovelOS không lưu mã cuộc trò chuyện gốc trong bản ghi quyền tạm thời.",
            en: "Permission and security data: client identifiers, permission scopes, a SHA-256 hash of the ChatGPT conversation identifier for temporary grants, grant/expiry/revocation times, and security records needed to audit access. NovelOS does not store the raw conversation identifier in temporary-grant records.",
          },
          {
            vi: "Dữ liệu phân tích tùy chọn: nếu bạn đồng ý cookie/phân tích, sự kiện có thể gồm tên sự kiện, đường dẫn trang, thời điểm, mã tham chiếu project/chapter và số liệu vận hành theo tính năng như loại tác vụ, nhà cung cấp/mô hình, thời lượng hoặc số lượng token. Sự kiện phân tích không chứa nội dung truyện, API key hay secret.",
            en: "Optional analytics data: if you consent to analytics cookies, events may include event name, page route, timestamp, project/chapter references, and feature-level operational metrics such as task type, provider/model, duration, or token counts. Analytics events do not contain story text, API keys, or secrets.",
          },
        ],
      },
      {
        title: { vi: "Mục đích sử dụng và bên nhận dữ liệu", en: "Purposes and recipients" },
        body: [
          {
            vi: "NovelOS sử dụng dữ liệu để xác thực tài khoản, kiểm tra quyền truy cập project, cung cấp chức năng sáng tác và workflow, lưu/đồng bộ dữ liệu theo yêu cầu, xử lý yêu cầu hỗ trợ, bảo vệ hệ thống và đo lường mức sử dụng khi bạn đã đồng ý.",
            en: "NovelOS uses data to authenticate accounts, enforce project access, provide writing and workflow features, store or synchronize data at your request, handle support requests, secure the service, and measure usage when you have consented.",
          },
          {
            vi: "Các nhóm nhà cung cấp nhận/xử lý dữ liệu gồm: Supabase (xác thực và lưu trữ tệp); SelfHosted (hạ tầng máy chủ và cơ sở dữ liệu PostgreSQL của NovelOS); Vercel (lưu trữ và phân phối website); OpenAI (dữ liệu được trao đổi khi bạn dùng NovelOS trong ChatGPT); nhà cung cấp mô hình mà bạn chọn khi chủ động dùng tính năng AI; và Google Analytics 4 khi bạn đồng ý phân tích tùy chọn.",
            en: "Categories of service providers that receive or process data include: Supabase (authentication and file storage); SelfHosted (NovelOS server infrastructure and PostgreSQL database); Vercel (website hosting and delivery); OpenAI (data exchanged when you use NovelOS in ChatGPT); the model provider you choose when you actively use an AI feature; and Google Analytics 4 when you consent to optional analytics.",
          },
          {
            vi: "Nếu bạn chủ động dùng tính năng GitHub sync, thông tin commit và nội dung tệp liên quan được trao đổi với repository GitHub mà bạn chọn thông qua kết nối GitHub riêng của bạn. GitHub token không được gửi qua NovelOS MCP. NovelOS không bán dữ liệu cá nhân.",
            en: "If you actively use GitHub sync, commit information and relevant file content are exchanged with the GitHub repository you select through your separate GitHub connection. GitHub tokens are not sent through NovelOS MCP. NovelOS does not sell personal data.",
          },
        ],
      },
      {
        title: { vi: "Thời hạn lưu giữ dữ liệu", en: "Data retention" },
        body: [
          {
            vi: "Thông tin tài khoản và dữ liệu project đang hoạt động được giữ trong thời gian tài khoản/project còn hoạt động hoặc khi còn cần thiết để cung cấp dịch vụ, bảo vệ hệ thống và đáp ứng nghĩa vụ pháp lý. Hiện chưa có một mốc tự động xóa tối đa chung được cấu hình cho toàn bộ nhóm dữ liệu này; bạn có thể gửi yêu cầu truy cập, chỉnh sửa hoặc xóa qua trang Hỗ trợ NovelOS.",
            en: "Account information and active project data are retained while the account/project remains active or as needed to provide the service, protect the system, and meet legal obligations. There is currently no single configured automatic maximum-deletion period for all of these data categories; you can submit access, correction, or deletion requests through NovelOS Support.",
          },
          {
            vi: "Bản ghi truyện chuyển vào thùng rác có thời hạn lưu mặc định 90 ngày trước khi đủ điều kiện để quản trị viên xóa vĩnh viễn. Thời hạn có thể được cấu hình theo môi trường; việc đủ điều kiện không đồng nghĩa hệ thống tự động xóa đúng ngày đó.",
            en: "Story records moved to trash have a default 90-day retention period before becoming eligible for permanent deletion by an administrator. The period may be configured per environment; eligibility does not mean the system automatically deletes the record on that exact day.",
          },
          {
            vi: "Quyền duyệt/từ chối tạm thời theo project và cuộc trò chuyện hết hạn sau tối đa 24 giờ hoặc sớm hơn nếu bạn thu hồi. Dữ liệu phân tích Google Analytics 4 tuân theo thời hạn lưu được cấu hình cho thuộc tính GA4 và chính sách của Google. Nhật ký bảo mật được giữ khi cần cho vận hành, điều tra sự cố và nghĩa vụ pháp lý; hiện chưa công bố một mốc tự động hết hạn chung cho nhóm nhật ký này.",
            en: "Temporary approve/reject grants scoped to a project and conversation expire after up to 24 hours or earlier if you revoke them. Google Analytics 4 data follows the retention period configured for the GA4 property and Google's policies. Security logs are retained as needed for operations, incident investigation, and legal obligations; a single automatic expiry period for this log category is not currently published.",
          },
        ],
      },
      {
        title: { vi: "Quyền và cách kiểm soát", en: "Your controls and choices" },
        body: [
          {
            vi: "Bạn có thể quản lý nội dung trong project, sử dụng thùng rác/khôi phục theo chức năng được cung cấp, và gửi yêu cầu truy cập, chỉnh sửa hoặc xóa dữ liệu qua trang Hỗ trợ NovelOS. Yêu cầu có thể cần xác minh bạn là chủ tài khoản trước khi xử lý.",
            en: "You can manage content in your projects, use the available trash/restore controls, and submit data access, correction, or deletion requests through NovelOS Support. We may need to verify that you control the account before acting on a request.",
          },
          {
            vi: "Bạn có thể thu hồi quyền của một OAuth client trong Cài đặt tài khoản. Việc thu hồi vô hiệu refresh token của client và yêu cầu client xin quyền lại. Quyền duyệt/từ chối tạm thời cũng có thể được thu hồi và tự hết hạn sau tối đa 24 giờ.",
            en: "You can revoke an OAuth client's access in Account settings. Revocation invalidates that client's refresh tokens and requires it to request consent again. Temporary approve/reject grants can also be revoked and expire after up to 24 hours.",
          },
          {
            vi: "Bạn có thể từ chối cookie/phân tích tùy chọn; lựa chọn được lưu trong bộ nhớ trình duyệt và có thể thay đổi bằng cách cập nhật lựa chọn cookie hoặc xóa dữ liệu trình duyệt. Nếu trình duyệt bật Do Not Track thì Google Analytics không được tải.",
            en: "You can decline optional cookies/analytics; your choice is stored in browser storage and can be changed by updating your cookie choice or clearing browser data. Google Analytics is not loaded when your browser enables Do Not Track.",
          },
        ],
      },
    ],
  },
  terms: {
    eyebrow: { vi: "Điều khoản", en: "Terms" },
    icon: FileText,
    title: { vi: "Điều khoản sử dụng", en: "Terms of Use" },
    intro: {
      vi: "Các điều khoản này áp dụng cho NovelOS Studio và ứng dụng NovelOS trên ChatGPT.",
      en: "These terms apply to NovelOS Studio and the NovelOS app for ChatGPT.",
    },
    sections: [
      {
        title: { vi: "Quyền sử dụng", en: "Authorized use" },
        body: [
          {
            vi: "Bạn phải dùng tài khoản của chính mình, bảo vệ thông tin đăng nhập và chỉ truy cập project mà bạn được phép sử dụng. Admin là một tác giả đặc biệt: có toàn bộ công cụ tác giả và quyền quản trị riêng ngoài MCP tác giả.",
            en: "You must use your own account, protect your credentials, and access only projects you are allowed to use. An admin is a special author with all author tools plus separate administrative access outside the author MCP.",
          },
          {
            vi: "Không được dùng dịch vụ để vượt quyền, dò tìm dữ liệu người khác, phá hoại hệ thống hoặc vi phạm pháp luật và quy tắc sáng tác của NovelOS.",
            en: "You may not use the service to bypass authorization, discover another user's data, disrupt the system, or violate applicable law or NovelOS writing rules.",
          },
        ],
      },
      {
        title: { vi: "Nội dung và quyết định", en: "Content and decisions" },
        body: [
          {
            vi: "Bạn chịu trách nhiệm bảo đảm mình có quyền sử dụng nội dung đã đưa vào NovelOS và kiểm tra đầu ra trước khi sử dụng. AI có thể tạo thông tin không chính xác; ứng dụng NovelOS chỉ được duyệt hoặc từ chối tài liệu chờ duyệt khi bạn cấp quyền riêng cho từng thao tác trong phiên. Ứng dụng không thể công khai chương.",
            en: "You are responsible for having the right to use content you provide to NovelOS and for reviewing outputs before use. AI can produce inaccurate information; the NovelOS app may approve or reject a pending document review only after you grant separate permission for each action in the session. The app cannot publish chapters.",
          },
        ],
      },
      {
        title: { vi: "Tính sẵn sàng", en: "Availability" },
        body: [
          {
            vi: "Dịch vụ có thể thay đổi, tạm dừng hoặc giới hạn để bảo trì và bảo mật. Quyền truy cập có thể bị đình chỉ khi có hành vi lạm dụng hoặc rủi ro an toàn nghiêm trọng.",
            en: "The service may change, pause, or limit features for maintenance and security. Access may be suspended for abuse or serious safety risks.",
          },
        ],
      },
    ],
  },
  support: {
    eyebrow: { vi: "Trợ giúp", en: "Help" },
    icon: CircleHelp,
    title: { vi: "Hỗ trợ NovelOS", en: "NovelOS Support" },
    intro: {
      vi: "NovelOS là ChatGPT App dùng chung trên web. Bạn không cần tải ZIP hoặc cài ChatGPT Desktop.",
      en: "NovelOS is a shared ChatGPT App for the web. It does not require a ZIP download or the ChatGPT Desktop app.",
    },
    sections: [
      {
        title: { vi: "Kết nối", en: "Connect" },
        body: [
          {
            vi: "Mở ChatGPT Apps, chọn NovelOS, đăng nhập bằng cùng tài khoản NovelOS và kiểm tra tên client, đích chuyển hướng cùng các quyền trước khi cho phép.",
            en: "Open ChatGPT Apps, choose NovelOS, sign in with the same NovelOS account, and review the client name, redirect destination, and requested permissions before allowing access.",
          },
        ],
      },
      {
        title: { vi: "Thu hồi quyền", en: "Revoke access" },
        body: [
          {
            vi: "Trong NovelOS, mở Cài đặt tài khoản → NovelOS cho ChatGPT → Ứng dụng đã cấp quyền, sau đó chọn Thu hồi quyền. Bạn có thể kết nối lại bất cứ lúc nào.",
            en: "In NovelOS, open Account settings → NovelOS for ChatGPT → Authorized applications, then choose Revoke access. You can reconnect at any time.",
          },
        ],
      },
      {
        title: { vi: "Xử lý sự cố", en: "Troubleshooting" },
        body: [
          {
            vi: "Nếu đăng nhập lặp lại, hãy thu hồi kết nối cũ rồi kết nối lại. Nếu project không xuất hiện, xác nhận tài khoản hiện tại có quyền truy cập. Muốn duyệt hoặc từ chối tài liệu qua ChatGPT, bạn cần chấp thuận quyền riêng cho thao tác đó trong phiên; app không thể công khai chương.",
            en: "If sign-in loops, revoke the old connection and connect again. If a project is missing, confirm the current account has access. To approve or reject a document through ChatGPT, you must accept a separate in-session permission for that action; the app cannot publish chapters.",
          },
          {
            vi: "Để gửi yêu cầu hỗ trợ, đăng nhập NovelOS và mở trợ lý Hỗ trợ trong ứng dụng; không gửi access token, refresh token hoặc khóa bí mật trong nội dung yêu cầu.",
            en: "To request support, sign in to NovelOS and open the in-app Support assistant; never include access tokens, refresh tokens, or secret keys in a support request.",
          },
        ],
      },
    ],
  },
};

export function NovelOsPublicPolicyPage({
  kind,
}: {
  kind: "privacy" | "support" | "terms";
}) {
  const { t } = useUiLanguage();
  const policy = policies[kind];
  const Icon = policy.icon;
  const isSupportPage = kind === "support";
  if (kind === "privacy" || kind === "terms") {
    return (
      <main className="min-h-screen bg-background text-foreground">
        <header className="sticky top-0 z-30 border-b border-border/70 bg-background">
          <div className="mx-auto flex min-h-16 w-full max-w-[960px] items-center justify-between gap-3 px-5 sm:px-6">
            <AppLink href="/" className="flex min-w-0 items-center gap-2.5">
              <img src={novelOsMark} alt="" width={32} height={32} loading="eager" className="h-8 w-8 shrink-0 object-contain" />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-foreground">NovelOS</span>
                <span className="block truncate text-[10px] uppercase tracking-[.12em] text-muted-foreground">
                  {kind === "terms" ? t("Điều khoản", "Terms") : t("Bảo mật & quyền riêng tư", "Security & privacy")}
                </span>
              </span>
            </AppLink>
            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <ThemeToggle compact />
              <LanguageSwitcher compact />
            </div>
          </div>
        </header>

        <div className="mx-auto w-full max-w-[960px] px-5 pb-16 pt-7 sm:px-6 sm:pt-10">
          <AppLink
            href="/"
            className="inline-flex min-h-9 items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-jade focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jade"
          >
            <ArrowLeft className="h-4 w-4" />
            {t("Quay lại NovelOS", "Back to NovelOS")}
          </AppLink>

          <div className="mt-7 border-b border-border/70 pb-8 sm:mt-10 sm:pb-11">
            <div className="flex items-start gap-4">
              <span className="hidden h-12 w-12 shrink-0 place-items-center rounded-md border border-border/70 bg-card text-jade sm:grid">
                <Icon className="h-5 w-5" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[.16em] text-jade">
                  {t(policy.eyebrow.vi, policy.eyebrow.en)}
                </p>
                <h1 className="mt-2 font-serif text-[30px] leading-tight text-foreground sm:text-[38px]">
                  {t(policy.title.vi, policy.title.en)}
                </h1>
                <p className="mt-4 max-w-[72ch] text-sm leading-7 text-muted-foreground sm:text-base">
                  {t(policy.intro.vi, policy.intro.en)}
                </p>
                <p className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="h-1.5 w-1.5 rounded-full bg-jade" aria-hidden="true" />
                  {t(`Cập nhật: ${UPDATED_AT}`, `Updated: ${UPDATED_AT}`)}
                </p>
              </div>
            </div>
          </div>

          <article aria-label={kind === "terms" ? t("Nội dung điều khoản", "Terms content") : t("Nội dung chính sách", "Policy content")}>
            {policy.sections.map((section, index) => (
              <section key={section.title.en} className="border-b border-border/70 py-7 sm:py-10">
                <div className="flex items-baseline gap-3">
                  <span className="font-mono text-xs font-semibold text-jade" aria-hidden="true">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <h2 className="font-serif text-xl leading-snug text-foreground sm:text-[22px]">
                    {t(section.title.vi, section.title.en)}
                  </h2>
                </div>
                <div className="mt-5 grid max-w-[78ch] gap-4 text-sm leading-7 text-foreground/85 sm:text-[15px] sm:leading-8">
                  {section.body.map((paragraph) => (
                    <p key={paragraph.en}>{t(paragraph.vi, paragraph.en)}</p>
                  ))}
                </div>
              </section>
            ))}
          </article>
        </div>

        <footer className="border-t border-border/70">
          <nav
            className="mx-auto flex w-full max-w-[960px] flex-wrap gap-x-5 gap-y-3 px-5 py-7 text-sm text-muted-foreground sm:px-6"
            aria-label={t("Tài liệu pháp lý", "Legal documents")}
          >
            <AppLink href="/privacy" aria-current={kind === "privacy" ? "page" : undefined} className={kind === "privacy" ? "font-medium text-jade" : "hover:text-jade"}>
              {t("Quyền riêng tư", "Privacy")}
            </AppLink>
            <AppLink href="/terms" aria-current={kind === "terms" ? "page" : undefined} className={kind === "terms" ? "font-medium text-jade" : "hover:text-jade"}>{t("Điều khoản", "Terms")}</AppLink>
            <AppLink href="/support" className="hover:text-jade">{t("Hỗ trợ", "Support")}</AppLink>
            <AppLink href="/rules" className="hover:text-jade">{t("Luật lệ sáng tác", "Writing rules")}</AppLink>
          </nav>
        </footer>
      </main>
    );
  }
  const policySections = policy.sections.map((section) => (
    <section
      key={section.title.en}
      className="xianxia-panel min-w-0 rounded-xl p-4 sm:p-5 md:p-6"
    >
      <div className="flex items-center gap-2">
        <ShieldCheck className="h-4 w-4 shrink-0 text-jade" />
        <h2 className="text-base font-semibold text-foreground sm:text-lg">
          {t(section.title.vi, section.title.en)}
        </h2>
      </div>
      <div className="mt-4 grid gap-3 text-sm leading-7 text-muted-foreground sm:text-[15px]">
        {section.body.map((paragraph) => (
          <p key={paragraph.en}>{t(paragraph.vi, paragraph.en)}</p>
        ))}
      </div>
    </section>
  ));

  return (
    <main className="xianxia-shell min-h-screen px-4 py-5 sm:px-6 lg:px-8">
      <div
        className={`mx-auto w-full ${isSupportPage ? "max-w-[1360px]" : "max-w-5xl"}`}
      >
        <header className="flex items-center justify-between gap-4 border-b border-border/70 pb-5">
          <AppLink href="/" className="flex items-center gap-3">
            <img
              src={novelOsMark}
              alt=""
              width={40}
              height={40}
              loading="eager"
              className="h-10 w-10 object-contain"
            />
            <div>
              <div className="text-sm font-semibold text-foreground">
                NovelOS
              </div>
              <div className="text-[10px] uppercase tracking-[.18em] text-muted-foreground">
                {t("NovelOS", "NovelOS")}
              </div>
            </div>
          </AppLink>
          <div className="flex items-center gap-2">
            <ThemeToggle compact />
            <LanguageSwitcher />
          </div>
        </header>

        <section className="py-8 sm:py-11">
          <AppLink
            href="/"
            className="inline-flex items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-jade"
          >
            <ArrowLeft className="h-4 w-4" />
            {t("Quay lại NovelOS", "Back to NovelOS")}
          </AppLink>
          {isSupportPage ? (
            <div className="mt-6 max-w-3xl">
              <div className="inline-flex items-center gap-1.5 rounded-md border border-amber/30 bg-amber/10 px-2.5 py-1 text-xs font-mono uppercase tracking-wider text-amber-ink">
                <Icon className="h-3.5 w-3.5" />
                {t("Trợ giúp & tài liệu vận hành", "Help & operations")}
              </div>
              <h1 className="mt-4 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
                {t(policy.title.vi, policy.title.en)}
              </h1>
              <p className="mt-3 text-base leading-relaxed text-muted-foreground">
                {t(policy.intro.vi, policy.intro.en)}
              </p>
              <p className="mt-3 text-xs font-mono text-muted-foreground">
                {t(
                  `Cập nhật chính thức: ${UPDATED_AT}`,
                  `Officially updated: ${UPDATED_AT}`,
                )}
              </p>
            </div>
          ) : (
            <div className="mt-6 flex items-start gap-3 sm:gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg border border-jade/25 bg-jade/10 text-jade">
                <Icon className="h-5 w-5" />
              </span>
              <div>
                <div className="text-xs font-semibold uppercase tracking-[.18em] text-jade">
                  {t(policy.eyebrow.vi, policy.eyebrow.en)}
                </div>
                <h1 className="mt-2 text-2xl font-semibold tracking-tight text-foreground sm:text-4xl">
                  {t(policy.title.vi, policy.title.en)}
                </h1>
                <p className="mt-3 max-w-3xl text-[15px] leading-7 text-muted-foreground sm:mt-4 sm:text-base">
                  {t(policy.intro.vi, policy.intro.en)}
                </p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {t(`Cập nhật: ${UPDATED_AT}`, `Updated: ${UPDATED_AT}`)}
                </p>
              </div>
            </div>
          )}
        </section>

        {isSupportPage ? (
          <div className="grid min-w-0 gap-4 pb-10 lg:grid-cols-12 lg:items-start lg:gap-8">
            <section
              className="xianxia-panel relative min-w-0 overflow-hidden border-t-2 border-t-jade p-4 sm:p-6 lg:col-span-5 lg:p-7"
              aria-labelledby="support-contact-title"
            >
              <h2
                id="support-contact-title"
                className="flex items-center gap-2 text-lg font-semibold tracking-tight text-foreground sm:text-xl"
              >
                <LifeBuoy className="h-5 w-5 text-jade" />
                {t("Liên hệ hỗ trợ", "Contact support")}
              </h2>
              <p className="mt-4 text-sm leading-7 text-muted-foreground sm:mb-6 sm:text-[15px]">
                {t(
                  "Đăng nhập NovelOS, sau đó mở trợ lý Hỗ trợ trong ứng dụng để gửi yêu cầu về kết nối, quyền truy cập, quyền riêng tư hoặc dữ liệu. Không gửi mật khẩu, access token, refresh token hay API key.",
                  "Sign in to NovelOS and open the in-app Support assistant to ask about connection, access, privacy, or data requests. Do not send passwords, access tokens, refresh tokens, or API keys.",
                )}
              </p>
              <AppLink
                href="/"
                className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-md bg-jade px-4 py-2 text-sm font-semibold text-jade-foreground transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-jade sm:w-auto"
              >
                {t("Mở NovelOS", "Open NovelOS")}
              </AppLink>
              <div className="mt-5 flex items-start gap-3 rounded-md border border-border/80 bg-card p-3 sm:p-4">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-ink" />
                <p className="text-xs leading-relaxed text-muted-foreground">
                  {t(
                    "Không gửi access token, refresh token hoặc khóa bí mật trong nội dung yêu cầu hỗ trợ.",
                    "Never include access tokens, refresh tokens, or secret keys in support requests.",
                  )}
                </p>
              </div>
              <div className="mt-6 border-t border-border/70 pt-5">
                <h3 className="text-sm font-semibold text-foreground">
                  {t("Nhà phát triển và thông tin sở hữu", "Developer and ownership")}
                </h3>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  {t(
                    "NovelOS được phát triển và duy trì bởi the NovelOS maintainers. Tài khoản GitHub quản lý repository mã nguồn NovelOS là thanhtai-personal.",
                    "NovelOS is developed and maintained by the NovelOS maintainers. The GitHub account maintaining the NovelOS source repository is thanhtai-personal.",
                  )}
                </p>
                <div className="mt-3 grid gap-2 text-sm">
                  <a
                    href="https://github.com/thanhtai-personal"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-9 items-center gap-2 text-jade underline-offset-4 hover:underline"
                  >
                    <Link2 className="h-4 w-4" />
                    {t("Hồ sơ nhà phát triển trên GitHub", "Developer GitHub profile")}
                  </a>
                  <a
                    href="https://github.com/thanhtai-personal/open-novelos"
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-9 items-center gap-2 text-jade underline-offset-4 hover:underline"
                  >
                    <Link2 className="h-4 w-4" />
                    {t("Repository NovelOS", "NovelOS source repository")}
                  </a>
                </div>
                <p className="mt-3 text-xs leading-5 text-muted-foreground">
                  {t(
                    "Để gửi yêu cầu hỗ trợ hoặc yêu cầu liên quan đến quyền riêng tư, bạn có thể dùng trợ lý Hỗ trợ trong NovelOS hoặc liên hệ nhà phát triển qua hồ sơ GitHub ở trên.",
                    "For support or privacy requests, use the in-app NovelOS Support assistant or contact the developer through the GitHub profile above.",
                  )}
                </p>
              </div>
            </section>
            <div className="grid min-w-0 gap-3 lg:col-span-7 lg:gap-5">
              {policy.sections.map((section, index) => {
                const SectionIcon = supportSectionIcons[index] ?? ShieldCheck;
                return (
                  <section
                    key={section.title.en}
                    className="xianxia-panel min-w-0 rounded-xl p-4 sm:p-5 md:p-6"
                  >
                    <div className="flex items-start gap-3 sm:gap-4">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-jade/25 bg-jade/10 text-jade">
                        <SectionIcon className="h-5 w-5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="mb-1.5 flex items-center justify-between gap-3">
                          <h2 className="text-base font-semibold tracking-tight text-foreground sm:text-lg">
                            {t(section.title.vi, section.title.en)}
                          </h2>
                          <span className="shrink-0 text-[11px] font-mono text-muted-foreground">
                            {t(`Thao tác 0${index + 1}`, `Step 0${index + 1}`)}
                          </span>
                        </div>
                        <div className="grid gap-3 text-sm leading-6 text-muted-foreground">
                          {section.body.map((paragraph) => (
                            <p key={paragraph.en}>
                              {t(paragraph.vi, paragraph.en)}
                            </p>
                          ))}
                        </div>
                      </div>
                    </div>
                  </section>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="grid min-w-0 gap-3 pb-10 sm:gap-4">
            {policySections}
          </div>
        )}

        <nav
          className="flex flex-wrap gap-4 border-t border-border/70 py-6 text-sm text-muted-foreground"
          aria-label={t("Tài liệu pháp lý", "Legal documents")}
        >
          <AppLink href="/privacy" className="hover:text-jade">
            {t("Quyền riêng tư", "Privacy")}
          </AppLink>
          <AppLink href="/terms" className="hover:text-jade">
            {t("Điều khoản", "Terms")}
          </AppLink>
          <AppLink href="/support" className="hover:text-jade">
            {t("Hỗ trợ", "Support")}
          </AppLink>
          <AppLink href="/rules" className="hover:text-jade">
            {t("Luật lệ sáng tác", "Writing rules")}
          </AppLink>
        </nav>
      </div>
    </main>
  );
}
