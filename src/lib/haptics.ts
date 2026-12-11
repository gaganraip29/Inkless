// Haptics (blueprint §11): one small semantic layer, so screens say what happened ("success") and never pick
// vibration lengths themselves. Only meaningful moments: recording start/stop, a real save, a choice, a warning or
// a failure; never every tap. Always paired with something seen or heard, never the only signal.
// Android (PWA and the Capacitor WebView) gets navigator.vibrate; where that is missing this does nothing.

export type HapticEvent = "lightImpact" | "selection" | "start" | "stop" | "success" | "warning" | "error";

const PATTERN: Record<HapticEvent, number | number[]> = {
  lightImpact: 10,
  selection: 8,
  start: 24,
  stop: 16,
  success: [30, 40, 60],
  warning: [40, 60, 40],
  error: [60, 50, 60, 50, 60],
};

const KEY = "mh.haptics";

/** Her choice in More: on unless she turned it off. */
export function hapticsOn(): boolean {
  try { return localStorage.getItem(KEY) !== "off"; } catch { return true; }
}

export function setHaptics(on: boolean): void {
  try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { /* storage blocked */ }
}

export function haptic(e: HapticEvent): void {
  if (!hapticsOn()) return;
  try { navigator.vibrate?.(PATTERN[e]); } catch { /* not supported */ }
}
