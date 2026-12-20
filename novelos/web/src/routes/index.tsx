import { createFileRoute } from "@tanstack/react-router";
import { LandingPage } from "@/modules/auth/presentation/pages/LandingPage";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Từ một ý tưởng đến cả một thế giới · NovelOS" },
      {
        name: "description",
        content:
          "Từ một ý tưởng đến cả một thế giới. NovelOS đồng hành cùng tác giả viết truyện dài mà không đánh mất tính nhất quán, chiều sâu nhân vật hay quyền quyết định.",
      },
    ],
    links: [
      {
        rel: "preload",
        href: "/fonts/landing/playfair-display-normal-700-latin.woff2",
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
      {
        rel: "preload",
        href: "/fonts/landing/playfair-display-italic-600-latin.woff2",
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
      {
        rel: "preload",
        href: "/fonts/landing/be-vietnam-pro-normal-400-latin.woff2",
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
      {
        rel: "preload",
        href: "/fonts/landing/be-vietnam-pro-normal-700-latin.woff2",
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
      {
        rel: "preload",
        href: "/fonts/landing/jetbrains-mono-normal-600-latin.woff2",
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
    ],
  }),
  component: LandingPage,
});
