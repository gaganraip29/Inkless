// Binding to the native "Echo" plugin (android/app/src/main/java/com/inkless/merahisaab/echo/EchoPlugin.kt).
// Only present inside the Android app; on the web every call is skipped (see isNative()).
import { Capacitor, registerPlugin, type PluginListenerHandle } from "@capacitor/core";

export type PodConn = "bluetooth-off" | "idle" | "scanning" | "connecting" | "connected" | "unsupported";

export interface PodState {
  state: PodConn;
  name?: string;
  address?: string;
  battery?: number | null;
  charging?: boolean;
  micFault?: boolean;
  linkOk?: boolean;
  saved?: boolean; // a pod is remembered and will reconnect
}

export interface FoundPod {
  address: string;
  name: string;
  rssi: number;
}

export type PodSpeech =
  | { phase: "listening" }
  | { phase: "transcribing"; seconds?: number }
  | { phase: "done"; text: string; engine: string; audio?: string } // audio: base64 16 kHz WAV (Test lab only)
  | { phase: "error"; error: string; engine?: string; audio?: string };

export interface NativeInfo {
  native: boolean;
  sdk: number;
  recognition: boolean;
  onDeviceRecognition: boolean;
  podVoice: boolean;
}

export interface EchoPlugin {
  getInfo(): Promise<NativeInfo>;
  setOptions(o: { lang?: string; sarvamKey?: string | null; keyterms?: string[]; capturePod?: boolean; capturePhone?: boolean }): Promise<void>;
  // Test lab: run a recording (base64 16 kHz WAV) through one engine: "auto" | "android" | "android-on-device"
  transcribeAudio(o: { audio: string; lang: string; engine: string }): Promise<{ text: string; engine: string; error?: string | null; ms: number }>;
  // Test lab: write a file to the app's cache in pieces, then open the share sheet for it
  fileWrite(o: { name: string; data: string; append: boolean }): Promise<void>;
  fileShare(o: { name: string; mime: string; title?: string }): Promise<void>;
  // "Send on WhatsApp": opens one person's chat with the message typed in (phone: digits with country code)
  openWhatsApp(o: { phone: string; text: string }): Promise<{ app: string }>;
  // Android's contact picker: one number, no contacts permission
  pickContact(): Promise<{ phone?: string; name?: string; cancelled?: boolean }>;
  // phone microphone
  startRecognition(o: { lang: string; preferOffline?: boolean }): Promise<void>;
  stopRecognition(): Promise<void>;
  abortRecognition(): Promise<void>;
  // speech output
  getVoices(): Promise<{ voices: { name: string; lang: string; local: boolean; installed?: boolean }[] }>;
  // Opens Android's own screens: "tts-install" = download voice data, "tts" = text-to-speech settings,
  // "voice-input" = voice input (where the offline speech-recognition languages are downloaded).
  openVoiceSetup(o: { what: "tts-install" | "tts" | "voice-input" }): Promise<{ opened: boolean }>;
  speak(o: { id: string; text: string; lang: string; voice?: string; rate?: number; pitch?: number }): Promise<{ id: string }>;
  stopSpeaking(): Promise<void>;
  // Echo Pod
  podScan(): Promise<void>;
  podStopScan(): Promise<void>;
  podConnect(o: { address: string; name: string }): Promise<void>;
  podDisconnect(): Promise<void>;
  podGetState(): Promise<PodState>;
  podListen(): Promise<void>;
  podStopListen(): Promise<void>;
  podFind(): Promise<void>;

  addListener(e: "recognition", fn: (ev: { type: "start" | "partial" | "final" | "error" | "audio" | "end"; text?: string; error?: string; audio?: string }) => void): Promise<PluginListenerHandle>;
  addListener(e: "tts", fn: (ev: { id: string; type: "start" | "end" | "error"; error?: string }) => void): Promise<PluginListenerHandle>;
  addListener(e: "podState", fn: (s: PodState) => void): Promise<PluginListenerHandle>;
  addListener(e: "podFound", fn: (ev: { devices: FoundPod[] }) => void): Promise<PluginListenerHandle>;
  addListener(e: "podSpeech", fn: (s: PodSpeech) => void): Promise<PluginListenerHandle>;
  addListener(e: "podButton", fn: (ev: { type: string }) => void): Promise<PluginListenerHandle>;
}

export const Echo = registerPlugin<EchoPlugin>("Echo");

export function isNative(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("Echo");
}
