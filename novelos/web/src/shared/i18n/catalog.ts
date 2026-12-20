import type { UiLanguage } from "@/shared/i18n/ui-language";

export const UI_MESSAGES = {
  vi: {
    "language.choose": "Chọn ngôn ngữ giao diện",
    "language.vietnamese": "Tiếng Việt",
    "language.english": "English",
    "language.chinese": "中文",
    "language.korean": "한국어",
    "language.japanese": "日本語",
    "language.more": "Thêm ngôn ngữ",
    "analytics.privacy": "Cookie tùy chọn & quyền riêng tư",
    "analytics.description":
      "NovelOS xin phép sử dụng cookie và công nghệ lưu trữ tương tự cho mục đích đo lường sử dụng tùy chọn. Bạn có thể từ chối; chức năng chính vẫn hoạt động. Không gửi nội dung truyện hay API key.",
    "analytics.noThanks": "Từ chối cookie",
    "analytics.allow": "Cho phép cookie",
    "landing.eyebrow": "NovelOS · Từ ý tưởng đến tiểu thuyết",
    "landing.heroTitle": "Bắt đầu với một ý tưởng.",
    "landing.heroTitleSecond": "Cùng dựng nên cả một thế giới.",
    "landing.heroTitleThird": "Viết nên tiểu thuyết của bạn.",
    "landing.heroDescription":
      "Theo đuổi truyện dài mà không đánh mất tính nhất quán, chiều sâu nhân vật hay quyền quyết định của tác giả.",
    "landing.openNovelOs": "Mở NovelOS",
    "landing.startWriting": "Bắt đầu sáng tác",
    "landing.createAccount": "Tạo tài khoản",
    "landing.exploreStudio": "Khám phá thư phòng",
    "landing.localCloud": "Local & Cloud độc lập",
    "landing.syncActive": "Sync chủ động",
    "landing.aiAssistant": "AI chỉ là trợ thủ",
    "landing.enterRoom": "Mở thư phòng của bạn",
    "landing.beginPath": "BẮT ĐẦU HÀNH TRÌNH",
    "landing.finalTitle":
      "Khởi đầu bộ kỳ thư vĩ đại của riêng bạn ngay hôm nay.",
    "landing.finalDescription":
      "Bản thảo, canon và từng quyết định quan trọng đều nằm trong tay tác giả.",
    "landing.readRules": "Xem luật sáng tác",
    "landing.authorAuthority": "Tác giả giữ quyền quyết định cuối cùng.",
    "landing.rules": "Luật lệ",
    "landing.manuscript": "Bản thảo",
    "landing.livingWorld": "Thế giới sống",
    "landing.canon": "Canon",
    "landing.start": "Bắt đầu",
    "common.signIn": "Đăng nhập",
    "common.signOut": "Đăng xuất",
    "common.projects": "Dự án",
    "common.account": "Tài khoản",
    "common.save": "Lưu",
    "translation.unavailable": "Nội dung chưa có bản dịch",
    "assistant.launcherLabel": "Trợ lý AI",
    "assistant.launcherAria": "Mở trợ lý AI · kéo để di chuyển",
    "loading.badge": "Thế giới truyện đang thức giấc",
    "loading.subtitle": "Hệ điều hành sáng tác truyện dài",
    "loading.system": "NovelOS đang chuẩn bị không gian sáng tác…",
    "loading.world": "Đang khởi tạo thế giới truyện",
    "ai.cloudTitle": "AI Cloud · credit và BYOK",
    "ai.cloudSubtitle":
      "Ollama miễn phí chỉ ở Local Mode. Cloud dùng API key của bạn hoặc credit hệ thống.",
    "ai.platformBeta": "Credit hệ thống đang ở beta",
    "ai.platformFuture": "Credit hệ thống · tính năng sắp có",
    "ai.unstableWarning":
      "Hệ thống chưa ổn định; quy đổi/tính phí có thể không ổn định và hiện không khuyến khích sử dụng. Nếu có lỗi provider, usage hoặc billing, NovelOS không chịu trách nhiệm với số credit/token đã mua.",
    "ai.disabledWarning":
      "Tính năng đang tạm tắt an toàn vì server chưa cấu hình platform API key. Chưa thể mua hoặc dùng credit hệ thống; hãy dùng BYOK hoặc Ollama Local.",
    "ai.acceptRisk":
      "Tôi đã đọc, hiểu cảnh báo và chấp nhận rủi ro khi dùng credit hệ thống.",
    "ai.acknowledgementPending":
      "Xác nhận sẽ xuất hiện khi tính năng được bật.",
    "correctionLearning.title": "Kinh nghiệm sửa truyện",
    "correctionLearning.description":
      "Kho bằng chứng riêng tư để quản trị viên dùng AI đúc kết và cải thiện kỹ năng chung.",
    "correctionLearning.privateNotice":
      "Chỉ quản trị viên được đọc kho kinh nghiệm riêng tư này.",
    "correctionLearning.versionIndependent":
      "Kho này độc lập hoàn toàn với phiên bản tài liệu, thực thể và sơ đồ truyện.",
  },
  en: {
    "language.choose": "Choose interface language",
    "language.vietnamese": "Tiếng Việt",
    "language.english": "English",
    "language.chinese": "中文",
    "language.korean": "한국어",
    "language.japanese": "日本語",
    "language.more": "More languages",
    "analytics.privacy": "Optional cookies & privacy",
    "analytics.description":
      "NovelOS asks permission to use cookies and similar storage technologies for optional usage measurement. You can decline; core features still work. Story content and API keys are not sent.",
    "analytics.noThanks": "Decline cookies",
    "analytics.allow": "Allow optional cookies",
    "landing.eyebrow": "NovelOS · From idea to novel",
    "landing.heroTitle": "Give NovelOS an idea.",
    "landing.heroTitleSecond": "Together, we build its world.",
    "landing.heroTitleThird": "Write the novel only you can.",
    "landing.heroDescription":
      "Write long-form stories without losing continuity, character depth, or the author's final say.",
    "landing.openNovelOs": "Open NovelOS",
    "landing.startWriting": "Start writing",
    "landing.createAccount": "Create account",
    "landing.exploreStudio": "Explore the studio",
    "landing.localCloud": "Independent Local & Cloud",
    "landing.syncActive": "Author-controlled sync",
    "landing.aiAssistant": "AI is only an assistant",
    "landing.enterRoom": "Enter your writing room",
    "landing.beginPath": "BEGIN THE PATH",
    "landing.finalTitle": "Begin the great story only you can write.",
    "landing.finalDescription":
      "Manuscript, canon, and every important decision remain in the author's hands.",
    "landing.readRules": "Read writing rules",
    "landing.authorAuthority": "The author remains the final authority.",
    "landing.rules": "Rules",
    "landing.manuscript": "Manuscript",
    "landing.livingWorld": "Living world",
    "landing.canon": "Canon",
    "landing.start": "Start",
    "common.signIn": "Sign in",
    "common.signOut": "Sign out",
    "common.projects": "Projects",
    "common.account": "Account",
    "common.save": "Save",
    "translation.unavailable": "Translation unavailable",
    "assistant.launcherLabel": "AI assistant",
    "assistant.launcherAria": "Open AI assistant · drag to move",
    "loading.badge": "Living story worlds",
    "loading.subtitle": "Long-form fiction operating system",
    "loading.system": "NovelOS is preparing your writing space…",
    "loading.world": "Initializing the story world",
    "ai.cloudTitle": "Cloud AI · credits and BYOK",
    "ai.cloudSubtitle":
      "Ollama is free only in Local Mode. Cloud uses your API key or platform credits.",
    "ai.platformBeta": "Platform credits are in beta",
    "ai.platformFuture": "Platform credits · coming soon",
    "ai.unstableWarning":
      "The system is unstable; usage conversion/charging may be unstable and use is not recommended right now. NovelOS is not responsible for purchased credits/tokens if a provider, usage, or billing issue occurs.",
    "ai.disabledWarning":
      "This feature is safely disabled because the server has no platform API key configured. Platform credits cannot be purchased or used yet; use BYOK or Local Ollama.",
    "ai.acceptRisk":
      "I have read, understood, and accept the risk of using platform credits.",
    "ai.acknowledgementPending":
      "Acknowledgement will appear when the feature is enabled.",
    "correctionLearning.title": "Correction learning",
    "correctionLearning.description":
      "Private evidence for admins to synthesize and improve shared skills with AI.",
    "correctionLearning.privateNotice":
      "Only administrators can read this private evidence store.",
    "correctionLearning.versionIndependent":
      "This store is fully independent of document, entity, and story-graph versions.",
  },
  zh: {
    "language.choose": "选择界面语言",
    "language.vietnamese": "越南语",
    "language.english": "英语",
    "language.chinese": "中文",
    "language.korean": "韩语",
    "language.japanese": "日语",
    "language.more": "更多语言",
    "analytics.privacy": "可选 Cookie 与隐私",
    "analytics.description":
      "NovelOS 请求使用 Cookie 和类似存储技术进行可选的使用情况统计。你可以拒绝；核心功能仍可使用。不会发送故事内容或 API 密钥。",
    "analytics.noThanks": "拒绝 Cookie",
    "analytics.allow": "允许可选 Cookie",
    "landing.eyebrow": "NovelOS · 仙侠创作室",
    "landing.heroTitle": "创作中心。",
    "landing.heroTitleSecond": "执笔塑造天地。",
    "landing.heroTitleThird": "掌握每条世界观脉络。",
    "landing.heroDescription":
      "连接稿件、结构、世界观与审阅的长篇创作空间，让整个故事世界始终掌握在作者手中。",
    "landing.openNovelOs": "打开 NovelOS",
    "landing.startWriting": "开始创作",
    "landing.createAccount": "创建账户",
    "landing.exploreStudio": "探索创作室",
    "landing.localCloud": "Local 与 Cloud 独立运行",
    "landing.syncActive": "主动同步",
    "landing.aiAssistant": "AI 只是助手",
    "landing.enterRoom": "进入你的创作室",
    "landing.beginPath": "开始旅程",
    "landing.finalTitle": "今天就开始书写只属于你的伟大故事。",
    "landing.finalDescription":
      "稿件、世界观与每一个重要决定都掌握在作者手中。",
    "landing.readRules": "查看创作规则",
    "landing.authorAuthority": "作者保留最终决定权。",
    "landing.rules": "规则",
    "landing.manuscript": "稿件",
    "landing.livingWorld": "鲜活世界",
    "landing.canon": "世界观",
    "landing.start": "开始",
    "common.signIn": "登录",
    "common.signOut": "退出登录",
    "common.projects": "项目",
    "common.account": "账户",
    "common.save": "保存",
    "translation.unavailable": "暂无翻译",
    "assistant.launcherLabel": "AI 助手",
    "assistant.launcherAria": "打开 AI 助手 · 拖动以移动",
    "loading.badge": "故事世界正在苏醒",
    "loading.subtitle": "长篇小说创作系统",
    "loading.system": "NovelOS 正在准备创作空间…",
    "loading.world": "正在初始化故事世界",
    "ai.cloudTitle": "云端 AI · 积分与 BYOK",
    "ai.cloudSubtitle":
      "Ollama 仅在本地模式免费。云端使用你的 API 密钥或平台积分。",
    "ai.platformBeta": "平台积分处于测试阶段",
    "ai.platformFuture": "平台积分 · 即将推出",
    "ai.unstableWarning":
      "系统尚不稳定，使用量换算和计费可能不稳定，目前不建议使用。若出现供应商、用量或账单问题，NovelOS 不对已购买的积分或令牌负责。",
    "ai.disabledWarning":
      "由于服务器尚未配置平台 API 密钥，此功能已安全停用。暂时不能购买或使用平台积分，请使用 BYOK 或本地 Ollama。",
    "ai.acceptRisk": "我已阅读并理解警告，接受使用平台积分的风险。",
    "ai.acknowledgementPending": "功能启用后才会显示确认选项。",
    "correctionLearning.title": "修订经验",
    "correctionLearning.description":
      "供管理员使用 AI 提炼并改进共享技能的私有证据库。",
    "correctionLearning.privateNotice": "仅管理员可以读取此私有证据库。",
    "correctionLearning.versionIndependent":
      "此存储与文档、实体及故事图谱的版本完全独立。",
  },
  ko: {
    "language.choose": "인터페이스 언어 선택",
    "language.vietnamese": "베트남어",
    "language.english": "영어",
    "language.chinese": "중국어",
    "language.korean": "한국어",
    "language.japanese": "일본어",
    "language.more": "더 많은 언어",
    "analytics.privacy": "선택적 쿠키 및 개인정보",
    "analytics.description":
      "NovelOS는 선택적 사용량 측정을 위해 쿠키 및 유사한 저장 기술 사용 권한을 요청합니다. 거부해도 핵심 기능은 계속 사용할 수 있습니다. 이야기 내용이나 API 키는 전송하지 않습니다.",
    "analytics.noThanks": "쿠키 거부",
    "analytics.allow": "선택적 쿠키 허용",
    "landing.eyebrow": "NovelOS · 선협 창작 스튜디오",
    "landing.heroTitle": "창작의 중심.",
    "landing.heroTitleSecond": "세계를 빚는 붓.",
    "landing.heroTitleThird": "모든 캐논의 흐름을 결정하세요.",
    "landing.heroDescription":
      "원고, 구조, 캐논, 리뷰를 연결하고 이야기 세계를 작가의 통제 안에 두는 장편 창작 공간입니다.",
    "landing.openNovelOs": "NovelOS 열기",
    "landing.startWriting": "창작 시작",
    "landing.createAccount": "계정 만들기",
    "landing.exploreStudio": "스튜디오 둘러보기",
    "landing.localCloud": "Local과 Cloud 독립 운영",
    "landing.syncActive": "능동 동기화",
    "landing.aiAssistant": "AI는 보조자일 뿐입니다",
    "landing.enterRoom": "나의 창작실 열기",
    "landing.beginPath": "여정 시작",
    "landing.finalTitle":
      "오늘, 오직 당신만이 쓸 수 있는 위대한 이야기를 시작하세요.",
    "landing.finalDescription":
      "원고와 캐논, 모든 중요한 결정은 작가의 손에 남습니다.",
    "landing.readRules": "창작 규칙 보기",
    "landing.authorAuthority": "최종 결정권은 작가에게 있습니다.",
    "landing.rules": "규칙",
    "landing.manuscript": "원고",
    "landing.livingWorld": "살아 있는 세계",
    "landing.canon": "캐논",
    "landing.start": "시작",
    "common.signIn": "로그인",
    "common.signOut": "로그아웃",
    "common.projects": "프로젝트",
    "common.account": "계정",
    "common.save": "저장",
    "translation.unavailable": "번역이 없습니다",
    "assistant.launcherLabel": "AI 도우미",
    "assistant.launcherAria": "AI 도우미 열기 · 드래그하여 이동",
    "loading.badge": "이야기 세계가 깨어나는 중",
    "loading.subtitle": "장편 소설 창작 운영체제",
    "loading.system": "NovelOS가 창작 공간을 준비하고 있습니다…",
    "loading.world": "이야기 세계를 초기화하는 중",
    "ai.cloudTitle": "Cloud AI · 크레딧 및 BYOK",
    "ai.cloudSubtitle":
      "Ollama는 Local Mode에서만 무료입니다. Cloud에서는 API 키 또는 플랫폼 크레딧을 사용합니다.",
    "ai.platformBeta": "플랫폼 크레딧은 베타입니다",
    "ai.platformFuture": "플랫폼 크레딧 · 곧 출시",
    "ai.unstableWarning":
      "시스템이 아직 불안정하며 사용량 환산과 과금이 달라질 수 있어 현재 사용을 권장하지 않습니다. 공급자, 사용량 또는 결제 문제에 대해 NovelOS는 구매한 크레딧/토큰을 책임지지 않습니다.",
    "ai.disabledWarning":
      "서버에 플랫폼 API 키가 설정되지 않아 이 기능을 안전하게 비활성화했습니다. 아직 플랫폼 크레딧을 구매하거나 사용할 수 없습니다. BYOK 또는 Local Ollama를 사용하세요.",
    "ai.acceptRisk":
      "경고를 읽고 이해했으며 플랫폼 크레딧 사용 위험을 수락합니다.",
    "ai.acknowledgementPending": "기능이 활성화되면 확인 항목이 표시됩니다.",
    "correctionLearning.title": "수정 경험 학습",
    "correctionLearning.description":
      "관리자가 AI로 공용 기술을 도출하고 개선하는 비공개 근거 저장소입니다.",
    "correctionLearning.privateNotice":
      "이 비공개 근거 저장소는 관리자만 열람할 수 있습니다.",
    "correctionLearning.versionIndependent":
      "이 저장소는 문서, 엔터티, 스토리 그래프 버전과 완전히 독립적입니다.",
  },
  ja: {
    "language.choose": "表示言語を選択",
    "language.vietnamese": "ベトナム語",
    "language.english": "英語",
    "language.chinese": "中国語",
    "language.korean": "韓国語",
    "language.japanese": "日本語",
    "language.more": "その他の言語",
    "analytics.privacy": "任意 Cookie とプライバシー",
    "analytics.description":
      "NovelOS は任意の利用状況測定のため、Cookie と類似の保存技術の使用許可を求めます。拒否しても主要機能は利用できます。物語の内容や API キーは送信しません。",
    "analytics.noThanks": "Cookie を拒否",
    "analytics.allow": "任意の Cookie を許可",
    "landing.eyebrow": "NovelOS · 仙侠創作スタジオ",
    "landing.heroTitle": "創作の中心。",
    "landing.heroTitleSecond": "世界を描く筆。",
    "landing.heroTitleThird": "すべてのカノンの流れを定める。",
    "landing.heroDescription":
      "原稿、構成、カノン、レビューをつなぎ、物語の世界を作者の手の中に保つ長編創作空間です。",
    "landing.openNovelOs": "NovelOS を開く",
    "landing.startWriting": "創作を始める",
    "landing.createAccount": "アカウントを作成",
    "landing.exploreStudio": "スタジオを見る",
    "landing.localCloud": "Local と Cloud を独立運用",
    "landing.syncActive": "主体的な同期",
    "landing.aiAssistant": "AI はあくまで補助役",
    "landing.enterRoom": "あなたの創作室を開く",
    "landing.beginPath": "旅を始める",
    "landing.finalTitle": "今日、あなただけが書ける偉大な物語を始めよう。",
    "landing.finalDescription":
      "原稿、カノン、そして重要な決定はすべて作者の手にあります。",
    "landing.readRules": "創作ルールを見る",
    "landing.authorAuthority": "最終的な決定権は作者にあります。",
    "landing.rules": "ルール",
    "landing.manuscript": "原稿",
    "landing.livingWorld": "生きた世界",
    "landing.canon": "カノン",
    "landing.start": "始める",
    "common.signIn": "ログイン",
    "common.signOut": "ログアウト",
    "common.projects": "プロジェクト",
    "common.account": "アカウント",
    "common.save": "保存",
    "translation.unavailable": "翻訳がありません",
    "assistant.launcherLabel": "AIアシスタント",
    "assistant.launcherAria": "AIアシスタントを開く · ドラッグして移動",
    "loading.badge": "物語世界が目覚めています",
    "loading.subtitle": "長編小説の創作オペレーティングシステム",
    "loading.system": "NovelOS が創作空間を準備しています…",
    "loading.world": "物語世界を初期化しています",
    "ai.cloudTitle": "AI Cloud · クレジットと BYOK",
    "ai.cloudSubtitle":
      "Ollama は Local Mode のみ無料です。Cloud では API キーまたはプラットフォームクレジットを使用します。",
    "ai.platformBeta": "プラットフォームクレジットはベータ版です",
    "ai.platformFuture": "プラットフォームクレジット · 近日公開",
    "ai.unstableWarning":
      "システムはまだ安定しておらず、使用量の換算や請求が変動する可能性があるため、現在は利用を推奨しません。プロバイダー、使用量、請求に関する問題について、NovelOS は購入済みのクレジット/トークンを保証しません。",
    "ai.disabledWarning":
      "サーバーにプラットフォーム API キーが設定されていないため、この機能は安全に無効化されています。現在、プラットフォームクレジットの購入・利用はできません。BYOK または Local Ollama を使用してください。",
    "ai.acceptRisk":
      "警告を読み理解したうえで、プラットフォームクレジットを利用するリスクを承諾します。",
    "ai.acknowledgementPending": "機能が有効になると確認項目が表示されます。",
    "correctionLearning.title": "修正経験の学習",
    "correctionLearning.description":
      "管理者が AI で共有スキルを抽出・改善するための非公開エビデンス保管庫です。",
    "correctionLearning.privateNotice":
      "この非公開エビデンス保管庫を閲覧できるのは管理者のみです。",
    "correctionLearning.versionIndependent":
      "この保管庫は文書、エンティティ、ストーリーグラフのバージョン管理から完全に独立しています。",
  },
} satisfies Record<UiLanguage, Record<string, string>>;

export type UiMessageKey = keyof typeof UI_MESSAGES.vi;

type LegacyUiMessage = Partial<Record<Exclude<UiLanguage, "vi">, string>>;

import legacyEnglish from "@/shared/i18n/legacy-messages/en.json";
import legacyChinese from "@/shared/i18n/legacy-messages/zh.json";
import legacyKorean from "@/shared/i18n/legacy-messages/ko.json";
import legacyJapanese from "@/shared/i18n/legacy-messages/ja.json";

const legacyByLocale = {
  en: legacyEnglish as Record<string, string>,
  zh: legacyChinese as Record<string, string>,
  ko: legacyKorean as Record<string, string>,
  ja: legacyJapanese as Record<string, string>,
};

export const LEGACY_UI_MESSAGES: Record<string, LegacyUiMessage> =
  Object.fromEntries(
    Object.keys(legacyByLocale.en).map((key) => [
      key,
      {
        en: legacyByLocale.en[key],
        zh: legacyByLocale.zh[key],
        ko: legacyByLocale.ko[key],
        ja: legacyByLocale.ja[key],
      },
    ]),
  );

export function translateLegacyMessage(
  language: UiLanguage,
  vietnamese: string,
  english: string,
): string {
  if (language === "en") return english;
  if (language === "vi") return vietnamese;
  return LEGACY_UI_MESSAGES[vietnamese]?.[language] ?? english;
}

export function translateMessage(
  language: UiLanguage,
  key: UiMessageKey,
): string {
  return UI_MESSAGES[language][key] ?? UI_MESSAGES.vi[key] ?? UI_MESSAGES[language]["translation.unavailable"];
}
