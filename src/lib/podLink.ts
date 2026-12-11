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
  return link;
}
