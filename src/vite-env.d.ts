/// <reference types="vite/client" />

// Only non-secret settings are read at build time. Provider keys are entered in Settings
// (stored on the phone) because anything read here ends up in the public bundle.
interface ImportMetaEnv {
  readonly VITE_SARVAM_STT_MODEL?: string;
  readonly VITE_SARVAM_TTS_MODEL?: string;
  readonly VITE_SARVAM_SPEAKER?: string;
  readonly VITE_ANTHROPIC_MODEL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** The .env SARVAM_API_KEY under `npm run dev` only; "" in every build and in tests (see vite.config.ts). */
declare const __DEV_SARVAM_KEY__: string;
