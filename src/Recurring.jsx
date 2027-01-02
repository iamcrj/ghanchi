import { TransactionReturns } from "./TransactionReturns";
import {SelectField} from "./modern/Controls"
import {Schedule} from "./modern/Extras"
import { useState } from "react";
import { summarize, transaction } from "./analytics.js";
import { monthLabel, paymentPatterns } from "./reports.js";
import { useMoney } from "./preferences.js";
import TransactionIcon from "./TransactionIcon.jsx";
import PreviewList from "./PreviewList.jsx";
import "./Recurring.css";

const paths = {
  repeat: "m16 2 4 4-4 4M20 6H8a5 5 0 0 0-5 5m5 11-4-4 4-4M4 18h12a5 5 0 0 0 5-5",
  calendar: "M3 5h18v16H3zM3 10h18M8 3v4m8-4v4M8 15l3 3 5-5",
  review: "M12 3 2 21h20ZM12 10v4m0 3v.2",
  down: "m6 9 6 6 6-6",
  info: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v5m0-9v.2",
  card: "M2 5h20v14H2zM2 10h20M6 15h4",
};
function Icon({name}) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

const date = value => new Date(value).toLocaleDateString("en-IN", {day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
const keyOf = bill => JSON.stringify([bill.category,bill.name]);

function History({bill}) {
  const {format} = useMoney();
  const {history, missingMonths} = bill;
  const sums = summarize(history);
  const timeline = [
    ...history,
    ...missingMonths.map(month => ({date:month + "-01", gap:month})),
  ].sort((a,b) => b.date.localeCompare(a.date));
  return <div className="rp-history">
    <div className="rp-stats">
      {[["Total paid",format(sums.spend)],["Cashback",format(sums.cashback)],["Net spend",format(sums.cashNet)],["Average payment",format(Math.round(sums.spend/sums.count))]].map(([name,value]) =>
        <div key={name}><span>{name}</span><strong>{value}</strong></div>)}
    </div>
    <h4>Payment history · {history.length} payments</h4>
    {timeline.map(row => {
      if (row.gap) return <div key={row.gap} className="rp-gap"><Icon name="review" />{monthLabel(row.gap)} · No matching payment</div>;
      const item = transaction(row);
      return <div key={row.txnId} className="rp-entry">
        <div><strong>{date(row.date)}</strong><span><Icon name="card" />{row.payment}</span></div>
        <div><strong>{format(item.spend)}</strong>
          <TransactionReturns item={item}/>
          <span>Net {format(item.cashNet)}</span>
        </div>
      </div>;
    })}
  </div>;
}

function Payment({bill, asOf}) {
  const {format,hidden} = useMoney();
  const [open,setOpen] = useState(false);
  const last = bill.history[0];
  const overdue = bill.due && bill.due < asOf;
  const change = bill.change;
  const gaps = bill.missingMonths.length;
  return <div className="rp-payment">
    <button className="rp-row" aria-expanded={open} onClick={() => setOpen(!open)}>
      <TransactionIcon row={last} />
      <span className="rp-name">
        <strong>{bill.name}</strong>
        <span>{last.subType || bill.category} · {last.payment}</span>
      </span>
      <span className="rp-date">
        <strong className={overdue ? "rp-warning" : ""}>{!bill.due ? "Last paid" : overdue ? "Check payment" : "Expected"}</strong>
        {date(bill.due || last.date)}
      </span>
      <span className="rp-amount">
        <strong>{format(bill.amount)}</strong>
        {bill.fixed ? "Fixed" : !hidden && change ? (change > 0 ? "Up " : "Down ") + format(Math.abs(change)) : "Variable"}
      </span>
      <Icon name="down" />
      {gaps > 0 && <span className="rp-flag"><Icon name="review" />{gaps} {gaps === 1 ? "month" : "months"} without a payment</span>}
    </button>
    {open && <History bill={bill} />}
  </div>;
}

export default function Recurring({rows,asOf,modern}) {
  const {format,hidden} = useMoney();
  const {active,review} = paymentPatterns(rows,asOf);
  const [filter,setFilter] = useState("Active");
  const [sort,setSort] = useState("date");
  const total = active.reduce((n,b) => n+b.amount,0);
  const fixed = active.reduce((n,b) => n+(b.fixed ? b.amount : 0),0);
  const check = active.filter(b => b.due < asOf);
  const next = active.find(b => b.due >= asOf);
  const filters = {Active:active, Upcoming:active.filter(b=>b.due>=asOf), "Payment increased":active.filter(b=>b.change>0), Fixed:active.filter(b => b.fixed), Variable:active.filter(b => !b.fixed), "Check payment":check};
  const shown = [...filters[filter]];
  if (sort === "amount") shown.sort((a,b) => b.amount-a.amount);
  if (sort === "name") shown.sort((a,b) => a.name.localeCompare(b.name));
  return <div className="rp">
    <div className="rp-title"><h2>Recurring payments</h2><span>As of {date(asOf)}</span></div>
    <div className="rp-overview">
      <div className="rp-hero">
        <span><Icon name="repeat" />Monthly estimate</span>
        <strong>{format(total)}</strong>
        <span>{format(total*12)} per year · {active.length} active {active.length === 1 ? "payment" : "payments"}</span>
        <div className="rp-track"><i style={{width:!hidden && total ? fixed/total*100+"%" : 0}} /></div>
        <div className="rp-split"><span>Fixed <b>{format(fixed)}</b></span><span>Variable <b>{format(total-fixed)}</b></span></div>
      </div>
      <div className="rp-panel rp-next">
        <h3><Icon name="calendar" />Next expected payment</h3>
        {next ? <><div><TransactionIcon row={next.history[0]} /><strong>{next.name}</strong><b>{format(next.amount)}</b></div>
          <p>{date(next.due)} · {next.history[0].payment}</p></> : <p>No upcoming payments detected.</p>}
        <div className="rp-note">{check.length ? <><Icon name="review" />{check.length} past the expected date · {format(check.reduce((n,b) => n+b.amount,0))} to check</> : "No payments past their expected date."}</div>
      </div>
    </div>
    <div className="rp-panel">
      {modern&&<Schedule {...{active,asOf}}/>}
      <div className="rp-title"><h3><Icon name="repeat" />Payment schedule</h3>
        <SelectField aria-label="Sort recurring payments" value={sort} onChange={e => setSort(e.target.value)}>
          <option value="date">Earliest first</option><option value="amount">Highest amount</option><option value="name">Name A–Z</option>
        </SelectField>
      </div>
      <div className="rp-filters">{Object.keys(filters).map(name =>
        <button key={name} aria-pressed={name === filter} onClick={() => setFilter(name)}>{name} · {filters[name].length}</button>)}</div>
      <PreviewList key={filter + sort} items={shown}>
        {bill => <Payment key={keyOf(bill)} bill={bill} asOf={asOf} />}
      </PreviewList>
      {!shown.length && (active.length?<button className="ds-action" onClick={()=>setFilter("Active")}>No matches · Show all active payments</button>:
        <p>We look for the same payment in three consecutive months, on similar days. No recent payments match yet.</p>)}
    </div>
    {!!review.length && <div className="rp-panel rp-review">
      <h3><Icon name="review" />Patterns to review</h3>
      <p>These payments followed a monthly schedule and then had a gap. They may have stopped or changed. They’re excluded from estimates.</p>
      <PreviewList items={review}>
        {bill => <Payment key={keyOf(bill)} bill={bill} asOf={asOf} />}
      </PreviewList>
    </div>}
    <details className="rp-panel rp-help">
      <summary><Icon name="info" />How estimates work<Icon name="down" /></summary>
      <p>We look for one positive payment per month for three consecutive months, with the same category and description. The payment days must fall within a ten-day window. The latest charge sets the estimate, and the middle of the three payment days sets the next expected date.</p>
      <p>Fixed means the last three charges were equal. Changes compare the latest two charges. Annual estimates assume twelve payments. Dates are estimates based on your latest recorded transaction. A missing entry doesn’t confirm an unpaid bill.</p>
    </details>
  </div>;
}
