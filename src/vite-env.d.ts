/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly MODE: string;
  readonly VITE_AI_ENABLED?: string;
  readonly VITE_DEEPSEEK_API_BASE?: string;
  readonly VITE_FILES_EXTRACT_URL?: string;
  readonly VITE_BASE_PATH?: string;
  readonly VITE_STORAGE_PREFIX?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare const __DEEPSEEK_ENABLED__: boolean;
