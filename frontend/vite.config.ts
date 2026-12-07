import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  const backendTarget = env.VITE_BACKEND_TARGET || "http://127.0.0.1:8765";
  const backendWsTarget = backendTarget.replace(/^http/, "ws");

  return {
    plugins: [react(), tailwindcss()],
    server: {
      host: "127.0.0.1",
      port: 5173,
      fs: {
        allow: [".", "../docs"],
      },
      proxy: {
        "/api": {
          target: backendTarget,
          changeOrigin: true,
        },
        "/ws": {
          target: backendWsTarget,
          ws: true,
        },
      },
    },
    build: {
      chunkSizeWarningLimit: 700,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (!id.includes("node_modules")) return undefined;
            if (id.includes("@xterm/")) return "vendor-xterm";
            if (
              id.includes("@codemirror/lang-") ||
              id.includes("@codemirror/legacy-modes") ||
              id.includes("@lezer/python") ||
              id.includes("@lezer/json") ||
              id.includes("@lezer/markdown") ||
              id.includes("@lezer/html") ||
              id.includes("@lezer/css") ||
              id.includes("@lezer/javascript") ||
              id.includes("@lezer/yaml")
            ) {
              return "vendor-codemirror-langs";
            }
            if (
              id.includes("@codemirror/") ||
              id.includes("@lezer/") ||
              id.includes("/codemirror/") ||
              id.includes("@replit/codemirror-vim") ||
              id.includes("style-mod") ||
              id.includes("w3c-keyname") ||
              id.includes("crelt") ||
              id.includes("@marijn/")
            ) {
              return "vendor-codemirror-core";
            }
            if (id.includes("lucide-react")) return "vendor-icons";
            if (id.includes("react-dom") || id.includes("/react/") || id.includes("scheduler")) {
              return "vendor-react";
            }
            return undefined;
          },
        },
      },
    },
    test: {
      environment: "jsdom",
      setupFiles: "./src/test/setup.ts",
      globals: true,
    },
  };
});
