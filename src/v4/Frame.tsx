// The single-mic interface's frame for screens outside the diary (onboarding): same tokens, one icon.
import { useRef, type ReactNode } from "react";
import { useIconFilter } from "./iconFilter";

export function V4Frame({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null);
  useIconFilter(root);
  return <div ref={root} className="v4 v4-frame">{children}</div>;
}
