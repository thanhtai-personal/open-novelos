import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const [
  heroSource,
  promiseSource,
  headerSource,
  closingSource,
  originSource,
  productSource,
  routeSource,
  pageSource,
] = await Promise.all([
  readFile(new URL("./components/LandingHero.tsx", import.meta.url), "utf8"),
  readFile(new URL("./components/IdeaToWorldPromise.tsx", import.meta.url), "utf8"),
  readFile(new URL("./components/LandingHeader.tsx", import.meta.url), "utf8"),
  readFile(new URL("./components/LandingClosingSections.tsx", import.meta.url), "utf8"),
  readFile(new URL("./components/LandingOriginStory.tsx", import.meta.url), "utf8"),
  readFile(new URL("./components/ProductStorySections.tsx", import.meta.url), "utf8"),
  readFile(new URL("../../../routes/index.tsx", import.meta.url), "utf8"),
  readFile(new URL("./pages/LandingPage.tsx", import.meta.url), "utf8"),
]);

test("landing leads with the idea-to-world promise in Vietnamese and English", () => {
  assert.match(heroSource, /Bắt đầu với một ý tưởng/u);
  assert.match(heroSource, /Give NovelOS an idea/u);
  assert.match(heroSource, /NovelOS cùng bạn dựng nên một thế giới đủ sâu/u);
  assert.match(heroSource, /a world deep enough to become the novel/u);
});

test("landing calls to action start from an idea and explain the transformation", () => {
  assert.match(heroSource, /Bắt đầu từ một ý tưởng/u);
  assert.match(heroSource, /Start with an idea/u);
  assert.match(heroSource, /href="#idea-to-world"/u);
  assert.match(closingSource, /Ý tưởng của bạn/u);
  assert.match(closingSource, /Your idea/u);
});

test("landing brand and metadata describe an idea-to-novel engine", () => {
  assert.match(headerSource, /IDEA TO NOVEL ENGINE/u);
  assert.match(routeSource, /Từ một ý tưởng đến cả một thế giới/u);
  assert.match(routeSource, /NovelOS đồng hành cùng tác giả viết truyện dài/u);
});

test("landing includes an explicit idea-to-world transformation section", () => {
  assert.match(pageSource, /IdeaToWorldPromise/u);
  assert.match(pageSource, /<IdeaToWorldPromise\s*\/>/u);
});

test("landing introduction explains what NovelOS gives authors without exposing product mechanics", () => {
  assert.match(heroSource, /theo đuổi truyện dài mà không đánh mất/u);
  assert.match(heroSource, /write long-form fiction without losing/u);
  assert.match(promiseSource, /NOVELOS LÀ GÌ/u);
  assert.match(promiseSource, /Nơi thế giới trong tiểu thuyết sống và lớn lên/u);
  assert.doesNotMatch(heroSource, /World Engine Live|Canon · nhân vật · thế lực/u);
  assert.doesNotMatch(promiseSource, /TIMELINE · STATE · THREADS/u);
  assert.doesNotMatch(promiseSource, /Outline, chương, scene/u);
});

test("landing tells the first-person origin story from an unmanageable novel to a media platform", () => {
  assert.match(pageSource, /LandingOriginStory/u);
  assert.match(pageSource, /<LandingOriginStory\s*\/>/u);
  assert.match(headerSource, /href: "#origin-story"/u);
  assert.match(originSource, /Tôi muốn viết một bộ truyện dài/u);
  assert.match(originSource, /không còn quản lý nổi/u);
  assert.match(originSource, /inkOS/u);
  assert.match(originSource, /kinh nghiệm đọc và viết truyện/u);
  assert.match(originSource, /xây dựng hệ thống phần mềm/u);
  assert.match(originSource, /nền tảng nội dung đa phương tiện/u);
});

test("origin story stays at brand level instead of describing internal architecture", () => {
  assert.match(originSource, /inkOS là một điểm tham khảo ban đầu/u);
  assert.doesNotMatch(originSource, /canon, timeline, memory, workflow/u);
  assert.doesNotMatch(originSource, /quyền phê duyệt như những phần của cùng một kiến trúc/u);
  assert.doesNotMatch(originSource, /hệ điều hành dành cho tiểu thuyết có thể hoạt động ra sao/u);
});

test("product story presents outcomes and vision instead of implementation details", () => {
  assert.match(productSource, /WHAT CHANGES FOR THE AUTHOR/u);
  assert.match(productSource, /Viết đường dài mà vẫn giữ được/u);
  assert.match(productSource, /YOUR VOICE · YOUR CHOICES · YOUR WORLD/u);
  assert.match(productSource, /Một thế giới sống có thể đi xa hơn một cuốn tiểu thuyết/u);

  for (const implementationDetail of [
    /Active Timeline/u,
    /Context Compiler/u,
    /Project-Scoped GPT/u,
    /API key/u,
    /Import Proposal/u,
    /chapter_timeline_projection/u,
    /World Progression Chain/u,
    /Khối 01/u,
  ]) {
    assert.doesNotMatch(productSource, implementationDetail);
  }
});

test("landing navigation, closing copy, and metadata stay focused on outcomes", () => {
  assert.match(headerSource, /href: "#media-platform"/u);
  assert.doesNotMatch(headerSource, /href: "#active-timeline"/u);
  assert.match(closingSource, /Đọc câu chuyện ra đời của NovelOS/u);
  assert.doesNotMatch(closingSource, /Active Timeline|Character Projection|Local Workspace|Cloud Workspace/u);
  assert.match(routeSource, /không đánh mất tính nhất quán, chiều sâu nhân vật hay quyền quyết định/u);
  assert.doesNotMatch(routeSource, /develop canon, characters, history, timeline/u);
});

test("landing presents the NovelOS GPT Plugin instead of legacy GPTs", () => {
  const landingSources = [
    headerSource,
    productSource,
    closingSource,
    pageSource,
  ].join("\n");

  assert.match(headerSource, /href: "#novelos-gpt-plugin"/u);
  assert.match(productSource, /id="novelos-gpt-plugin"/u);
  assert.match(productSource, /NovelOS GPT Plugin/u);
  assert.match(productSource, /đăng nhập bằng tài khoản NovelOS/u);
  assert.match(productSource, /Plugin chỉ được duyệt tài liệu sau khi tác giả xác nhận cấp quyền/u);
  assert.match(productSource, /không bao gồm từ chối hay công khai chương/u);
  assert.match(productSource, /VITE_NOVELOS_CHATGPT_APP_URL/u);
  assert.match(closingSource, /href="#novelos-gpt-plugin"/u);
  assert.doesNotMatch(landingSources, /\bGPTs\b/u);
});

test("Vietnamese landing copy uses natural phrasing instead of untranslated product jargon", () => {
  const vietnameseLandingSources = [
    heroSource,
    promiseSource,
    originSource,
    productSource,
    closingSource,
  ].join("\n");

  for (const unnaturalVietnameseCopy of [
    /Một công cụ viết dần trở thành một media platform/u,
    /một story world được tổ chức tốt/u,
    /NovelOS hướng tới một media platform nơi cùng một story world/u,
    /giữ những điều làm nên bản sắc câu chuyện ở cùng nhau/u,
    /Nhân vật có một hành trình liên tục/u,
    /Không đứng vào chỗ của họ/u,
    /Hàng trăm chương vẫn cùng một phương hướng/u,
  ]) {
    assert.doesNotMatch(vietnameseLandingSources, unnaturalVietnameseCopy);
  }

  assert.match(heroSource, /Khởi đầu từ ý tưởng/u);
  assert.match(promiseSource, /Hành trình nhân vật không bị đứt đoạn/u);
  assert.match(originSource, /thế giới truyện được xây dựng vững vàng/u);
  assert.match(productSource, /Nhân vật đổi thay mà vẫn là chính mình/u);
  assert.match(closingSource, /Tầm nhìn đa phương tiện/u);
});
