/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_KAIRO_MODE?: "mock" | "http";
  readonly VITE_KAIRO_TOKEN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
