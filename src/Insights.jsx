import { useEffect, useRef, useState } from "react";
import { useMoney } from "./preferences";
import { breakdown, monthly } from "./analytics.js";

const metrics = { spend: "Spending", cashback: "Cashback", net: "Net spend" };
const compact = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
function label(month, full = false) {
  return new Date(month + "-01").toLocaleDateString("en-IN", {
    month: full ? "long" : "short", year: full ? "numeric" : "2-digit", timeZone: "UTC",
  });
}

export function Trends({ rows, period, chooseMonth }) {
  const { format, percent, hidden } = useMoney();
  const [metric, setMetric] = useState("spend");
  const focus = useRef(null);
  const series = monthly(rows);
  const current = series.find(item => item.month === period) ?? series[0];
  const max = Math.max(1, ...series.map(item => Math.abs(item[metric])));
  useEffect(() => {
    const bar = focus.current;
    if (bar) bar.parentElement.scrollLeft = bar.offsetLeft - (bar.parentElement.clientWidth - bar.clientWidth) / 2;
  }, [period, current?.month]);
  if (!current) return null;
  const before = current.baseline?.[metric];
  const delta = current[metric] - (before ?? 0);
  const range = month => current.cutoff
    ? `1–${current.cutoff} ${label(month, true)}`
    : label(month, true);
  return <section className="trends">
    <div className="panel-title">
      <h2>Monthly trends</h2>
      <div className="switches">
        {Object.entries(metrics).map(([key, text]) =>
          <button key={key} aria-pressed={metric === key} onClick={() => setMetric(key)}>{text}</button>)}
      </div>
    </div>
    <div className="chart">
      {series.slice().reverse().map(item => {
        const active = item === current;
        const title = label(item.month, true) + " · " + format(item[metric]);
        return <button key={item.month} ref={active ? focus : null}
          aria-pressed={item.month === period} aria-label={title} title={title}
          className={active ? "highlight" : ""} onClick={() => chooseMonth(item.month === period ? "" : item.month)}>
          <b>{hidden ? "••" : compact.format(item[metric] / 100)}</b>
          <i style={{height: Math.abs(item[metric]) / max * 104}} />
          {label(item.month)}
        </button>;
      })}
    </div>
    <div className="comparison" aria-live="polite">
      <div>{range(current.month)} · <b>{format(current[metric])}</b>
        {current.baseline && <div>
          {delta === 0 ? "Unchanged" : `${format(Math.abs(delta))} ${delta > 0 ? "more" : "less"}`}
          {before > 0 && delta !== 0 && ` (${percent(Math.abs(delta), before)})`} vs {range(current.previous)}
        </div>}
      </div>
      {period ? <button onClick={() => chooseMonth("")}>All time</button> : <span>Select a month to explore</span>}
    </div>
  </section>;
}

export function Breakdown({ expenses, total, drill, color }) {
  const { format, percent } = useMoney();
  const [field, setField] = useState("category");
  const [expanded, setExpanded] = useState(false);
  const groups = breakdown(expenses, field);
  return <section className="categories">
    <div className="panel-title">
      <h2>Spending by</h2>
      <div className="switches">
        {["category", "payment"].map(key => <button key={key} aria-pressed={field === key}
          onClick={() => { setField(key); setExpanded(false); }}>
          {key === "category" ? "Category" : "Payment"}
        </button>)}
      </div>
    </div>
    {!groups.length && <p>No expenses recorded yet.</p>}
    {groups.slice(0, expanded ? groups.length : 5).map(({name, spend, cashback}, index) =>
      <button key={name} className="ranking" onClick={() => drill(field, name)}
        title={`View expenses for ${name}`}>
        <span>{name === "—" ? "Unspecified" : name}</span>
        <span>{field === "payment" ? format(cashback) + " cashback" : percent(spend, total)}</span>
        <b>{format(spend)}</b>
        <i><i style={{width: total ? spend / groups[0].spend * 100 + "%" : 0,
          background: field === "category" ? color(name) : `hsl(${245 - index * 12} 64% 57%)`}} /></i>
      </button>)}
    {groups.length > 5 && <button className="expand" aria-expanded={expanded}
      onClick={() => setExpanded(!expanded)}>{expanded ? "Show less" : `View all ${groups.length}`}</button>}
  </section>;
}
