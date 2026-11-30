// plan.md Phase 4 — the one money table. Semantic <table> with a caption and header scopes; amounts are
// right-aligned in tabular numerals; the total row is always visible. Under 700 px each row becomes a
// stacked card (CSS, using data-label), so no column is ever dropped. Explicit roles keep the table
// semantics when the stacked layout changes `display` (some screen readers drop them otherwise).
import type { Cell, MoneyTableModel, TableRow } from "../lib/present";
import { cellText } from "../lib/present";

function CellBody({ c }: { c: Cell | undefined }) {
  if (c == null) return null;
  return typeof c === "string" ? <>{c}</> : <a href={c.href}>{c.text}</a>;
}

export function MoneyTable({ model, testid = "money-table", hideCaption = false }: { model: MoneyTableModel; testid?: string; hideCaption?: boolean }) {
  const [first, ...rest] = model.columns;
  const row = (r: TableRow, foot = false) => (
    <tr role="row" key={r.id} className={`${r.strong ? "is-strong" : ""} ${r.dir ? `dir-${r.dir}` : ""}`} data-testid={foot ? `${testid}-total` : `${testid}-row`} data-row={r.id}>
      <th role="rowheader" scope="row" data-label={first.label}><CellBody c={r.cells[first.key]} /></th>
      {rest.map((c) => {
        const v = r.cells[c.key];
        const blank = !cellText(v);
        return (
          <td role="cell" key={c.key} className={`${c.num ? "num" : ""} ${blank ? "is-blank" : ""}`} data-label={c.label}>
            <CellBody c={v} />
          </td>
        );
      })}
    </tr>
  );
  return (
    <div className="mt-wrap">
      <table role="table" className={`mt mt-${model.template}`} data-testid={testid} data-template={model.template}>
        <caption className={hideCaption ? "sr-only" : undefined}>{model.caption}</caption>
        <thead role="rowgroup">
          <tr role="row">{model.columns.map((c) => <th role="columnheader" key={c.key} scope="col" className={c.num ? "num" : undefined}>{c.label}</th>)}</tr>
        </thead>
        <tbody role="rowgroup">
          {model.rows.length ? model.rows.map((r) => row(r)) : (
            <tr role="row" className="is-empty"><td role="cell" colSpan={model.columns.length}>{model.empty}</td></tr>
          )}
        </tbody>
        {model.total && <tfoot role="rowgroup">{row(model.total, true)}</tfoot>}
      </table>
    </div>
  );
}
