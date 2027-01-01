import {SelectField} from "./modern/Controls"
import { useMemo, useState } from "react";
import { dimensions, pivot } from "./pivot.js";
import { reportRows, summarize } from "./analytics.js";
import { useMoney } from "./preferences.js";

const defaults = [["category"], ["month"]];
const metrics = { spend: "Gross spend", cashNet: "Net spend", cashback: "Cashback", refunds: "Refunds",
  rate: "Cashback %", count: "Transactions", average: "Average spend" };

export default function Pivot({ rows, credits=[] }) {
  const [axes, setAxes] = useState(defaults);
  const [metric, setMetric] = useState("spend");
  const { format, percent } = useMoney();
  const adjusted = metric==="cashNet" && axes.flat().every(k=>["category","subType","year","month","date"].includes(k));
  const data = useMemo(() => pivot(adjusted ? reportRows(rows,credits) : rows, ...axes), [rows, axes, adjusted, credits]);
  const available = Object.keys(dimensions).filter(field => !axes.flat().includes(field));
  function display(total) {
    if (metric === "count") return total.count;
    if (metric === "rate") return percent(total.cashback, total.spend);
    return format(metric === "average" ? Math.round(total.spend / total.count) : total[metric]);
  }
  function update(index, fields) {
    setAxes(axes.map((axis, i) => i === index ? fields : axis));
  }
  const label = key => JSON.parse(key).join(" / ") || "All expenses";
  const names = axis => axis.map(field => dimensions[field]).join(" / ");
  return <section className="redesign-card pivot">
    <div className="redesign-card-heading">
      <h2>Pivot table</h2>
      <button onClick={() => { setAxes(defaults); setMetric("spend"); }}>Reset table</button>
    </div>
    <div className="pivot-fields">
      {axes.map((axis, index) => <div key={index}>
        <label className="redesign-select"><span>{index ? "Columns" : "Rows"}</span>
          <SelectField value="" disabled={!available.length} onChange={e => update(index, [...axis, e.target.value])}>
            <option value="" disabled>{index ? "Add as column" : "Add as row"}</option>
            {available.map(field => <option key={field} value={field}>{dimensions[field]}</option>)}
          </SelectField>
        </label>
        <div className="chips">{axis.map(field => <button key={field} aria-label={"Remove " + dimensions[field]}
          onClick={() => update(index, axis.filter(item => item !== field))}>{dimensions[field]} ×</button>)}</div>
      </div>)}
      <label className="redesign-select"><span>Values</span>
        <SelectField value={metric} onChange={e => setMetric(e.target.value)}>
          {Object.entries(metrics).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
        </SelectField>
      </label>
    </div>
    <div className="pivot-tools"><button onClick={() => setAxes([...axes].reverse())}>⇄ Swap axes</button>
      <span>{rows.length} transactions</span></div>
    {metric==="cashNet" && credits.length>0 && <small>{adjusted ? "Includes Paid Back" : "Paid Back is excluded when grouping by merchant, payment source or notes."}</small>}
    {data.groups.length ? <div className="matrix" tabIndex={0}>
      <table aria-label={metrics[metric]}>
        <thead><tr><th>{names(axes[0]) || "All expenses"}{axes[1].length ? " × " + names(axes[1]) : ""}</th>
          {data.columns.map(col => <th key={col.key}>{axes[1].length ? label(col.key) : metrics[metric]}</th>)}
          {!!axes[1].length && <th>Total</th>}</tr></thead>
        <tbody>{data.groups.map(group => <tr key={group.key}><th scope="row">{label(group.key)}</th>
          {data.columns.map(col => <td key={col.key}>{group.cells.has(col.key) ? display(summarize(group.cells.get(col.key))) : "—"}</td>)}
          {!!axes[1].length && <td>{display(group.total)}</td>}</tr>)}</tbody>
        {!!axes[0].length && <tfoot><tr><th>Total</th>{data.columns.map(col => <td key={col.key}>{display(col.total)}</td>)}
          {!!axes[1].length && <td>{display(data.total)}</td>}</tr></tfoot>}
      </table>
    </div> : <p>No matching transactions.</p>}
  </section>;
}
