import path from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import { shouldIgnoreNovelOsWatchPath } from "./config/vite-watch-policy.js";

const webRoot = path.dirname(fileURLToPath(import.meta.url));
const novelOsRoot = path.resolve(webRoot, "..");

export default defineConfig(({ mode }) => {
  const production = mode === "production";

  return {
    root: webRoot,
    resolve: {
      alias: {
        "@": path.join(webRoot, "src"),
        "@engine": path.join(novelOsRoot, "engine"),
        "@story-markdown": path.join(novelOsRoot, "shared", "story-markdown"),
        "@novelos/root": novelOsRoot,
      },
      dedupe: [
        "react",
        "react-dom",
        "react/jsx-runtime",
        "react/jsx-dev-runtime",
      ],
      tsconfigPaths: true,
    },
    server: {
      host: "127.0.0.1",
      port: 5656,
      strictPort: true,
      fs: {
        allow: [novelOsRoot],
      },
      watch: {
        // Draft autosave/history are application data, not frontend source.
        // Watching these writes makes Vite/Nitro treat each autosave as a dev-file change
        // and can remount or fully reload the editor.
        ignored: (filePath) => shouldIgnoreNovelOsWatchPath(filePath),
      },
    },
    preview: {
      host: "127.0.0.1",
      port: 5656,
      strictPort: true,
    },
    plugins: [
      tailwindcss(),
      tanstackStart({
        importProtection: {
          behavior: "error",
          client: {
            files: ["**/*.server.ts"],
            specifiers: [
              "node:fs",
              "node:fs/promises",
              "node:path",
              "node:child_process",
            ],
          },
        },
        server: { entry: "server" },
      }),
      nitro({
        routeRules: {
          "/**": {
            headers: {
              "X-Content-Type-Options": "nosniff",
              "X-Frame-Options": "SAMEORIGIN",
              "Referrer-Policy": "strict-origin-when-cross-origin",
              "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
              ...(production
                ? { "Strict-Transport-Security": "max-age=31536000; includeSubDomains" }
                : {}),
            },
          },
        },
      }),
      react(),
    ],
  };
});
