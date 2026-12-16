/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_KAIRO_MODE?: "mock" | "http";
  readonly VITE_KAIRO_TOKEN?: string;
  readonly VITE_PROJECT_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
