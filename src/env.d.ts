/// <reference types="astro/client" />

interface ImportMetaEnv {
  readonly PUBLIC_API1_BASE_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
