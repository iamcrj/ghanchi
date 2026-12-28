import { useState } from "react";
import { CalendarDays, ChevronRight, CreditCard, Landmark, Wallet, CircleHelp, PanelsTopLeft, ChartPie } from "lucide-react";
import { sourceTypes, statements } from "../cardDetails";
import { useMoney } from "../preferences";
import { Choice } from "./Controls";
import "./CardReports.css";

const icons = { "Credit card": CreditCard, "Debit card": CreditCard, Bank: Landmark, Wallet };
const dateLabel = new Intl.DateTimeFormat("en-IN", { day:"numeric", month:"short", year:"numeric", timeZone:"UTC" });
const date = value => dateLabel.format(new Date(value));

export function CardViews({ view, change, hasCycles }) {
  return <div className="card-views" role="group" aria-label="Cards view">
    {[
      ["Wallet", PanelsTopLeft, "Cards Overview"], ["Statements", CalendarDays], ["By type", ChartPie],
    ].map(([id, Icon, label = id]) => (id !== "Statements" || hasCycles) &&
      <button key={id} aria-pressed={view === id} onClick={() => change(id)}>
        <Icon aria-hidden="true" />{label}
      </button>)}
  </div>;
}

function Metrics({ item }) {
  const {format, percent} = useMoney();
  const rate = percent(item.cashback, item.spend);
  return <div className="cr-metrics">
    <span>Gross spend<b>{format(item.spend)}</b></span>
    <span>Cashback · {item.cashback > 0 && rate === "0.0%" ? "<0.1%" : rate}<b>{format(item.cashback)}</b></span>
    <span>Net spend<b>{format(item.cashNet)}</b></span>
  </div>;
}

function ReportCard({ item, go, today, month, total }) {
  const { hidden, percent } = useMoney();
  const Icon = icons[item.type] || CircleHelp;
  const cycle = !!item.end;
  const closing = item.daysLeft < 0 ? "Closed" : item.daysLeft === 0 ? "Closes today"
    : item.daysLeft === 1 ? "Closes tomorrow" : "Closes in " + item.daysLeft + " days";
  function open() {
    const payment = item.sources.map(name => name === "—" ? "Unspecified" : name);
    go("Transactions", cycle
      ? {payment, start:item.start, end:item.end > today ? today : item.end, period:""}
      : {payment, period:month});
  }
  return <article className="cc-panel cr-item">
    <div className="cr-title">
      <Icon aria-hidden="true"/>
      <div><strong>{item.name || item.type}</strong>
        <div>{cycle ? date(item.start) + " – " + date(item.end)
          : item.sources.length + (item.sources.length === 1 ? " source" : " sources")}</div>
      </div>
    </div>
    {cycle ? <span className="cr-badge">{closing}</span> : !hidden && total > 0 &&
      <div className="cr-share">
        <span><i style={{width: item.spend / total * 100 + "%"}} /></span>
        {percent(item.spend, total)} of spend
      </div>}
    {item.count ? <>
      <Metrics item={item}/>
      <button onClick={open} aria-label={"View transactions for " + (item.name || item.type)}>
        View {item.count} {item.count === 1 ? "transaction" : "transactions"} <ChevronRight/>
      </button>
    </> : <span>No recorded transactions</span>}
  </article>;
}

export function Statements({ rows, cards, go, today }) {
  const [offset, setOffset] = useState("0");
  const items = statements(rows, cards, today, Number(offset));
  const {format} = useMoney();
  return <>
    <section className="cc-panel cr-intro">
      <Choice label="Statement cycle" value={offset} change={setOffset}
        options={Array.from({length:12}, (_,i) => [String(-i), i === 0 ? "Current cycle" : i === 1 ? "Last cycle" : i + " cycles ago"])} />
      <div>
        Gross spend across {items.length} credit cards
        <strong>{format(items.reduce((sum,item) => sum + item.spend,0))}</strong>
      </div>
      <p>Each cycle includes its closing day. Totals use recorded purchase dates and may differ from bank statements. Payment due dates and balances are unavailable.</p>
    </section>
    <div className="cr-grid">
      {items.map(item => <ReportCard key={item.name} item={item} go={go} today={today}/>)}
    </div>
  </>;
}

export function PaymentTypes({ entries, cards, month, change, periods, go }) {
  const groups = sourceTypes(entries, cards);
  const total = groups.reduce((sum,item) => sum + item.spend,0);
  return <>
    <Choice label="Period" value={month} change={change} options={Object.entries(periods)}/>
    <div className="cr-grid">
      {groups.map(item => <ReportCard key={item.type} item={item} go={go} month={month} total={total}/>)}
    </div>
  </>;
}
