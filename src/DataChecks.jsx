import PeriodPicker from "./modern/PeriodPicker";
import {periodLabel} from "./periods";
import {SelectField} from "./modern/Controls"
import { useMemo, useState } from "react";
import { checks, validationPeriods } from "./validation.js";

import { transaction } from "./analytics.js";
import { useMoney } from "./preferences.js";
import TransactionIcon from "./TransactionIcon.jsx";
import PreviewList from "./PreviewList.jsx";

export default function DataChecks({ rows, period, onPeriod }) {
  const { format } = useMoney();
  const [filter, setFilter] = useState("");
  const [query, setQuery] = useState("");
  const { all, periods, months } = useMemo(() => validationPeriods(rows), [rows]);
  const [selected, setSelected] = useState("");
  const month = period ?? selected;
  const scoped = month.length===4 ? [...periods].filter(([key])=>key.startsWith(month)).map(([,data])=>data) : [];
  const { total, entries, fixes } = month.length===4 ? {
    total: scoped.reduce((n,g)=>n+g.total,0), fixes:scoped.reduce((n,g)=>n+g.fixes,0),
    entries:all.entries.filter(e=>e.row.date.startsWith(month))
  } : periods.get(month) || all;
  const matching = entries.filter(({row, issues, needsFix}) => {
    if (filter === "fix" ? !needsFix : filter === "review" ? needsFix :
      filter && !issues.some(issue => issue.key === filter)) return false;
    return [row.date,row.merchant,row.notes,row.category,row.subType,row.payment].some(value =>
      value.toLowerCase().includes(query.trim().toLowerCase()));
  });
  return <section className="pref-group data-checks">
    <h3>Expense validation</h3>
    {months.length > 0 && <div className="check-form check-period">
      <PeriodPicker months={months} value={month} counts={periods} change={onPeriod || setSelected}/>
    </div>}
    <p aria-live="polite">Checked {total.toLocaleString("en-IN")} {total === 1 ? "transaction" : "transactions"} {month ? "in " + periodLabel(month) : "across all dates"}.</p>
    <div className="check-totals">
      <div>Passed<strong>{total - entries.length}</strong></div>
      <button aria-pressed={filter === "fix"} onClick={() => setFilter(filter === "fix" ? "" : "fix")}>Needs fixes<strong>{fixes}</strong></button>
      <button aria-pressed={filter === "review"} onClick={() => setFilter(filter === "review" ? "" : "review")}>Review only<strong>{entries.length - fixes}</strong></button>
    </div>
    {entries.length || filter || query ? <>
      <div className="check-form check-filters">
        <label>Check<SelectField aria-label="Check" value={filter} onChange={e => setFilter(e.target.value)}>
          <option value="">All flagged transactions</option>
          <option value="fix">Needs fixes</option><option value="review">Review only</option>
          {Object.entries(checks).map(([key,label]) => {
            const count = entries.filter(entry => entry.issues.some(issue => issue.key === key)).length;
            return count || key === filter ? <option key={key} value={key}>{label} · {count}</option> : null;
          })}
        </SelectField></label>
        <label>Search<input type="search" placeholder="Merchant, category or notes" value={query} onChange={e => setQuery(e.target.value)} /></label>
      </div>
      <div className="check-count"><strong>{matching.length} {matching.length === 1 ? "transaction" : "transactions"}</strong>
        {(filter || query) && <button onClick={() => { setFilter(""); setQuery(""); }}>Clear filters</button>}
      </div>
      {!matching.length && <p role="status">No transactions match these filters.</p>}
      <PreviewList items={matching} key={JSON.stringify([month,filter,query])}>{({row,index,issues}) =>
        <article className="check-entry" key={index}>
          <div className="check-title"><TransactionIcon row={row} /><strong>{row.merchant || row.description}</strong><b>{format(transaction(row).spend)}</b></div>
          <p>{row.date} · {row.payment} · {row.category || "No category"} / {row.subType || "No subcategory"}</p>
          {row.notes && row.merchant && row.notes !== row.merchant && <p>{row.notes}</p>}
          {issues.map(({key,message,warning}) => <div className={warning ? "check-warning" : "check-error"} key={key}>
            <strong>{warning ? "Review · " : ""}{checks[key]}</strong> {message}
          </div>)}
        </article>
      }</PreviewList>
    </> : <p role="status">{rows.length ? "All transactions passed the checks." : "No transactions to check yet."}</p>}
  </section>;
}
