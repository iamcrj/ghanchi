import { useState } from "react";
import { breakdown, dayOf, monthly, summarize } from "./analytics";
import { budgetStats, daysIn, monthLabel, recurring } from "./reports";
import { useMoney, useSetting } from "./preferences";
import { Records, Stats, Tabs } from "./Reports.jsx";

function Budgets({ rows, month, months, chooseMonth }) {
  const [limits, save, failed] = useSetting("budgets", {});
  const { format, percent, hidden } = useMoney();
  const entries = rows.filter(row => row.date.startsWith(month));
  const totals = new Map(breakdown(entries,"category").map(g => [g.name,g.spend]));
  const categories = [...new Set(rows.map(r => r.category))].sort();
  const days = daysIn(month);
  const elapsed = rows[0].date.startsWith(month) ? dayOf(rows[0]) : days;
  return <section>
    <div className="panel-title"><h2>Monthly budgets</h2>
      <select aria-label="Budget month" value={month} onChange={e => chooseMonth(e.target.value)}>
        {months.map(m => <option key={m} value={m}>{monthLabel(m)}</option>)}
      </select>
    </div>
    <p>Set monthly limits in rupees. Limits apply across months on this device. Clear a limit to remove it.</p>
    {elapsed < days && <p>Based on spending through {rows[0].date}. Projections use the daily average so far.</p>}
    {failed && <p role="alert">This browser could not save your limits.</p>}
    {["", ...categories].map(category => {
      const spend = category ? totals.get(category) ?? 0 : summarize(entries).spend;
      const value = Object.hasOwn(limits,category) ? limits[category] : "";
      const limit = Math.round(Number(value)*100);
      const { remaining, daily, projected } = budgetStats(spend,limit,elapsed,days);
      return <div key={category} className="budget">
        <label>{category || "Overall"} · {format(spend)}
          {!hidden && <input type="number" min="0" step="0.01" inputMode="decimal" placeholder="Set limit"
            value={value} onChange={e => {
              const v = e.target.value;
              if (Number(v) >= 0 && Number.isFinite(Number(v))) save({...limits,[category]:v});
            }}/>}
        </label>
        {limit > 0 && <>
          <progress max={limit} value={spend} aria-label={category || "Overall"} />
          <div className={remaining < 0 ? "warning" : ""}>{percent(spend,limit)} used · {format(Math.abs(remaining))} {remaining < 0 ? "over budget" : "left"}</div>
          {daily !== null && <div className={projected > limit ? "warning" : ""}>
            {format(daily)} per remaining day · Projected {format(projected)}{projected > limit && " · Above limit"}
          </div>}
        </>}
      </div>;
    })}
  </section>;
}

function Recurring({ rows, asOf }) {
  const {format} = useMoney();
  const bills = recurring(rows, asOf);
  const total = bills.reduce((n,b) => n+b.amount,0);
  const fixed = bills.reduce((n,b) => n+(b.fixed ? b.amount : 0),0);
  return <section>
    <h2>Likely recurring expenses</h2>
    <p>Estimates as of {asOf}. A matching note and category must occur once a month for three consecutive months, within a ten-day window. The last charge sets the estimated cost.</p>
    {!bills.length ? <p>No recent matches.</p> : <>
      <Stats items={[["Monthly estimate",format(total)],["Fixed portion",format(fixed)],["Annual estimate",format(total*12)]]}/>
      <h3>Expected payments</h3>
      {bills.map(b => <div className="bill" key={JSON.stringify([b.name,b.category])}>
        <div><b>{b.name}</b><div>{b.category} · {b.due < asOf ? "Check for payment" : "Expected"} {b.due}</div></div>
        <div><b>{format(b.amount)}</b>
          {b.fixed ? <div>Fixed</div> : b.change !== 0 && <div className={b.change > 0 ? "warning" : ""}>
            {b.change > 0 ? "Up" : "Down"} {format(Math.abs(b.change))}</div>}
        </div>
      </div>)}
    </>}
  </section>;
}

function Recap({rows}) {
  const {format,percent} = useMoney();
  const years = [...new Set(rows.map(r => r.date.slice(0,4)))];
  const [year,setYear] = useState(years[0]);
  const expenses = rows.filter(r => r.date.startsWith(year));
  const {spend, cashback,net,count} = summarize(expenses);
  const months = monthly(expenses);
  const top = breakdown(expenses,"category")[0];
  return <>
    <section className="accent">
      <div className="panel-title"><h2>Your year in review</h2>
        <select aria-label="Year" value={year} onChange={e => setYear(e.target.value)}>
          {years.map(y => <option key={y}>{y}</option>)}
        </select>
      </div>
      <p>{expenses.at(-1).date} to {expenses[0].date} · {count} expenses</p>
      <Stats items={[["Total spending",format(spend)],["Cashback",format(cashback),percent(cashback,spend)],
        ["Net spending",format(net)],["Top category",top.name,format(top.spend)]]}/>
    </section>
    <Records expenses={expenses}/>
    <section><h2>Monthly recap</h2>
      {months.map(m => <div className="bill" key={m.month}><b>{monthLabel(m.month)}</b>
        <div>{format(m.spend)}<div>{format(m.cashback)} back</div></div></div>)}
    </section>
  </>;
}

export function More(props) {
  const [tab,setTab] = useState("Budgets");
  const { install, setInstall, dark, toggleDark, hidden, toggleHidden, rows } = props;
  return <>
    <Tabs active={tab} change={setTab} items={["Budgets","Recurring","Year recap","Settings"]}/>
    {!rows.length && tab !== "Settings" ? <section>No expenses yet.</section> :
      tab === "Budgets" ? <Budgets {...props}/> :
      tab === "Recurring" ? <Recurring {...props}/> :
      tab === "Year recap" ? <Recap {...props}/> :
      <section className="settings">
        <h2>Display & privacy</h2>
        <button aria-pressed={dark} onClick={toggleDark}>Dark mode · {dark ? "On" : "Off"}</button>
        <button aria-pressed={hidden} onClick={toggleHidden}>Hide amounts · {hidden ? "On" : "Off"}</button>
        <p>Hides amounts and rates on screen. Labels and chart shapes remain visible. The public API and browser storage still contain the data.</p>
        <h2>Install GhanChi</h2>
        {install ? <button onClick={async () => { await install.prompt(); setInstall(null); }}>Install app</button> :
          <p>On iPhone, use Share → Add to Home Screen. In supported browsers, use Install or Add to Home Screen from the browser menu.</p>}
      </section>}
  </>;
}
