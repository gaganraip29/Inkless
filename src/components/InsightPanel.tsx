import { useState } from "react";
import type { Insight } from "../lib/answers";
import { getUi, tr } from "../lib/i18n";
import { headline, shareText, tableFor, whatsappText } from "../lib/present";
import { MoneyTable } from "./MoneyTable";

/** plan.md Phase 4 answer card: the headline figure, then the records behind it as a table, then share. */
export function InsightPanel({ insight, share = true, eyebrow = true }: { insight: Insight; share?: boolean; eyebrow?: boolean }) {
  const l = getUi();
  const h = headline(insight, l);
  const t = tableFor(insight, l);
  const [shared, setShared] = useState(false);
  return (
    <section className="insight" aria-labelledby="insight-title" data-testid="insight">
      {eyebrow && <p className="eyebrow">{tr({ en: "Why this answer", hi: "Yeh jawab kyon", mr: "हे उत्तर का" })}</p>}
      <h2 id="insight-title" className="answer-headline" data-testid="insight-amount">
        <span className={`hl-figure dir-text-${h.dir}`}>{h.figure}</span>
        <span className="hl-rest"> · {[h.what, h.who, h.when].filter(Boolean).join(" · ")}</span>
      </h2>
      <MoneyTable model={t} hideCaption />
      {insight.excluded && <p className="excluded">{insight.excluded[l]}</p>}
      <p className="muted small">{tr({ en: "Only saved records are counted.", hi: "Sirf save hui entries gini jaati hain.", mr: "फक्त जतन केलेल्या नोंदी धरल्या जातात." })}</p>
      {share && insight.amount != null && (
        <button className="small-btn text-btn" data-testid="share-answer"
          onClick={() => void shareText(whatsappText(h, t)).then((r) => setShared(r !== "cancelled"))}>
          {shared ? tr({ en: "Shared", hi: "Bhej diya", mr: "पाठवले" }) : tr({ en: "Share on WhatsApp", hi: "WhatsApp par bhejo", mr: "WhatsApp वर पाठवा" })}
        </button>
      )}
    </section>
  );
}
