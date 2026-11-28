/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SARVAM_API_KEY?: string;
  readonly VITE_SARVAM_STT_MODEL?: string;
  readonly VITE_SARVAM_TTS_MODEL?: string;
  readonly VITE_SARVAM_SPEAKER?: string;
  readonly VITE_ANTHROPIC_API_KEY?: string;
  readonly VITE_ANTHROPIC_MODEL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
