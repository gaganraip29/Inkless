import type { ReactNode } from "react";
import { formatINR } from "../lib/numbers";
import { getUi, tr } from "../lib/i18n";
import type { RecordDir } from "../lib/records";

export const DIR: Record<RecordDir, { icon: string; label: { en: string; hi: string; mr: string } }> = {
  in: { icon: "↓", label: { en: "Received", hi: "Mila", mr: "मिळाले" } },
  out: { icon: "↑", label: { en: "Paid", hi: "Diya", mr: "दिले" } },
  owed: { icon: "◷", label: { en: "To pay", hi: "Dena hai", mr: "द्यायचे" } },
  none: { icon: "•", label: { en: "Note", hi: "Note", mr: "नोंद" } },
};

/** "₹500 · To pay · Sharma ji" — amount, direction (icon + word + colour) and person, readable at a glance. */
export function MoneyLine({ amount, dir, who, size = "md", extra }: { amount: number | null; dir: RecordDir; who?: string; size?: "md" | "lg" | "xl"; extra?: ReactNode }) {
  return (
    <span className={`money-line ${size}`}>
      <strong className="amt">{amount == null ? "₹ —" : `₹${formatINR(amount)}`}</strong>
      <DirPill dir={dir} />
      {who && <span className="who">{who}</span>}
      {extra}
    </span>
  );
}

export function DirPill({ dir }: { dir: RecordDir }) {
  const d = DIR[dir];
  return <span className={`dir-pill dir-${dir}`}><span aria-hidden>{d.icon}</span> {tr(d.label)}</span>;
}

export function Figure({ label, amount, dir, sub, href, testid }: { label: string; amount: number | null; dir: RecordDir | "expected"; sub?: string; href?: string; testid?: string }) {
  const body = (
    <>
      <span className="fig-label">{label}</span>
      <strong className="fig-amt">{amount == null ? "—" : `₹${formatINR(amount)}`}</strong>
      {sub && <span className="fig-sub">{sub}</span>}
      {href && <span className="fig-open" aria-hidden>{tr({ en: "View records →", hi: "Records dekho →", mr: "नोंदी पाहा →" })}</span>}
    </>
  );
  return href
    ? <a className={`figure fig-${dir}`} href={href} data-testid={testid}>{body}</a>
    : <div className={`figure fig-${dir}`} data-testid={testid}>{body}</div>;
}

export function fmtDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  if (!y || !m) return iso;
  const l = getUi();
  const loc = l === "mr" ? "mr-IN" : "en-IN"; // the Hinglish screen is Latin: "29 Nov", not "29 नव॰"
  // "2026-11" is a whole month (statement rows): show "Nov 2026", not "1 Nov 2026".
  if (!d) return new Date(y, m - 1, 1).toLocaleDateString(loc, { month: "short", year: "numeric" });
  return new Date(y, m - 1, d).toLocaleDateString(loc, { day: "numeric", month: "short" });
}
