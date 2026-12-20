/**
 * Landing / Creative Office integration test.
 *
 * The Creative Office Simulator lives at the center of the landing page,
 * replacing the former constellation map (spec: landing integration).
 * The hero copy itself is pinned by landing-core-promise.test.mjs.
 */
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const heroSource = await readFile(new URL("./components/LandingHero.tsx", import.meta.url), "utf8");
const assetsSource = await readFile(
  new URL("./components/landing-assets.ts", import.meta.url),
  "utf8",
);
const stitchCss = await readFile(new URL("./pages/landing-stitch.css", import.meta.url), "utf8");
const corePromiseCss = await readFile(
  new URL("./pages/landing-core-promise.css", import.meta.url),
  "utf8",
);
const originStoryCss = await readFile(
  new URL("./pages/landing-origin-story.css", import.meta.url),
  "utf8",
);
const outcomesCss = await readFile(
  new URL("./pages/landing-outcomes.css", import.meta.url),
  "utf8",
);

test("the hero renders the Creative Office at its center", () => {
  assert.match(
    heroSource,
    /import \{ OfficeCanvas \} from "@\/modules\/creative-office\/presentation\/OfficeCanvas"/u,
  );
  // The landing page is an advertising showcase: it must render the ambient
  // landing variant — never the bare component, which defaults to the full
  // studio variant (demo banner, step list, manual controls).
  assert.match(heroSource, /<OfficeCanvas variant="landing" \/>\n/u);
  assert.doesNotMatch(heroSource, /<OfficeCanvas \/>\n/u);
  assert.match(heroSource, /landing-stitch-office/u);
});

test("the constellation map is fully gone from the hero", () => {
  assert.doesNotMatch(heroSource, /stitchAstrolabe/u);
  assert.doesNotMatch(heroSource, /useLandingDemoMedia/u);
  assert.doesNotMatch(heroSource, /landing-stitch-demo/u);
  assert.doesNotMatch(assetsSource, /stitchAstrolabe/u);
  assert.doesNotMatch(stitchCss, /landing-stitch-demo/u);
  assert.match(stitchCss, /\.landing-stitch-office \{/u);
});

test("the hero keeps its background art and copy", () => {
  assert.match(heroSource, /LANDING_STITCH_ASSETS\.stitchHero/u);
  assert.match(assetsSource, /stitchHero/u);
  assert.match(heroSource, /Bắt đầu với một ý tưởng\./u);
});

test("the office section is fullwidth and carries no heading block", () => {
  // The office sits outside the hero content column (fullwidth, directly
  // under the copy). Its name hangs INSIDE the canvas as a signboard
  // (OfficeCanvas renders it), so there is no heading block above the
  // frame and no tilt/float 3D effects on the section.
  assert.match(stitchCss, /\.landing-stitch-office \{ position: relative; z-index: 2; width: 100%;/u);
  assert.doesNotMatch(stitchCss, /landing-stitch-office__heading/u);
  assert.doesNotMatch(stitchCss, /landing-stitch-office__tilt/u);
  assert.doesNotMatch(stitchCss, /landing-stitch-office__float/u);
  assert.doesNotMatch(stitchCss, /landing-stitch-office__stage/u);
  assert.doesNotMatch(stitchCss, /landing-stitch-office__glow/u);
  assert.doesNotMatch(stitchCss, /landing-reveal/u);
  assert.doesNotMatch(stitchCss, /office-float/u);
  assert.doesNotMatch(stitchCss, /animation-timeline: view\(\)/u);
  assert.doesNotMatch(heroSource, /landing-stitch-office__heading/u);
  assert.doesNotMatch(heroSource, /--office-tilt-x/u);
  assert.doesNotMatch(heroSource, /--office-tilt-y/u);
  // The frame selector is the plain section child again (no tilt wrapper).
  assert.match(stitchCss, /\.landing-stitch-office > section \{/u);
  // A legend row under the frame: quick facts about the model.
  assert.match(heroSource, /landing-stitch-office__legend/u);
  assert.match(heroSource, /10 phòng ban · đại sảnh · 4 khối/u);
  assert.match(heroSource, /1 người đưa yêu cầu = 1 lượt việc/u);
  assert.match(heroSource, /Chạy hoàn toàn trên trình duyệt/u);
  assert.match(stitchCss, /\.landing-stitch-office__legend \{/u);
});

test("anchor jumps land below the sticky header", () => {
  // Section titles were half covered by the 64px fixed header (and
  // different sections landed inconsistently). Scroll padding on the
  // document covers every anchor, whatever element carries the id.
  assert.match(stitchCss, /html \{ scroll-padding-top: 88px; \}/u);
});

test("the footer is grouped, not a single dim row", () => {
  assert.match(stitchCss, /\.landing-footer__nav-groups \{/u);
  assert.match(stitchCss, /\.landing-footer__tagline \{/u);
});

test("the office canvas is fullwidth and the request buttons match the theme", () => {
  // The office is fullwidth now (no 1600px cap); the hero copy column is
  // back to the standard 1280px.
  assert.match(stitchCss, /\.landing-stitch-office \{ position: relative; z-index: 2; width: 100%;/u);
  assert.match(
    stitchCss,
    /\.landing-stitch-hero \.landing-hero__content \{[^}]*width: min\(1280px, calc\(100% - 32px\)\)/u,
  );
  // The three request buttons are dark scholar-panel pills with a gold edge.
  assert.match(stitchCss, /\.landing-stitch-request-bar \{/u);
  assert.match(stitchCss, /\.landing-stitch-request-btn \{/u);
  assert.match(stitchCss, /\.landing-stitch-request-btn:hover \{/u);
  assert.match(stitchCss, /\.landing-stitch-request-btn:focus-visible \{/u);
});

test("the office blends into the page and section separators stay soft", () => {
  // The office is part of the page, not a card pasted onto it: the
  // landing frame carries no border, radius, shadow or panel background.
  assert.match(
    stitchCss,
    /\.landing-stitch-office > section \{ border: 0; border-radius: 0; background: transparent; box-shadow: none; \}/u,
  );
  // The request bar has no dividing line or band of its own.
  assert.match(
    stitchCss,
    /\.landing-stitch-request-bar \{ border-top: 0; background: transparent; \}/u,
  );
  // No hard line under the hero or around the final CTA.
  assert.match(stitchCss, /\.landing-stitch-hero \{[^}]*border-bottom: none;/u);
  assert.match(
    stitchCss,
    /\.landing-stitch-final \{ border-top: 0; border-bottom: 0;/u,
  );
  // The sections after the hero carry no hard dividing lines either.
  assert.doesNotMatch(corePromiseCss, /\.landing-idea-promise \{[^}]*border-block:/u);
  assert.doesNotMatch(originStoryCss, /\.landing-origin-story \{[^}]*border-bottom:/u);
  assert.doesNotMatch(outcomesCss, /\.landing-outcomes__section \{[^}]*border-bottom:/u);
});
