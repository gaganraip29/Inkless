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
  speakerMode?: boolean; // replies play on the pod speaker
  volume?: number; // pod speaker volume 0-100
  firmware?: number; // pod firmware version (5 = Mera Hisaab firmware)
  playing?: boolean; // the pod speaker is playing right now
}

export interface FoundPod {
  address: string;
  name: string;
  rssi: number;
}

export type PodSpeech =
  | { phase: "listening"; by?: "pod" | "app" } // app: the app itself asked the pod to listen (an answer to its question)
  | { phase: "transcribing"; seconds?: number }
  // audio: base64 16 kHz WAV (Test lab only). auto + text "": hands-free listening heard nothing.
  | { phase: "done"; text: string; engine: string; audio?: string; auto?: boolean }
  // Logged in: the app turns this pod recording (base64 16 kHz WAV) into words through the server.
  | { phase: "audio"; audio: string; seconds?: number; auto?: boolean }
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
  setOptions(o: { lang?: string; sarvamKey?: string | null; keyterms?: string[]; capturePod?: boolean; capturePhone?: boolean; podAudioToApp?: boolean }): Promise<void>;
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
  // auto: stops by itself when she has finished speaking (or after noSpeechMs of silence)
  podListen(o?: { auto?: boolean; noSpeechMs?: number }): Promise<void>;
  podStopListen(o?: { discard?: boolean }): Promise<void>;
  podFind(): Promise<void>;
  podChime(): Promise<void>;
  // A reply clip (base64 WAV, any rate) played on the pod speaker; resolves when it has finished playing.
  podPlay(o: { audio: string }): Promise<{ played: boolean; stopped?: boolean }>;
  podStopPlayback(): Promise<void>;
  podSettings(o: { speaker?: boolean; volume?: number }): Promise<PodState>;
  // Battery saver: does Android leave the app running with the screen off? And Android's own dialog to allow it.
  podBackground(): Promise<{ unrestricted: boolean }>;
  podAllowBackground(): Promise<{ unrestricted: boolean; asked?: boolean }>;
  // The phone's back button on Today: leave the app (it stays running for the pod).
  exitApp(): Promise<void>;
  // The "call back" about voice notes kept with no internet. shown: false when the app is on screen (the page rings).
  ringCall(o: { title: string; text: string; answer: string; later: string; reject: string }): Promise<{ shown: boolean }>;
  stopRing(): Promise<void>;
  // Notes kept with no internet: Android watches for the internet (even with the app closed) and rings.
  notesWaiting(o: { count: number; title?: string; text?: string; answer?: string; later?: string; reject?: string }): Promise<void>;
  ringLater(o: { minutes: number }): Promise<void>;
  takeCallAction(): Promise<{ action: "answer" | "answer-pod" | "later" | "reject" | null }>;
  allowCalls(): Promise<void>;
  // The pod rings with the phone (its "find me" tune and buzz) until answered or stopped.
  podRing(o: { on: boolean }): Promise<void>;
  // A call answered on the phone: the phone's own voice stays on the phone speaker (not the pod).
  audioRoute(o: { phoneOnly: boolean }): Promise<void>;

  addListener(e: "recognition", fn: (ev: { type: "start" | "partial" | "final" | "error" | "audio" | "end"; text?: string; error?: string; audio?: string }) => void): Promise<PluginListenerHandle>;
  addListener(e: "tts", fn: (ev: { id: string; type: "start" | "end" | "error"; error?: string }) => void): Promise<PluginListenerHandle>;
  addListener(e: "podState", fn: (s: PodState) => void): Promise<PluginListenerHandle>;
  addListener(e: "podFound", fn: (ev: { devices: FoundPod[] }) => void): Promise<PluginListenerHandle>;
  addListener(e: "podSpeech", fn: (s: PodSpeech) => void): Promise<PluginListenerHandle>;
  addListener(e: "podButton", fn: (ev: { type: string }) => void): Promise<PluginListenerHandle>;
  /** What she picked on the ringing call notification. */
  addListener(e: "callAction", fn: (ev: { action: "answer" | "answer-pod" | "later" | "reject" }) => void): Promise<PluginListenerHandle>;
  /** Android's back button (the app decides: close, go back a page, or leave). */
  addListener(e: "backButton", fn: (ev: { canGoBack: boolean }) => void): Promise<PluginListenerHandle>;
}

export const Echo = registerPlugin<EchoPlugin>("Echo");

export function isNative(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.isPluginAvailable("Echo");
}
