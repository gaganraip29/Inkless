import type { CapacitorConfig } from "@capacitor/cli";

// Android app shell for the Play Store. The same tested web app (dist/) runs inside it; native code adds
// what a WebView cannot do: speech recognition, speech output and the Echo Pod (Bluetooth LE microphone).
const config: CapacitorConfig = {
  appId: "com.inkless.merahisaab",
  appName: "Mera Hisaab",
  webDir: "dist",
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
};

export default config;
