// The Echo Pod as the conversation's ears. When the last thing she said came through the pod, the app's
// follow-up question ("Sahi hai?") is answered through the pod too, not through the phone mic in her pocket.
// Set by the pod bridge (src/native/pod.ts) while a pod is connected; null otherwise.

export interface PodLink {
  /** Hands-free listening on the pod. False when the pod can't (gone). The words arrive later as a pod turn. */
  listen(noSpeechMs: number): Promise<boolean>;
  /** Finish now: what she said so far is used. */
  stop(): void;
  /** Throw it away. */
  abort(): void;
}

let link: PodLink | null = null;

export function setPodLink(l: PodLink | null) {
  link = l;
}

export function podLink(): PodLink | null {
  return route === "phone" ? null : link;
}

/**
 * A call back answered on the phone: the whole call stays on the phone (its mic, its speaker), even with the pod
 * connected. Answered with the pod button: the pod. null: the usual rules.
 */
let route: "phone" | "pod" | null = null;
export function setCallRoute(r: "phone" | "pod" | null) {
  route = r;
}
export function callRoute(): "phone" | "pod" | null {
  return route;
}
