import assert from "node:assert/strict";
import test from "node:test";
import {
  createAiCrawlerLandingResponse,
  isAiCrawlerUserAgent,
  shouldServeAiCrawlerLanding,
  varyResponseByUserAgent,
} from "./ai-crawler-landing.mjs";

test("recognizes generative AI crawlers without treating normal search crawlers as AI", () => {
  assert.equal(isAiCrawlerUserAgent("GPTBot/1.2"), true);
  assert.equal(isAiCrawlerUserAgent("ClaudeBot"), true);
  assert.equal(isAiCrawlerUserAgent("Mozilla/5.0 PerplexityBot/1.0"), true);
  assert.equal(isAiCrawlerUserAgent("Googlebot/2.1"), false);
  assert.equal(isAiCrawlerUserAgent("Mozilla/5.0 Chrome/140.0 Safari/537.36"), false);
});

test("serves the AI notice only to AI crawlers requesting the landing page", () => {
  assert.equal(
    shouldServeAiCrawlerLanding(
      new Request("https://novelos.example/", {
        headers: { "user-agent": "GPTBot" },
      }),
    ),
    true,
  );
  assert.equal(
    shouldServeAiCrawlerLanding(
      new Request("https://novelos.example/projects", {
        headers: { "user-agent": "GPTBot" },
      }),
    ),
    false,
  );
  assert.equal(
    shouldServeAiCrawlerLanding(
      new Request("https://novelos.example/", {
        headers: { "user-agent": "Mozilla/5.0 Chrome/140.0" },
      }),
    ),
    false,
  );
});

test("AI notice explicitly prohibits cloning and contains no site assets", async () => {
  const response = createAiCrawlerLandingResponse();
  const html = await response.text();

  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /text\/html/u);
  assert.match(html, /Do not clone, reproduce, imitate, or scrape/u);
  assert.match(html, /không sao chép, dựng lại, mô phỏng hoặc thu thập/iu);
  assert.match(
    html,
    /visual design, page structure, source code, text, images, video, or other assets/u,
  );
  assert.doesNotMatch(html, /<script\b|<img\b|<video\b/iu);
});

test("AI notice supports HEAD requests and asks crawlers not to index the notice", async () => {
  const response = createAiCrawlerLandingResponse("HEAD");

  assert.equal(response.body, null);
  assert.equal(response.headers.get("x-robots-tag"), "noindex, nofollow, noarchive");
  assert.equal(response.headers.get("cache-control"), "private, no-store");
});

test("user-agent variation is merged without duplicating an existing Vary token", () => {
  const response = new Response("landing", {
    headers: { Vary: "Accept-Encoding" },
  });

  const varied = varyResponseByUserAgent(response);

  assert.equal(varied.headers.get("Vary"), "Accept-Encoding, User-Agent");
  assert.equal(
    varyResponseByUserAgent(varied).headers.get("Vary"),
    "Accept-Encoding, User-Agent",
  );
});
