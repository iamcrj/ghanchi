import {Sparkles} from "lucide-react";
import { milestones } from "./exploration";
import { RewardLink } from "./RewardViews";
import {SelectField} from "./modern/Controls"
import { useState } from "react";
import { reportRows, breakdown } from "./analytics.js";
import { annualComparison, annualStats } from "./annual.js";
import { monthLabel, pad } from "./reports.js";
import { useMoney } from "./preferences.js";
import "./Recap.css";

const names = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
const metrics = { spend:"Gross spend", cashNet:"Net spend", cashback:"Cashback", refunds:"Refunds", count:"Transactions" };
const icons = {
  calendar: "M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 15h2m4 0h2",
  chart: "M4 20V9m6 11V4m6 16v-7m5 7H2",
  pie: "M10 3a9 9 0 1 0 11 11H10zM14 2v8h8a9 9 0 0 0-8-8Z",
  star: "m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z",
  compare: "M3 7h17l-4-4m5 14H4l4 4",
  wallet: "M20 8H5a2 2 0 0 1-.5-4L17 2v6M3 6v12a3 3 0 0 0 3 3h14V8M21 12h-5a2.5 2.5 0 0 0 0 5h5z",
  reward: "M10 3q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9ZM19 2v6m-3-3h6",
  refund: "M3 10a9 9 0 1 1 1 7M3 4v6h6M12 8v5l3 2",
};
const date = iso => new Date(iso).toLocaleDateString("en-IN",{day:"numeric",month:"short",timeZone:"UTC"});
const count = n => n + (n === 1 ? " transaction" : " transactions");

function Icon({ name }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]} /></svg>;
}

function Picker({ label, value, change, options }) {
  return <label className="yr-picker">
    <Icon name={label === "Year" ? "calendar" : "chart"} />
    <SelectField aria-label={label} value={value} onChange={e => change(e.target.value)}>
      {Object.entries(options).map(([key,text]) => <option key={key} value={key}>{text}</option>)}
    </SelectField>
  </label>;
}

export function MonthlyChart({ months, year }) {
  const { format, percent, hidden } = useMoney();
  const [metric, setMetric] = useState("spend");
  const [selected, select] = useState("");
  const active = months.find(m => m.month === selected) || months[0];
  const value = m => metric === "count" ? count(m.count) : format(m[metric]);
  const values = months.map(m => m[metric]);
  const low = Math.min(0,...values), high = Math.max(0,...values);
  const scale = 100 / (high - low || 1);
  const mask = hidden && metric !== "count";
  return <div className="yr-panel">
    <div className="yr-heading">
      <h3><Icon name="chart" />Monthly trends</h3>
      <Picker label="Monthly metric" value={metric} change={setMetric} options={metrics} />
    </div>
    <div className="yr-plot">
      {names.map((name,i) => {
        const m = months.find(item => item.month === year + "-" + pad(i+1));
        const v = m?.[metric] ?? 0;
        const text = m ? value(m) : "No records";
        return <button key={name} disabled={!m} aria-pressed={m === active}
          aria-label={name + " · " + text} title={text} onClick={() => select(m.month)}>
          <span><i style={{height:mask ? "0%" : Math.abs(v)*scale+"%", bottom:(Math.min(0,v)-low)*scale+"%"}} /></span>
          {name}
        </button>;
      })}
    </div>
    <div className="yr-month" aria-live="polite">
      <strong>{monthLabel(active.month)}</strong>
      {Object.entries(metrics).map(([key,label]) => <div key={key}>
        <span>{label}</span><b>{key === "count" ? active.count : format(active[key])}</b>
      </div>)}
      {!!active.paidBack && <div><span>Paid Back</span><b>{format(active.paidBack)}</b></div>}
      <div><span>Cashback rate</span><b>{percent(active.cashback,active.spend)}</b></div>
    </div>
    <p>Select a month for details. Faded months have no recorded transactions.</p>
  </div>;
}

export function Distribution({ entries }) {
  const [field, setField] = useState("category");
  const [full, setFull] = useState(false);
  const {format, percent, hidden} = useMoney();
  const groups = breakdown(entries,field);
  const total = groups.reduce((sum,g) => sum + g.spend,0);
  return <div className="yr-panel">
    <div className="yr-heading">
      <h3><Icon name="pie" />Spending mix</h3>
      <Picker label="Group spending by" value={field} change={key => { setField(key); setFull(false); }}
        options={{category:"Category", subType:"Subcategory", merchant:"Merchant", payment:"Payment source"}} />
    </div>
    {(full ? groups : groups.slice(0,5)).map(g => <div className="yr-group" key={g.name}>
      <div><strong>{g.name === "—" ? "Unspecified" : g.name}</strong><span>{format(g.spend)} · {percent(g.spend,total)}</span></div>
      <div className="yr-meter"><i style={{width:hidden || !total ? 0 : g.spend / total * 100 + "%"}} /></div>
    </div>)}
    {groups.length > 5 && <button className="yr-more" aria-expanded={full} onClick={() => setFull(!full)}>{full ? "Show less" : "Show all (" + groups.length + ")"}</button>}
  </div>;
}

function Comparison({ rows, year }) {
  const {format, percent} = useMoney();
  const result = annualComparison(rows,year);
  if (!result) return null;
  const {current, prior, start, end, months} = result;
  return <div className="yr-panel">
    <h3><Icon name="compare" />Year over year</h3>
    <p>{date(year+"-"+start)} – {date(year+"-"+end)} · Only months recorded in both years</p>
    <div className="yr-versus">
      <div><strong>Metric</strong><strong>{year-1}</strong><strong>{year}</strong><strong>Change</strong></div>
      {["spend","cashNet","cashback","count"].map(key => {
        const change = current[key] - prior[key];
        const show = key === "count" ? String : format;
        return <div key={key}><b>{metrics[key]}</b><span>{show(prior[key])}</span><span>{show(current[key])}</span>
          <b>{prior[key] > 0 ? percent(change,prior[key]) : "—"}</b></div>;
      })}
    </div>
    <p>Included months · {months.map(m => names[Number(m)-1]).join(", ")}</p>
  </div>;
}

function Records({ stats }) {
  const {format} = useMoney();
  const {largest, reward, highest, lowest, best, days} = stats;
  const purchase = item => item.row.merchant || item.row.description;
  const records = [
    ["Largest purchase",purchase(largest),format(largest.spend)],
    ["Highest spending month",monthLabel(highest.month),format(highest.spend)],
    ["Lowest spending month",monthLabel(lowest.month),format(lowest.spend)],
    ...(reward.cashback ? [
      ["Largest cashback",purchase(reward),format(reward.cashback)],
      ["Best cashback month",monthLabel(best.month),format(best.cashback)]
    ] : []),
    ["No-spend days","Longest streak · " + days.longest + (days.longest === 1 ? " day" : " days"),days.quiet],
  ];
  return <div className="yr-panel">
    <h3><Icon name="star" />Year highlights</h3>
    {records.map(([title,subtitle,value]) => <div className="yr-record" key={title}>
      <div><strong>{title}</strong><span>{subtitle}</span></div><b>{value}</b>
    </div>)}
    <p>Includes partial months. Days without recorded spend count only between the first and last transaction.</p>
  </div>;
}

export default function Recap({ go, rows, credits=[], initialYear = "", rememberYear }) {
  const { format, percent } = useMoney();
  const years = [...new Set(rows.map(r => r.date.slice(0,4)))];
  const [selection, setYear] = useState(initialYear);
  const year = years.includes(selection) ? selection : years[0];
  const entries = rows.filter(row => row.date.startsWith(year));
  const stats = annualStats(entries,credits.filter(r=>r.date.startsWith(year)));
  const {reached,favourite,best}=milestones(entries);
  const { totals, months, first, last, topCategory } = stats;
  return <div className="yr">
    <div className="yr-heading">
      <h2>Year recap</h2>
      <Picker label="Year" value={year} change={v=>{setYear(v);rememberYear?.(v)}} options={Object.fromEntries(years.map(y => [y,y]))} />
    </div>
    {go && <button className="ds-action" onClick={()=>go("Financial Wrapped",{period:year})}><Sparkles/> View {year} Wrapped</button>}
    <div className="yr-hero">
      <div>
        <span>Net spend · {year}</span>
        <strong tabIndex={0} data-formula="Net spend">{format(totals.cashNet)}</strong>
        {!!totals.paidBack && <span>Paid Back · {format(totals.paidBack)}</span>}
        <span>{date(first)} – {date(last)} · {count(totals.count)}</span>
      </div>
      <div className="yr-summary">
        {[
          ["wallet","Gross spend",format(totals.spend)],
          ["reward","Cashback",format(totals.cashback)],
          ["refund","Refunds",format(totals.refunds)],
        ].map(([icon,title,value]) => <div key={title}><Icon name={icon} /><span>{title}</span><b>{value}</b></div>)}
      </div>
    </div>
    <div className="yr-stats">
      {[
        ["Avg. monthly spend",format(Math.round(totals.spend/months.length)),months.length + (months.length === 1 ? " active month" : " active months")],
        ["Average purchase",format(Math.round(totals.spend/totals.count)),count(totals.count)],
        ["Cashback rate",percent(totals.cashback,totals.spend),"Of gross spend"],
        ["Top category",topCategory.name,percent(topCategory.spend,totals.spend) + " of spend"],
      ].map(([title,value,note]) => <div key={title}><span>{title}</span><strong>{value}</strong><span>{note}</span></div>)}
    </div>
    <div className="yr-panel">
      <h3><Icon name="star"/>Milestones · {year}</h3>
      {reached.map(m=><RewardLink key={m.metric} title={m.metric==="spend"?"Gross spend":"Cashback"} rows={entries.filter(r=>r.date<=m.date && (m.metric==="spend"?r.amount:r.cashback))} className="gx-stat">
        <span>First {format(m.target)} {m.metric==="spend"?"spent":"in cashback"}<small>{date(m.date)}</small></span>
      </RewardLink>)}
      {favourite && <RewardLink title={favourite.name} rows={entries.filter(r=>r.merchant===favourite.name && r.amount>0)} className="gx-stat">
        <span>Most frequent merchant<small>{favourite.name}</small></span><b>{count(favourite.count)}</b>
      </RewardLink>}
      {best && <RewardLink rows={entries.filter(r=>r.payment===best.name)} metric="issuer" initial="earned" title={best.name} className="gx-stat">
        <span>Most card cashback<small>{best.name} · Excludes merchant bonuses</small></span><b>{format(best.issuer)}</b>
      </RewardLink>}
      {!reached.length && !favourite && !best && <p>No milestones recorded yet.</p>}
    </div>
    <MonthlyChart key={year} months={months} year={year} />
    <div className="yr-grid"><Distribution key={year} entries={entries} /><Records stats={stats} /></div>
    <Comparison rows={reportRows(rows,credits)} year={year} />
  </div>;
}
