/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_KAIRO_MODE?: "mock" | "http";
  readonly VITE_KAIRO_TOKEN?: string;
  readonly VITE_PROJECT_URL?: string;
  readonly VITE_PUBLIC_SITE?: "1";
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
