import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, ".", "");
  const runtimeEnv =
    (
      globalThis as {
        process?: { env?: Record<string, string | undefined> };
      }
    ).process?.env ?? {};
  const deepseekKey =
    runtimeEnv.DEEPSEEK_API_KEY?.trim() || env.DEEPSEEK_API_KEY?.trim();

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
    plugins: [
      react(),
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
          start_url: "/",
          scope: "/",
          icons: [
            { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
            { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
            { src: "pwa-512x512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }
          ]
        }
      })
    ],
    define: {
      __DEEPSEEK_ENABLED__: JSON.stringify(Boolean(deepseekKey))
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
