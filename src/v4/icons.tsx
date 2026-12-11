// One stroke icon set (24 px grid, 2 px stroke, round caps). Always shown next to a word, never alone,
// except where the button also carries an aria-label. SVG, so the text filter never touches it.
import type { ReactNode } from "react";

const P: Record<string, ReactNode> = {
  home: <><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" /></>,
  house: <><path d="M3 11 12 4l9 7" /><path d="M6 9.8V20h12V9.8" /><rect x="10" y="14" width="4" height="6" rx=".5" /></>,
  wallet: <><path d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a1 1 0 0 1-1-1V7Z" /><path d="M4 7V6a2 2 0 0 1 2-2h10v3" /><circle cx="16" cy="13.5" r="1.2" /></>,
  rupee: <><path d="M7 4h10M7 8.5h10M7 4h3.5a4.5 4.5 0 0 1 0 9H7l8 7" /></>,
  grid: <><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></>,
  mic: <><rect x="9" y="2.5" width="6" height="11.5" rx="3" /><path d="M5.5 10.5a6.5 6.5 0 0 0 13 0" /><path d="M12 17v4" /></>,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  x: <><path d="M6 6l12 12" /><path d="M18 6 6 18" /></>,
  plus: <><path d="M12 5v14" /><path d="M5 12h14" /></>,
  left: <path d="m15 5-7 7 7 7" />,
  right: <path d="m9 5 7 7-7 7" />,
  down: <path d="m6 9 6 6 6-6" />,
  speaker: <><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" /><path d="M15.5 9a4 4 0 0 1 0 6" /><path d="M18 6.5a7.5 7.5 0 0 1 0 11" /></>,
  mute: <><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" /><path d="m16 9.5 5 5" /><path d="m21 9.5-5 5" /></>,
  share: <><circle cx="18" cy="5.5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="18.5" r="2.5" /><path d="m8.2 10.8 7.6-4" /><path d="m8.2 13.2 7.6 4" /></>,
  edit: <><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" /></>,
  trash: <><path d="M4 7h16" /><path d="M9 7V4.5h6V7" /><path d="M6 7l1 13h10l1-13" /></>,
  calendar: <><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path d="M3.5 9.5h17" /><path d="M8 3v4M16 3v4" /></>,
  broom: <><path d="M14 3 9.5 12" /><path d="M6.5 11.5h7l1.5 3.5c-1 3-3.5 5.5-7 6-1.5-.5-3-1.5-4-3 2-1.5 2.5-4 2.5-6.5Z" /><path d="M8 16.5 6 19" /></>,
  leave: <><path d="M12 3a7 7 0 0 1 7 7H5a7 7 0 0 1 7-7Z" /><path d="M12 10v10" /><path d="M9 20h6" /></>,
  coins: <><ellipse cx="9" cy="7" rx="5.5" ry="2.5" /><path d="M3.5 7v4c0 1.4 2.5 2.5 5.5 2.5s5.5-1.1 5.5-2.5V7" /><path d="M9.5 16.4c.7.1 1.5.1 2.3.1 3 0 5.5-1.1 5.5-2.5" /><path d="M17.3 10.2c2 .4 3.2 1.2 3.2 2.3v4c0 1.4-2.5 2.5-5.5 2.5-2.7 0-5-.9-5.4-2.1" /></>,
  gift: <><rect x="3.5" y="8" width="17" height="4" rx="1" /><path d="M5 12v8h14v-8" /><path d="M12 8v12" /><path d="M12 8c-1-3-5-4-5-1.5S10 8 12 8Zm0 0c1-3 5-4 5-1.5S14 8 12 8Z" /></>,
  arrowDown: <><path d="M12 4v15" /><path d="m6 13 6 6 6-6" /></>,
  arrowUp: <><path d="M12 20V5" /><path d="m6 11 6-6 6 6" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  globe: <><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17" /><path d="M12 3.5c2.5 2.5 3.5 5.5 3.5 8.5s-1 6-3.5 8.5c-2.5-2.5-3.5-5.5-3.5-8.5s1-6 3.5-8.5Z" /></>,
  keyboard: <><rect x="2.5" y="6" width="19" height="12" rx="2" /><path d="M6.5 10h.01M10 10h.01M14 10h.01M17.5 10h.01M7 14h10" /></>,
  bluetooth: <path d="m7 7 10 10-5 4V3l5 4L7 17" />,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" /></>,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4.5 20.5a7.5 7.5 0 0 1 15 0" /></>,
  wrench: <path d="M14.7 6.3a4 4 0 0 0-5.4 5l-5.6 5.6a1.9 1.9 0 0 0 2.7 2.7l5.6-5.6a4 4 0 0 0 5-5.4l-2.5 2.5-2.3-.4-.4-2.3 2.5-2.5Z" />,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="m20 20-4.2-4.2" /></>,
  filter: <><path d="M4 5h16l-6 7.5V19l-4 1.5v-8L4 5Z" /></>,
  info: <><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5.5" /><path d="M12 7.8h.01" /></>,
  sparkle: <><path d="M12 3.5 13.8 9l5.7 1.8-5.7 1.8L12 18.5l-1.8-5.9L4.5 10.8 10.2 9 12 3.5Z" /><path d="M19 16.5 19.7 18.3 21.5 19l-1.8.7L19 21.5l-.7-1.8-1.8-.7 1.8-.7Z" /></>,
  list: <><path d="M9 6h11M9 12h11M9 18h11" /><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01" /></>,
  phone: <><rect x="6.5" y="2.5" width="11" height="19" rx="2.5" /><path d="M11 18h2" /></>,
  key: <><circle cx="8" cy="15" r="4.5" /><path d="m11.2 11.8 8.3-8.3" /><path d="m16 7 2.5 2.5" /><path d="m18.5 4.5 2 2" /></>,
  paste: <><rect x="7" y="4" width="10" height="4" rx="1" /><path d="M15 6h2.5A1.5 1.5 0 0 1 19 7.5v12a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19.5v-12A1.5 1.5 0 0 1 6.5 6H9" /></>,
  backup: <><path d="M12 15V4" /><path d="m7.5 8.5 4.5-4.5 4.5 4.5" /><path d="M4 14v4.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V14" /></>,
  lock: <><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" /></>,
  replay: <><path d="M4 12a8 8 0 1 0 2.4-5.7" /><path d="M4 4.5v4h4" /></>,
  waveform: <><path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4" /></>,
  // ---- categories (sign-up)
  bed: <><path d="M3 18V6" /><path d="M3 14h18v4" /><path d="M21 14v-2.5A2.5 2.5 0 0 0 18.5 9H11v5" /><circle cx="7" cy="11" r="2" /></>,
  book: <><path d="M4 5.5A1.5 1.5 0 0 1 5.5 4H11v16H5.5A1.5 1.5 0 0 1 4 18.5Z" /><path d="M20 5.5A1.5 1.5 0 0 0 18.5 4H13v16h5.5a1.5 1.5 0 0 0 1.5-1.5Z" /></>,
  bus: <><rect x="4.5" y="3.5" width="15" height="14" rx="2.5" /><path d="M4.5 11h15" /><path d="M7.5 20.5v-3M16.5 20.5v-3" /><path d="M8 14.5h.01M16 14.5h.01" /></>,
  shop: <><path d="M4 9.5 5.5 4h13L20 9.5" /><path d="M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0" /><path d="M5.5 11.5V20h13v-8.5" /><path d="M10 20v-5h4v5" /></>,
  dumbbell: <><path d="M6.5 6.5v11M17.5 6.5v11" /><path d="M3.5 9v6M20.5 9v6" /><path d="M6.5 12h11" /></>,
  bolt: <path d="M13 3 5 13.5h6L10 21l8-10.5h-6L13 3Z" />,
  shirt: <path d="M8.5 3.5 4 6l1.5 4.5 2-.8V20.5h9V9.7l2 .8L20 6l-4.5-2.5a3.5 3.5 0 0 1-7 0Z" />,
  car: <><path d="M5 16.5V12l1.8-4.6A2 2 0 0 1 8.7 6h6.6a2 2 0 0 1 1.9 1.4L19 12v4.5" /><path d="M3.5 16.5h17" /><path d="M5 12h14" /><circle cx="7.5" cy="16.5" r="1.8" /><circle cx="16.5" cy="16.5" r="1.8" /></>,
  palette: <><path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-1.5-1.3-1.8-1.3-3 0-1 .8-1.8 1.8-1.8h2.2a4 4 0 0 0 4-4c0-3.6-3.8-6.5-8.5-6.5Z" /><path d="M8 11h.01M10.5 7.5h.01M15 7.5h.01" /></>,
  heart: <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20Z" />,
  receipt: <><path d="M6 3.5h12v17l-2.5-1.5-2 1.5-1.5-1.5-1.5 1.5-2-1.5L6 20.5Z" /><path d="M9 8h6M9 11.5h6M9 15h3.5" /></>,
  briefcase: <><rect x="3.5" y="7" width="17" height="12.5" rx="2" /><path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7" /><path d="M3.5 12.5h17" /></>,
  cloud: <path d="M7 18.5h10a4 4 0 0 0 .6-8 5.5 5.5 0 0 0-10.6-1A4.5 4.5 0 0 0 7 18.5Z" />,
  chart: <><path d="M4 20h16" /><path d="M7 16.5V11" /><path d="M12 16.5V6" /><path d="M17 16.5v-4" /></>,
  userCircle: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="10" r="3" /><path d="M6.6 18.2a6.5 6.5 0 0 1 10.8 0" /></>,
  people: <><circle cx="9" cy="8.5" r="3.5" /><path d="M3 19.5a6 6 0 0 1 12 0" /><path d="M16 5.2a3.5 3.5 0 0 1 0 6.6" /><path d="M18 14.2a6 6 0 0 1 3 5.3" /></>,
  arrowDownLeft: <><path d="M17 7 7 17" /><path d="M16 17H7V8" /></>,
  arrowUpRight: <><path d="M7 17 17 7" /><path d="M8 7h9v9" /></>,
  logout: <><path d="M15 4.5h3.5A1.5 1.5 0 0 1 20 6v12a1.5 1.5 0 0 1-1.5 1.5H15" /><path d="M10 16.5 14.5 12 10 7.5" /><path d="M14.5 12H4" /></>,
};

export type IconName = keyof typeof P;

export function Icon({ name, size = 24, className = "", label }: { name: IconName; size?: number; className?: string; label?: string }) {
  return (
    <svg className={`ic ${className}`} viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden={label ? undefined : true} role={label ? "img" : undefined} aria-label={label} focusable="false">
      {P[name]}
    </svg>
  );
}

/** One of four palette styles per name (grey, black, green, outlined), so a person looks the same everywhere. */
export function avatarStyle(name: string): number {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return h % 4;
}

/** First letter of the name on its own style. */
export function Avatar({ name, size = 44, kind = "house" }: { name: string; size?: number; kind?: "house" | "person" | "job" }) {
  const letter = [...name.trim()][0]?.toUpperCase() ?? "?";
  return (
    <span className={`avatar av-${kind} av-s${avatarStyle(name)}`} style={{ width: size, height: size, fontSize: size * 0.42 }} aria-hidden="true">
      {kind === "job" ? <Icon name="wrench" size={size * 0.5} /> : letter}
    </span>
  );
}

/** Icon and colour per kind of record. */
export const KIND_ICON: Record<string, { icon: IconName; tone: "in" | "out" | "owed" | "brand" | "muted" }> = {
  work: { icon: "broom", tone: "brand" },
  leave: { icon: "leave", tone: "owed" },
  advance: { icon: "arrowDownLeft", tone: "in" },
  extra: { icon: "gift", tone: "in" },
  salary: { icon: "wallet", tone: "in" },
  job: { icon: "wrench", tone: "in" },
  credit: { icon: "clock", tone: "owed" },
  credit_paid: { icon: "arrowDownLeft", tone: "in" },
  sale: { icon: "coins", tone: "in" },
  to_pay: { icon: "clock", tone: "owed" },
  paid: { icon: "arrowUpRight", tone: "out" },
  in: { icon: "arrowDownLeft", tone: "in" },
  out: { icon: "arrowUpRight", tone: "out" },
  owed: { icon: "clock", tone: "owed" },
  none: { icon: "info", tone: "muted" },
};

export function KindBadge({ kind, size = 40 }: { kind: string; size?: number }) {
  const k = KIND_ICON[kind] ?? KIND_ICON.none;
  return <span className={`kind-badge tone-${k.tone}`} style={{ width: size, height: size }} aria-hidden="true"><Icon name={k.icon} size={size * 0.5} /></span>;
}
