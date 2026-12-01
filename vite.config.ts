import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import type { IncomingMessage, ServerResponse } from "node:http";
import { extractFileText } from "./server/file-extract.js";

function readJsonBody(request: IncomingMessage) {
  return new Promise<Record<string, unknown>>((resolve, reject) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
      if (body.length > 15 * 1024 * 1024) {
        reject(new Error("文件请求过大"));
        request.destroy();
      }
    });
    request.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("请求不是有效 JSON"));
      }
    });
    request.on("error", reject);
  });
}

function fileExtractMiddleware(
  request: IncomingMessage,
  response: ServerResponse
) {
  if (request.method !== "POST") {
    response.statusCode = 405;
    response.end("Method Not Allowed");
    return;
  }
  readJsonBody(request)
    .then((body) =>
      extractFileText({
        name: String(body.name ?? ""),
        mime: String(body.mime ?? ""),
        dataBase64: String(body.dataBase64 ?? "")
      })
    )
    .then((result) => {
      response.setHeader("Content-Type", "application/json; charset=utf-8");
      response.end(JSON.stringify(result));
    })
    .catch((error: Error) => {
      response.statusCode = 400;
      response.setHeader("Content-Type", "application/json; charset=utf-8");
      response.end(JSON.stringify({ error: error.message }));
    });
}

const fileExtractPlugin = {
  name: "file-extract-api",
  configureServer(server: {
    middlewares: {
      use: (
        path: string,
        handler: (request: IncomingMessage, response: ServerResponse) => void
      ) => void;
    };
  }) {
    server.middlewares.use("/api/files/extract", fileExtractMiddleware);
  },
  configurePreviewServer(server: {
    middlewares: {
      use: (
        path: string,
        handler: (request: IncomingMessage, response: ServerResponse) => void
      ) => void;
    };
  }) {
    server.middlewares.use("/api/files/extract", fileExtractMiddleware);
  }
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  const basePath = (() => {
    const value = env.VITE_BASE_PATH || "/";
    return value.endsWith("/") ? value : `${value}/`;
  })();
  const runtimeEnv =
    (
      globalThis as {
        process?: { env?: Record<string, string | undefined> };
      }
    ).process?.env ?? {};
  const deepseekKey =
    runtimeEnv.DEEPSEEK_API_KEY?.trim() || env.DEEPSEEK_API_KEY?.trim();
  const aiEnabled =
    Boolean(deepseekKey) ||
    env.VITE_AI_ENABLED?.trim().toLowerCase() === "true";

  const deepseekProxy = {
    "/api/deepseek": {
      target: "https://api.deepseek.com",
      changeOrigin: true,
      rewrite: (path: string) => path.replace(/^\/api\/deepseek/, ""),
      configure: (proxy: {
        on: (
          event: "proxyReq",
          handler: (proxyRequest: {
            setHeader: (name: string, value: string) => void;
          }) => void
        ) => void;
      }) => {
        proxy.on("proxyReq", (proxyRequest) => {
          if (deepseekKey) {
            proxyRequest.setHeader("Authorization", `Bearer ${deepseekKey}`);
          }
        });
      }
    }
  };

  return {
    base: basePath,
    build: {
      outDir: mode === "beta" ? "dist-beta" : "dist"
    },
    plugins: [
      react(),
      fileExtractPlugin,
      VitePWA({
        registerType: "prompt",
        injectRegister: null,
        includeAssets: ["favicon.png", "apple-touch-icon.png"],
        manifest: {
          name: "ADHD 自助工具",
          short_name: "ADHD 工具",
          description: "把 CBT 应对方法变成可执行的 ADHD 自助交互工具",
          lang: "zh-CN",
          theme_color: "#2f7df6",
          background_color: "#d9ecff",
          display: "standalone",
          start_url: basePath,
          scope: basePath,
          icons: [
            { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
            { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
            { src: "pwa-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
          ]
        }
      })
    ],
    define: {
      __DEEPSEEK_ENABLED__: JSON.stringify(aiEnabled)
    },
    server: {
      port: 4173,
      strictPort: false,
      allowedHosts: [".trycloudflare.com"],
      proxy: deepseekProxy
    },
    preview: {
      allowedHosts: [".trycloudflare.com"],
      proxy: deepseekProxy
    }
  };
});
