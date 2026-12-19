import { useState } from "react";
import { breakdown, dayOf, monthly, summarize, transaction } from "./analytics";
import { calendar, compareRange, comparison, daysIn, monthLabel, pad } from "./reports";
import { useMoney } from "./preferences";
import { Trends } from "./Insights.jsx";

export function Tabs({ items, active, change }) {
  return <div className="tabs">{items.map(item =>
    <button key={item} aria-pressed={active === item} onClick={() => change(item)}>{item}</button>)}</div>;
}

export function Stats({ items }) {
  return <dl className="stats">{items.map(([label, value, detail]) =>
    <div key={label}><dt>{label}</dt><dd>{value}</dd>{detail && <div>{detail}</div>}</div>)}</dl>;
}

function Choice({ label, values, value, change, display = x => x }) {
  return <label className="choice">{label}
    <select value={value} onChange={e => change(e.target.value)}>
      {values.map(item => <option key={item} value={item}>{display(item)}</option>)}
    </select>
  </label>;
}

function Leaderboard({ rows, field, select }) {
  const { format, percent } = useMoney();
  const [order, setOrder] = useState("Spend");
  const [limit, setLimit] = useState(10);
  const merchant = field === "description";
  const options = { Spend: "spend", Cashback: "cashback", Rate: "rate", Transactions: "count", Net: "net" };
  const groups = breakdown(rows, field).map(g => ({ ...g, rate: g.spend ? g.cashback / g.spend : -Infinity }));
  const key = options[order];
  groups.sort((a, b) => b[key] - a[key]);
  return <section className="board">
    <div className="panel-title"><h2>{merchant ? "Merchants & notes" : field === "category" ? "Category performance" : "Payment performance"}</h2>
      <Choice label="Rank by" values={Object.keys(options)} value={order} change={setOrder} /></div>
    <p>{merchant ? "Grouped by transaction description. Select a name to compare merchants." : field === "category" ? "Select a category to view its expenses." : "Select a payment source to see its trends and categories."}</p>
    <div className="score titles"><span>{merchant ? "Description" : field === "category" ? "Category" : "Payment"}</span><span>Spend</span><span>Cashback</span><span>Rate</span><span>Net</span>{merchant && <span>Average</span>}</div>
    {groups.slice(0, limit).map(g => <button className="score" key={g.name} onClick={() => select(g.name)}>
      <span>{g.name === "—" ? "Unspecified" : g.name} <small>{g.count}</small></span>
      <span data-label="Spend">{format(g.spend)}</span>
      <span data-label="Cashback">{format(g.cashback)}</span>
      <span data-label="Rate">{percent(g.cashback, g.spend)}</span>
      <span data-label="Net">{format(g.net)}</span>
      {merchant && <span data-label="Average">{format(g.spend / g.count)}</span>}
    </button>)}
    {groups.length > limit && <button className="expand" onClick={() => setLimit(limit + 20)}>Show more</button>}
  </section>;
}

export function Cards({ expenses, rows, period, chooseMonth, drill }) {
  const { format, percent } = useMoney();
  const [card, setCard] = useState("");
  const groups = breakdown(expenses, "payment");
  const active = groups.find(g => g.name === card);
  const eligible = groups.filter(g => g.name !== "—" && g.spend > 0);
  const best = [...eligible].sort((a,b) => b.cashback / b.spend - a.cashback / a.spend)[0];
  const most = eligible.sort((a,b) => b.cashback - a.cashback)[0];
  const entries = expenses.filter(row => row.payment === card);
  if (active) return <>
    <section>
      <div className="panel-title"><h2>{card === "—" ? "Unspecified" : card}</h2>
        <button onClick={() => setCard("")}>All payments</button></div>
      <Stats items={[["Spending",format(active.spend)], ["Cashback",format(active.cashback)],
        ["Rate",percent(active.cashback,active.spend)], ["Net spend",format(active.net)]]}/>
      <button onClick={() => drill("payment", card)}>View {active.count} transactions →</button>
    </section>
    <Trends rows={rows.filter(r => r.payment === card)} period={period} chooseMonth={chooseMonth} />
    <Leaderboard rows={entries} field="category" select={name => drill("category", name, card)} />
  </>;
  return <>
    {most?.cashback > 0 && <section className="accent"><Stats items={[
      ["Most cashback",most.name,format(most.cashback)],["Highest rate",best.name,percent(best.cashback,best.spend)]
    ]}/></section>}
    <Leaderboard rows={expenses} field="payment" select={name => { setCard(name); window.scrollTo(0,0); }} />
  </>;
}

function Merchants({ expenses, drill }) {
  const { format } = useMoney();
  const groups = breakdown(expenses,"description");
  const [left, setLeft] = useState("Amazon Now");
  const [right, setRight] = useState("Instamart");
  const a = groups.find(g => g.name === left) ?? groups[0];
  const b = groups.find(g => g.name === right && g !== a) ?? groups.find(g => g !== a);
  const names = groups.map(g => g.name).sort();
  return <>
    <section>
      <h2>Compare merchants</h2>
      <div className="split">{[a,b].filter(Boolean).map((g,i) => <div key={i}>
        <Choice label={i ? "Compare with" : "Merchant"} value={g.name} values={i ? names.filter(n => n !== a.name) : names}
          change={i ? setRight : setLeft} />
        <Stats items={[["Spend",format(g.spend)],["Transactions",g.count],["Average",format(g.spend/g.count)],["Cashback",format(g.cashback)]]}/>
        <button onClick={() => drill("description",g.name)}>View expenses</button>
      </div>)}</div>
    </section>
    <Leaderboard rows={expenses} field="description" select={name => { setLeft(name); window.scrollTo(0,0); }} />
  </>;
}

function Insights({ rows, expenses, month, asOf, range }) {
  const { format, percent } = useMoney();
  const { current, prior, limit, previous, increase } = range
    ? compareRange(rows, range) : comparison(rows, month, asOf);
  const currentLabel = range ? "Selected dates" : monthLabel(month);
  const priorLabel = range ? "Previous period" : monthLabel(previous);
  const delta = current.spend - prior.spend;
  const biggest = expenses.map(transaction).sort((a,b) => b.spend - a.spend)[0];
  const top = breakdown(expenses,"category")[0];
  const total = summarize(expenses).spend;
  const weekend = row => [0,6].includes(new Date(row.date).getUTCDay());
  const first = row => dayOf(row) <= 15;
  const sum = fn => format(summarize(expenses.filter(fn)).spend);
  return <>
    <section className="accent">
      <h2>{currentLabel} vs {priorLabel}</h2>
      <p>{range ? "Previous dates · " + previous.join(" to ") : limit === 31 ? "Recorded monthly totals" : `Days 1–${limit} in each month`}</p>
      {current.count && prior.count ? <>
        <Stats items={[[currentLabel,format(current.spend)],[priorLabel,format(prior.spend)]]}/>
        <ul>
          <li>Spending {delta ? `${delta > 0 ? "rose" : "fell"} by ${format(Math.abs(delta))}${prior.spend ? " ("+percent(Math.abs(delta),prior.spend)+")" : ""}` : "was unchanged"}.</li>
          {increase?.change > 0 && <li>{increase.name} had the largest increase, up {format(increase.change)}.</li>}
          <li>Cashback went from {format(prior.cashback)} to {format(current.cashback)}{delta > 0 && current.cashback < prior.cashback ? " despite higher spending" : ""}.</li>
        </ul></> : <p>No comparable spending history for this period.</p>}
    </section>
    <section><h2>Spending patterns</h2>
      <p>Across the selected dates, {top.name} accounted for {percent(top.spend,total)} of spending.
        {" "}The largest purchase was {biggest.row.description} at {format(biggest.spend)} ({percent(biggest.spend,total)}).</p>
      <Stats items={[["Weekdays",sum(r => !weekend(r))],["Weekends",sum(weekend)],["Days 1–15",sum(first)],["Day 16 onward",sum(r => !first(r))]]}/>
    </section>
  </>;
}

function Calendar({ month, rows, months, chooseMonth, openDay }) {
  const { format, hidden } = useMoney();
  const start = month + "-01";
  const end = month + "-" + daysIn(month);
  const first = rows.at(-1).date > start ? rows.at(-1).date : start;
  const last = rows[0].date < end ? rows[0].date : end;
  const { days, quiet, peak } = calendar(rows, first, last);
  const amounts = new Map(days.map(d => [d.date, d.spend]));
  return <section>
    <div className="panel-title"><h2>Daily spending</h2>
      <Choice label="Month" values={months} value={month} change={chooseMonth} display={monthLabel} /></div>
    <p>Darker days have higher spending. Select a date to see expenses.</p>
    <div className="heat">
      {["Mo","Tu","We","Th","Fr","Sa","Su"].map(day => <span key={day}>{day}</span>)}
      {Array.from({length:daysIn(month)},(_,i) => {
        const date = month + "-" + pad(i+1);
        const amount = amounts.get(date);
        const level = amount ? Math.ceil(4 * Math.sqrt(amount / peak.spend)) : 0;
        return <button key={date} disabled={amount === undefined} data-level={level}
          style={{gridColumnStart:i ? undefined : (new Date(start).getUTCDay()+6)%7+1}}
          title={amount === undefined ? date : date+" · "+format(amount)} onClick={() => openDay(date)}>
          {i+1}{!!amount && !hidden && <span>{format(amount)}</span>}
        </button>;
      })}
    </div>
    <Stats items={[["No-spend days",quiet],["Highest daily spend",format(peak.spend),peak.date]]}/>
    <p>Only dates within the recorded history count. Days without entries are treated as zero.</p>
  </section>;
}

export function Records({ expenses }) {
  const { format } = useMoney();
  const months = monthly(expenses);
  const entries = expenses.map(transaction);
  const largest = entries.reduce((a,b) => a.spend >= b.spend ? a : b);
  const reward = entries.reduce((a,b) => a.cashback >= b.cashback ? a : b);
  const high = months.reduce((a,b) => a.spend >= b.spend ? a : b);
  const low = months.reduce((a,b) => a.spend <= b.spend ? a : b);
  const best = months.reduce((a,b) => a.cashback >= b.cashback ? a : b);
  const {longest} = calendar(expenses, expenses.at(-1).date, expenses[0].date);
  return <section><h2>Spending records</h2>
    <Stats items={[["Largest purchase",format(largest.spend),largest.row.description+" · "+largest.row.date],
      ["Highest cashback",format(reward.cashback),reward.row.description+" · "+reward.row.date],
      ["Most spent",format(high.spend),monthLabel(high.month)],["Least spent",format(low.spend),monthLabel(low.month)],
      ["Best cashback month",format(best.cashback),monthLabel(best.month)],["Longest no-spend streak",longest+" days"]]}/>
    <p>Records cover the selected entries, including partial months. Gaps between expenses count as no-spend days.</p>
  </section>;
}

export function Analytics(props) {
  const [view,setView] = useState("Insights");
  return <>
    <Tabs items={["Insights","Calendar","Merchants","Records"]} active={view} change={setView}/>
    {view === "Insights" && <Insights {...props}/>}
    {view === "Calendar" && <Calendar {...props}/>}
    {view === "Merchants" && <Merchants {...props}/>}
    {view === "Records" && <Records {...props}/>}
  </>;
}
