export const HELP_FAQS = [
  {
    id: "getting-started",
    category: { vi: "Bắt đầu", en: "Getting started" },
    question: {
      vi: "Tôi nên bắt đầu sử dụng NovelOS từ đâu?",
      en: "Where should I start in NovelOS?",
    },
    answer: {
      vi: "Sau đăng nhập, bắt đầu ở Trang chủ. Chọn Tiếp tục viết để vào thẳng trình soạn thảo của project gần nhất, mở Dự án để chọn truyện khác, hoặc mở Ý tưởng nếu bạn muốn phát triển một ý tưởng mới thành project và dàn ý.",
      en: "After signing in, start on Home. Choose Continue writing to open the latest project's editor, open Projects to choose another story, or open Ideas to develop a new idea into a project and outline.",
    },
    keywords: ["bat dau su dung app du an y tuong new project getting started"],
  },
  {
    id: "choose-project-mode",
    category: { vi: "Dự án", en: "Projects" },
    question: {
      vi: "Nên dùng project Local, Cloud hay cả hai?",
      en: "Should I use a Local project, a Cloud project, or both?",
    },
    answer: {
      vi: "Dùng Local khi muốn file trên máy là nguồn làm việc chính và cần filesystem hoặc Ollama. Dùng Cloud để mở dữ liệu trực tiếp trên tài khoản mà không cần chọn thư mục. Chỉ kết nối cả hai khi muốn đồng bộ; hai phía vẫn hoạt động độc lập.",
      en: "Use Local when files on your device are the primary working source and you need filesystem or Ollama access. Use Cloud to open account data directly without selecting a folder. Connect both only when you want to sync; each side remains independently usable.",
    },
    keywords: ["local only cloud only che do project thu muc ollama mode"],
  },
  {
    id: "restore-workspace",
    category: { vi: "Dự án", en: "Projects" },
    question: {
      vi: "Tại sao tải lại trang lại hỏi quyền Workspace?",
      en: "Why does reloading the page ask for Workspace permission?",
    },
    answer: {
      vi: "NovelOS tự mở lại Workspace đã nhớ nếu trình duyệt vẫn cấp quyền đọc/ghi. Khi trình duyệt chuyển quyền về trạng thái cần hỏi, hãy bấm Workspace gần đây và cấp lại một lần; trang web không được phép tự bật hộp xin quyền khi tải lại.",
      en: "NovelOS reopens a remembered Workspace automatically while the browser keeps read/write permission granted. If permission returns to a prompt state, select the recent Workspace and grant it once; websites cannot open that permission prompt automatically during reload.",
    },
    keywords: [
      "refresh reload mo lai workspace permission quyen thu muc gan day",
    ],
  },
  {
    id: "connect-local-cloud",
    category: { vi: "Dự án", en: "Projects" },
    question: {
      vi: "Làm sao kết nối một Local Workspace với Cloud project?",
      en: "How do I connect a Local Workspace to a Cloud project?",
    },
    answer: {
      vi: "Trong project, mở Source & Sync từ thanh bên hoặc chip trạng thái trên header. Chọn hoặc tạo Local Workspace, chọn Cloud project rồi bấm kết nối. Kết nối chỉ ghép hai đầu dữ liệu; nội dung chỉ được sao chép sau khi bạn chọn hướng, xem Preview và chạy Sync.",
      en: "Inside a project, open Source & Sync from the sidebar or the header status chip. Select or create a Local Workspace, choose a Cloud project, then connect them. Connecting only pairs the endpoints; content is copied only after you choose a direction, preview, and run Sync.",
    },
    keywords: ["ket noi lien ket local cloud workspace sync o dau"],
  },
  {
    id: "story-workflow",
    category: { vi: "Sáng tác", en: "Writing" },
    question: {
      vi: "Quy trình từ ý tưởng đến một chương hoàn chỉnh là gì?",
      en: "What is the workflow from an idea to a finished chapter?",
    },
    answer: {
      vi: "Tác giả không bị khóa thứ tự: có thể viết trực tiếp rồi bổ sung dàn ý sau. Khi AI làm, L2 phải dựa trên L1 CURRENT đã duyệt, L3 dựa trên L2 đã duyệt; AI chỉ lập chương và viết khi dàn ý tham chiếu đã duyệt. Bản chương AI tạo vào Raw để duyệt trước khi phát hành.",
      en: "Authors are free to write directly and add an outline later. For AI work, L2 requires an approved CURRENT L1, L3 requires an approved L2, and AI may plan or write chapters only from approved outline nodes. AI chapter output goes to Raw for approval before publication.",
    },
    keywords: [
      "quy trinh sang tac workflow y tuong dan y blueprint chapter raw draft ready",
    ],
  },
  {
    id: "chapter-list-and-editor",
    category: { vi: "Sáng tác", en: "Writing" },
    question: {
      vi: "Làm sao tạo danh sách chương và bắt đầu viết chương?",
      en: "How do I create a chapter list and start writing?",
    },
    answer: {
      vi: "Tác giả có thể tự mở Soạn thảo và viết chương rồi bổ sung danh sách sau. Khi AI tạo danh sách chương, các thẻ chương phải gắn với node dàn ý CURRENT đã duyệt và đủ chi tiết. Danh sách chương không có trạng thái Active; bản Public của nội dung chương mới được đưa lên web.",
      en: "Authors can open the editor and write chapters before adding a chapter list. AI generated chapter cards must link to approved, sufficiently detailed CURRENT outline nodes. The chapter list has no Active state; the Public chapter version is what appears on the reader site.",
    },
    keywords: [
      "tao danh sach chuong viet chuong soan thao chapter list editor chapter card",
    ],
  },
  {
    id: "raw-draft-ready",
    category: { vi: "Sáng tác", en: "Writing" },
    question: {
      vi: "Raw, Draft và Ready khác nhau thế nào?",
      en: "What is the difference between Raw, Draft, and Ready?",
    },
    answer: {
      vi: "Trong Local Workspace, Raw, Draft và Ready vẫn là các mốc biên tập. Với bản chi tiết chương trên Cloud, Raw, Approved và Public là ba version riêng: duyệt tạo bản Approved từ Raw; phát hành tạo bản Public từ Approved. Raw luôn được giữ lại.",
      en: "In the Local Workspace, Raw, Draft, and Ready remain editing milestones. For Cloud chapter content, Raw, Approved, and Public are separate versions: approval clones Raw into Approved, and publication clones Approved into Public. Raw is retained.",
    },
    keywords: ["raw draft ready reset raw ban thao phien ban active"],
  },
  {
    id: "review-ai-proposals",
    category: { vi: "AI", en: "AI" },
    question: {
      vi: "Tôi duyệt nội dung hoặc thay đổi do AI đề xuất ở đâu?",
      en: "Where do I review content or changes proposed by AI?",
    },
    answer: {
      vi: "Trong project, mở Duyệt bản thảo. Chọn GPT Review để xem proposal, Raw để xem đầu ra gốc, hoặc Phiên bản để kiểm tra Draft/Ready và thay đổi source. Mặc định AI không tự chốt Canon; chỉ cơ chế tự duyệt hẹp cho outline/danh sách chương mới chạy khi chủ project chủ động cấp quyền.",
      en: "Inside a project, open Review. Choose GPT Review for proposals, Raw for original output, or Versions for Draft/Ready and source changes. AI does not settle Canon by default; only the narrow outline/chapter-list self-approval mode runs when the project owner explicitly grants it.",
    },
    keywords: ["duyet ai gpt proposal ban va patch review chap thuan"],
  },
  {
    id: "canon-and-knowledge",
    category: { vi: "Tri thức", en: "Knowledge" },
    question: {
      vi: "Làm sao thêm tài liệu mà không làm sai Canon?",
      en: "How do I add reference material without corrupting Canon?",
    },
    answer: {
      vi: "Mở Kho tri thức để nhập Markdown hoặc tài liệu nguồn, kiểm tra phân loại và nội dung đề xuất rồi mới lưu vào đúng source. Tài liệu tham khảo và kết quả import không tự trở thành Canon; Canon chỉ đổi sau khi tác giả chủ động duyệt và lưu.",
      en: "Open Knowledge base to import Markdown or source documents, review the classification and proposed content, then save it to the correct source. References and import results do not become Canon automatically; Canon changes only after the author explicitly reviews and saves them.",
    },
    keywords: [
      "canon kho tri thuc import tai lieu markdown source nhan vat worldbuilding",
    ],
  },
  {
    id: "configure-ai",
    category: { vi: "AI", en: "AI" },
    question: {
      vi: "Cài đặt Ollama, model AI hoặc API key ở đâu?",
      en: "Where do I configure Ollama, AI models, or API keys?",
    },
    answer: {
      vi: "Mở Cấu hình AI trong đúng project để cấu hình Ollama, model hoặc provider remote. NovelOS được cài từ ChatGPT Apps trên web, đăng nhập bằng tài khoản NovelOS và chỉ thấy các project thuộc tác giả; project không còn màn hình cấu hình GPT hoặc plugin riêng. Tính năng dùng Ollama hoặc filesystem cần Local project và chỉ xin quyền khi bạn thực sự sử dụng.",
      en: "Install NovelOS from ChatGPT Apps on the web; it signs in with the NovelOS account and sees only that author's projects. Open AI configuration in the relevant project to configure Ollama, models, or remote providers. Projects no longer have separate GPT or plugin configuration. Ollama and filesystem features require a Local project and request permission only when actually used.",
    },
    keywords: ["cai dat ollama model ai api key provider settings cau hinh"],
  },
  {
    id: "local-to-cloud-sync",
    category: { vi: "Đồng bộ", en: "Sync" },
    question: {
      vi: "Làm sao đưa thay đổi mới từ Local lên Cloud?",
      en: "How do I send new Local changes to Cloud?",
    },
    answer: {
      vi: "Sau khi đã kết nối hai phía, chọn Local → Cloud, bấm Preview thay đổi và kiểm tra danh sách. Tiếp tục với Sync phần không conflict; ở hướng này Local là nguồn cập nhật. NovelOS sẽ cảnh báo khi Local còn thay đổi chưa đồng bộ.",
      en: "After connecting both sides, choose Local → Cloud, preview the changes, and review the list. Continue with Sync non-conflicting changes; Local is the update source in this direction. NovelOS warns you when Local still has unsynced changes.",
    },
    keywords: [
      "dong bo len cloud local to cloud upload thay doi moi preview chua sync",
    ],
  },
  {
    id: "cloud-to-local-sync",
    category: { vi: "Đồng bộ", en: "Sync" },
    question: {
      vi: "Làm sao tải dữ liệu Cloud về Local hoặc đồng bộ hai chiều?",
      en: "How do I download Cloud data to Local or sync both ways?",
    },
    answer: {
      vi: "Chọn Cloud → Local khi Cloud là nguồn cập nhật, sau đó xem Preview trước khi Sync. Chỉ dùng Hai chiều khi cả hai phía đều có thay đổi cần giữ. Đồng bộ một chiều sẽ truyền thao tác xóa của file đã từng sync nếu đầu đích chưa đổi, nhưng không xóa record chưa từng liên kết chỉ tồn tại ở đầu đích.",
      en: "Choose Cloud → Local when Cloud is the update source, then preview before syncing. Use Bidirectional only when both sides contain changes you need to preserve. One-way sync propagates deletion of a previously synced file when the target is unchanged, but keeps unlinked records that exist only at the destination.",
    },
    keywords: [
      "tai ve cloud to local download hai chieu bidirectional reconcile",
    ],
  },
  {
    id: "resolve-sync-problems",
    category: { vi: "Đồng bộ", en: "Sync" },
    question: {
      vi: "Làm sao biết Sync đã xong và xử lý conflict hoặc lỗi?",
      en: "How do I know Sync finished and resolve conflicts or errors?",
    },
    answer: {
      vi: "Khi chạy, NovelOS hiển thị tiến độ và record đang xử lý; khi kết thúc sẽ báo số thành công, conflict, partial và lỗi. Với conflict, mở Conflict Inbox để so sánh BASE, LOCAL, CLOUD rồi chọn một bản hoặc sửa Merged result. Payload lớn được tự chia nhỏ; nếu còn partial hoặc lỗi, xem record thất bại, sửa nguyên nhân rồi chạy lại.",
      en: "During sync, NovelOS shows progress and the current record; on completion it reports successes, conflicts, partials, and failures. For a conflict, open Conflict Inbox, compare BASE, LOCAL, and CLOUD, then choose a copy or edit the merged result. Large payloads are split automatically; if partials or errors remain, inspect the failed record, fix the cause, and retry.",
    },
    keywords: [
      "sync xong loading progress conflict xung dot merge base local cloud loi partial request too large",
    ],
  },
  {
    id: "publish-chapter",
    category: { vi: "Phát hành", en: "Publishing" },
    question: {
      vi: "Làm sao đưa một chương đã duyệt lên website hoặc kênh phát hành?",
      en: "How do I publish an approved chapter to a website or channel?",
    },
    answer: {
      vi: "Trong Draft / Ready, chốt bản Draft đã duyệt thành Ready và chọn đúng Ready làm Active. Sau đó mở Phát hành đa kênh, cấu hình URL hoặc kênh cần dùng trong Cài đặt nếu còn thiếu, rồi thực hiện phát hành. Raw và Draft không được đưa trực tiếp lên web.",
      en: "In Draft / Ready, finalize the reviewed Draft as Ready and select the correct Ready version as Active. Then open Multi-channel publishing, configure any missing URL or channel in Settings, and publish. Raw and Draft are never sent directly to the website.",
    },
    keywords: [
      "phat hanh dang chuong publish website channel active ready web",
    ],
  },
  {
    id: "studio-access",
    category: { vi: "Quyền", en: "Permissions" },
    question: {
      vi: "Reader có được đăng nhập NovelOS Studio không?",
      en: "Can a reader sign in to NovelOS Studio?",
    },
    answer: {
      vi: "Không. Reader chỉ đăng nhập website truyện. Khi reader thử vào NovelOS Studio, hệ thống tạo một yêu cầu quyền tác giả và chặn toàn bộ workspace; admin duyệt yêu cầu trong Cài đặt → Người dùng để chuyển tài khoản thành editor. Chỉ editor và admin được vào Studio.",
      en: "No. Readers sign in only to the story website. If a reader tries to enter NovelOS Studio, the system creates an author access request and blocks the workspace; an admin reviews it under Settings → Users to promote the account to editor. Only editors and admins can enter Studio.",
    },
    keywords: [
      "reader editor admin dang nhap studio xin quyen tac gia phan quyen user settings",
    ],
  },
  {
    id: "assign-owner",
    category: { vi: "Quyền", en: "Permissions" },
    question: {
      vi: "Ai được gán project chưa có tác giả cho một tài khoản?",
      en: "Who can assign an ownerless project to an account?",
    },
    answer: {
      vi: "Chỉ admin được thực hiện. Mở Quản trị → Dự án, chọn một Cloud project chưa có chủ sở hữu và một tác giả đang hoạt động rồi xác nhận. Reader và editor không thấy khu vực này; API cũng từ chối nếu họ gọi trực tiếp. Project đã có owner không thể đổi chủ bằng thao tác gán này.",
      en: "Only an admin can do this. Open Admin → Projects, select an ownerless Cloud project and an active author, then confirm. Readers and editors do not see this area, and the API rejects direct requests. A project that already has an owner cannot be reassigned through this action.",
    },
    keywords: ["owner author admin claim gan tac gia chu so huu quyen"],
  },
];

const SYNC_FAQS = ["connect-local-cloud", "local-to-cloud-sync", "cloud-to-local-sync", "resolve-sync-problems"];
const PROJECT_FAQS = {
  overview: ["story-workflow", "choose-project-mode", "chapter-list-and-editor"],
  plan: ["story-workflow", "chapter-list-and-editor", "canon-and-knowledge"],
  write: ["chapter-list-and-editor", "raw-draft-ready", "configure-ai"],
  review: ["review-ai-proposals", "raw-draft-ready", "canon-and-knowledge"],
  publish: ["publish-chapter", "raw-draft-ready"],
  knowledge: ["canon-and-knowledge", "review-ai-proposals"],
  bible: ["canon-and-knowledge", "story-workflow"],
  quality: ["canon-and-knowledge", "review-ai-proposals"],
  skills: ["canon-and-knowledge", "configure-ai"],
  "source-sync": SYNC_FAQS,
  statistics: ["story-workflow", "chapter-list-and-editor"],
  "ai-config": ["configure-ai", "review-ai-proposals"],
  settings: ["configure-ai", "studio-access"],
};
const CLOUD_TABS = {
  editor: "write", outline: "plan", ideas: "plan", plans: "plan",
  reviews: "review", raw: "review", drafts: "review", publishing: "publish",
  source: "knowledge", style: "knowledge", state: "bible", worldHistory: "bible",
  timeline: "bible", foreshadowing: "bible", audits: "quality", structure: "quality",
  sync: "source-sync", aiConfig: "ai-config",
  statistics: "statistics", settings: "settings", overview: "overview",
};

export function filterHelpFaqsForRoute(faqs, href) {
  const url = new URL(href, "https://novelos.local");
  const path = url.pathname.replace(/\/$/u, "") || "/";
  let ids;
  if (path === "/") ids = ["getting-started", "choose-project-mode", "studio-access"];
  else if (path === "/dashboard") ids = ["getting-started", "story-workflow", "choose-project-mode"];
  else if (path === "/projects") ids = ["choose-project-mode", "connect-local-cloud"];
  else if (path === "/ideas") ids = ["getting-started", "story-workflow"];
  else if (path === "/workspace-sync") ids = SYNC_FAQS;
  else if (path === "/admin/users") ids = ["studio-access"];
  else if (path === "/admin/projects") ids = ["assign-owner"];
  else if (path === "/guide") ids = ["story-workflow", "chapter-list-and-editor", "raw-draft-ready"];
  else if (path.startsWith("/admin/skills")) ids = PROJECT_FAQS.skills;
  else if (path.startsWith("/settings")) ids = ["studio-access", "configure-ai"];
  else if (path.startsWith("/projects/")) {
    const destination = path.split("/")[3] || CLOUD_TABS[url.searchParams.get("tab")] || "overview";
    ids = PROJECT_FAQS[destination] ?? PROJECT_FAQS.overview;
  } else ids = ["getting-started", "choose-project-mode", "studio-access"];

  const byId = new Map(faqs.map((faq) => [faq.id, faq]));
  return ids.map((id) => byId.get(id)).filter(Boolean);
}

export function searchHelpFaqs(faqs, query, language) {
  const normalizedQuery = normalize(query);
  if (!normalizedQuery) return faqs;
  const tokens = normalizedQuery.split(/\s+/u);
  return faqs
    .map((faq, index) => {
      const question = normalize(faq.question[language]);
      const keywords = normalize(faq.keywords.join(" "));
      const haystack = `${question} ${normalize(faq.answer[language])} ${keywords}`;
      const matches = tokens.every((token) => haystack.includes(token));
      const score = keywords.includes(normalizedQuery)
        ? 100
        : question.includes(normalizedQuery)
          ? 50
          : 0;
      return { faq, index, matches, score };
    })
    .filter((row) => row.matches)
    .sort((left, right) => right.score - left.score || left.index - right.index)
    .map((row) => row.faq);
}

function normalize(value) {
  return String(value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/gu, "")
    .replace(/đ/gu, "d")
    .replace(/Đ/gu, "D")
    .toLowerCase()
    .trim();
}
