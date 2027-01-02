import { MonthlyChart, Distribution } from "./Recap";
import { yearWindow } from "./periods";
import { RewardLink, RewardsAnalytics } from "./RewardViews";
import { TransactionReturns } from "./TransactionReturns";
import {SelectField} from "./modern/Controls"
import { useState } from "react";
import { reportRows, breakdown, monthly, summarize, transaction } from "./analytics.js";
import { daysIn, monthLabel, pad } from "./reports.js";
import { between, comparisonWindows, dailyStats, merchantGroups, reportPeriod, spendingChanges } from "./insightStats.js";
import { useMoney } from "./preferences.js";
import TransactionIcon from "./TransactionIcon.jsx";
import "./Analytics.css";
export { Cards } from "./Cards.jsx";

const icons = {
  Rewards:"M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8C2 8 6 -2 12 8C18 -2 22 8 12 8",
  Insights:"M2 18l7-8 5 4 8-10m-7 0h7v7",
  Calendar:"M3 5h18v16H3zM8 3v4m8-4v4M3 10h18M8 15h2m4 0h2",
  Merchants:"M3 10l2-6h14l2 6M5 13v7h14v-7M3 10q3 5 6 0 3 5 6 0 3 5 6 0M10 20v-5h4v5",
  Records:"m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z",
  Bars:"M4 20V9m6 11V4m6 16v-7m5 7H2",
  Compare:"M3 7h17l-4-4m5 14H4l4 4",
  Mix:"M10 3a9 9 0 1 0 11 11H10zM14 2v8h8a9 9 0 0 0-8-8Z",
};
function Icon({name}) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]} /></svg>;
}
const date = iso => new Date(iso).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});
const count = n => n + (n === 1 ? " transaction" : " transactions");
const labels = {spend:"Gross spend",cashNet:"Net spend",cashback:"Cashback",count:"Transactions"};
const week = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];

function Choice({label,value,change,options}) {
  return <label className="an-choice"><span>{label}</span>
    <SelectField aria-label={label} value={value} onChange={e => change(e.target.value)}>
      {options.map(([key,text]) => <option key={key} value={key}>{text}</option>)}
    </SelectField>
  </label>;
}

function Panel({title,icon,control,children}) {
  return <div className="an-panel">
    <div className="an-heading"><h3><Icon name={icon}/>{title}</h3>{control}</div>
    {children}
  </div>;
}

function Entries({rows}) {
  const {format} = useMoney();
  const [full,setFull] = useState(false);
  return <div className="an-entries">
    {(full ? rows : rows.slice(0,5)).map(row => {
      const item = transaction(row);
      return <div key={row.txnId} className="an-entry">
        <TransactionIcon row={row} />
        <div><strong>{row.merchant || row.description}</strong><span>{date(row.date)} · {row.subType || row.category} · {row.payment}</span></div>
        <div><strong>{format(item.spend)}</strong><TransactionReturns item={item}/><span>Net {format(item.cashNet)}</span></div>
      </div>;
    })}
    {rows.length > 5 && <button className="an-more" onClick={() => setFull(!full)}>{full ? "Show less" : "Show all " + rows.length}</button>}
  </div>;
}

function Summary({entries,days,credits}) {
  const {format,percent} = useMoney();
  const totals = summarize(entries,credits);
  return <div className="an-summary">
    {[
      ["Gross spend",format(totals.spend),count(totals.count)],
      ["Net spend",format(totals.cashNet),format(totals.refunds) + " refunded" + (totals.paidBack ? " · "+format(totals.paidBack)+" Paid Back" : "")],
      ["Cashback",format(totals.cashback),percent(totals.cashback,totals.spend) + " effective rate"],
      ["Daily average",format(Math.round(totals.spend / days)),days + (days === 1 ? " calendar day" : " calendar days")],
    ].map(([label,value,note]) => label==="Cashback"?<div key={label} data-formula={label}><RewardLink title={label} rows={entries} initial="earned"><span>{label}<strong>{value}</strong></span></RewardLink><span>{note}</span></div>:<div key={label} data-formula={label} tabIndex={0}><span>{label}</span><strong>{value}</strong><span>{note}</span></div>)}
  </div>;
}

function PeriodChange({rows,credits=[],window,allTime,annual=false}) {
  const {format,percent} = useMoney();
  const [field,setField] = useState("category");
  const [full,setFull] = useState(false);
  const {start,end,previousStart,previousEnd,available} = window;
  const current = between(rows,start,end), prior = between(rows,previousStart,previousEnd);
  if (!available || !prior.length || !current.length) return <Panel title="Period comparison" icon="Compare">
    <p>There isn’t enough matching history to compare these dates. Try a different period or clear the filters.</p>
  </Panel>;
  const after = summarize(current,between(credits,start,end)), before = summarize(prior,between(credits,previousStart,previousEnd));
  const subscriptions = list=>list.filter(r=>r.category==="Subscriptions").map(r=>({...r,service:r.merchant||r.subType}));
  const changes = field==="subscriptions" ? spendingChanges(subscriptions(current),subscriptions(prior),"service") : spendingChanges(current,prior,field);
  const show = (key,value) => key === "count" ? value : format(value);
  const difference = after.count - before.count;
  const averageBefore = Math.round(before.spend / before.count);
  const averageAfter = Math.round(after.spend / after.count);
  return <div className="an-grid">
    <Panel title={annual ? "Year over year" : allTime ? "Latest month vs previous" : "Period comparison"} icon="Compare">
      <p>{date(start)} – {date(end)}<br/>vs {date(previousStart)} – {date(previousEnd)}</p>
      {annual && <small>Both periods use the same calendar boundaries.</small>}
      <div className="an-observation">
        <strong>{difference ? Math.abs(difference) + (difference > 0 ? " more " : " fewer ") +
          (Math.abs(difference) === 1 ? "purchase" : "purchases") : "Same number of purchases"}</strong>
        <span>Average purchase {averageBefore === averageAfter ? "held at " + format(averageAfter) :
          (averageAfter > averageBefore ? "rose" : "fell") + " from " + format(averageBefore) + " to " + format(averageAfter)}.</span>
      </div>
      <div className="an-comparison">
        {annual && <div className="an-line">
          <strong>Cashback rate</strong>
          <span>{percent(before.cashback,before.spend)} → {percent(after.cashback,after.spend)}</span>
        </div>}
        {Object.entries(labels).map(([key,label]) => {
          const delta = after[key] - before[key];
          return <div key={key} className="an-line">
            <div><strong>{label}</strong><span>{show(key,before[key])} → {show(key,after[key])}</span></div>
            <b>{before[key] > 0 ? percent(delta,before[key]) : "—"}</b>
          </div>;
        })}
      </div>
    </Panel>
    <Panel icon="Insights" title="What changed" control={<Choice label="Compare by" value={field} change={v => {setField(v);setFull(false);}}
      options={[["category","Category"],["subType","Subcategory"],["payment","Payment source"],["merchant","Merchant"],["subscriptions","Subscriptions"]]}/>}>
      <p>Largest changes in gross spend for the compared dates.</p>
      {!changes.length && <p>Spending was unchanged.</p>}
      {(full ? changes : changes.slice(0,4)).map(g => <div className="an-line" key={g.name}>
        <div><strong>{g.name === "—" ? "Unspecified" : g.name}</strong><span>{format(g.previous)} → {format(g.spend)}</span></div>
        <b className={g.change > 0 ? "an-up" : "an-down"}>{g.change > 0 ? "↑" : "↓"} {format(Math.abs(g.change))}</b>
      </div>)}
      {changes.length > 4 && <button className="an-more" onClick={() => setFull(!full)}>{full ? "Show less" : "Show all changes"}</button>}
    </Panel>
  </div>;
}

function Patterns({days,entries}) {
  const {format,percent,hidden} = useMoney();
  const {averages,weekday,weekend} = days;
  const max = Math.max(...averages);
  const top = breakdown(entries,"category")[0];
  const totals = summarize(entries);
  const firstHalf = summarize(entries.filter(row => Number(row.date.slice(8)) <= 15));
  const largest = breakdown(entries,"date")[0];
  const medianValues = entries.map(row => transaction(row).spend).sort((a,b) => a-b);
  const mid = Math.floor(medianValues.length/2);
  const median = Math.round((medianValues[mid]+medianValues[Math.floor((medianValues.length-1)/2)])/2);
  const avg = value => value === null ? "—" : format(value);
  return <div className="an-grid">
    <Panel title="Spending by weekday" icon="Bars">
      <p>Average per calendar day, including days without spend.</p>
      <div className="an-week">{averages.map((value,i) => <div key={week[i]}>
        <span><i style={{"--length":!hidden && max ? value/max*100+"%" : "0%"}} /></span>
        {week[i]}<b>{avg(value)}</b>
      </div>)}</div>
      <div className="an-pair"><div>Weekday average<strong>{avg(weekday)}</strong></div><div>Weekend average<strong>{avg(weekend)}</strong></div></div>
    </Panel>
    <Panel title="Spending patterns" icon="Mix">
      {[
        ["Top category",top.name,percent(top.spend,totals.spend)],
        ["Peak day",date(largest.name),format(largest.spend)],
        ["Typical purchase","Median of " + count(entries.length),format(median)],
        ["Average purchase","Gross spend per transaction",format(Math.round(totals.spend/entries.length))],
      ].map(([title,note,value]) => <div className="an-line" key={title}><div><strong>{title}</strong><span>{note}</span></div><b>{value}</b></div>)}
      <div className="an-pair"><div>Days 1–15<strong>{format(firstHalf.spend)}</strong></div><div>Days 16–31<strong>{format(totals.spend-firstHalf.spend)}</strong></div></div>
    </Panel>
  </div>;
}

function Calendar({entries,days,start,end}) {
  const {format,hidden} = useMoney();
  const [picked,setPicked] = useState("");
  const [page,setPage] = useState("");
  const months = [...new Set(days.days.map(d => d.date.slice(0,7)))].reverse();
  const month = months.includes(page) ? page : months[0];
  const visible = days.days.filter(d => d.date.startsWith(month));
  const peak = Math.max(...visible.map(d => d.spend));
  const selected = visible.find(d => d.date === picked) || visible.find(d => d.spend === peak);
  const matches = entries.filter(row => row.date === selected.date);
  const byDate = new Map(visible.map(d => [d.date,d.spend]));
  return <div className="an-grid">
    <Panel title="Daily spending" icon="Calendar" control={<Choice label="Month" value={month} change={m=>{setPage(m);setPicked("");}} options={months.map(m => [m,monthLabel(m)])}/>}>
      <div className="an-heat">
        {week.map(name => <span key={name}>{name}</span>)}
        {Array.from({length:daysIn(month)},(_,i) => {
          const key = month+"-"+pad(i+1);
          const amount = byDate.get(key);
          const level = !hidden && amount ? Math.ceil(4*Math.sqrt(amount/peak)) : 0;
          return <button key={key} disabled={amount === undefined} aria-pressed={key === selected.date}
            data-level={level} style={{gridColumnStart:i ? undefined : (new Date(key).getUTCDay()+6)%7+1}}
            aria-label={date(key)+(amount === undefined ? "" : " · "+format(amount))} onClick={() => setPicked(key)}>{i+1}</button>;
        })}
      </div>
      <p>Select a day to see its transactions. Darker tiles indicate higher gross spend.</p>
      <div className="an-pair"><div>No-spend days<strong>{visible.filter(d=>!d.spend).length} of {visible.length}</strong></div><div>Highest day<strong>{format(peak)}</strong></div></div>
      <p>Selected range · {date(start)} – {date(end)}</p>
    </Panel>
    <Panel title={date(selected.date)} icon="Bars">
      <div className="an-line"><strong>{count(matches.length)}</strong><b>{format(selected.spend)}</b></div>
      {matches.length ? <Entries key={selected.date} rows={matches}/> : <p>No transactions recorded for this day.</p>}
    </Panel>
  </div>;
}

function Merchants({entries}) {
  const {format,percent} = useMoney();
  const [left,setLeft] = useState("");
  const [right,setRight] = useState("");
  const [order,setOrder] = useState("spend");
  const [full,setFull] = useState(false);
  const groups = merchantGroups(entries);
  const a = groups.find(g => g.name === left) || groups[0];
  const b = groups.find(g => g !== a && g.name === right) || groups.find(g => g !== a);
  const options = groups.map(g => [g.name,g.name]).sort(([x],[y]) => x.localeCompare(y));
  const ranked = [...groups].sort((x,y) => y[order]-x[order]);
  return <>
    <Panel icon="Compare" title="Compare merchants">
      <p>Grouped by merchant. When the merchant is missing, the transaction description is used.</p>
      <div className="an-grid">{[a,b].filter(Boolean).map((g,i) => <div className="an-merchant" key={i}>
        <Choice label={i ? "Compare with" : "Merchant"} value={g.name} change={i ? setRight : name => {
          if (name === b?.name) setRight(a.name);
          setLeft(name);
        }} options={options.filter(([name]) => !i || name !== a.name)} />
        <div className="an-pair">
          <div>Gross spend<strong>{format(g.spend)}</strong></div>
          <div>Net spend<strong>{format(g.cashNet)}</strong></div>
          <div><RewardLink title="Merchant cashback" rows={g.entries} initial="earned"><span>Cashback<strong>{format(g.cashback)}</strong></span></RewardLink></div>
          <div>Cashback rate<strong>{percent(g.cashback,g.spend)}</strong></div>
          <div>Average purchase<strong>{format(Math.round(g.spend/g.count))}</strong></div>
          <div>Transactions<strong>{g.count}</strong></div>
        </div>
        <details key={g.name}><summary>View transactions</summary><Entries rows={g.entries}/></details>
      </div>)}</div>
    </Panel>
    <Panel icon="Merchants" title="Merchant rankings" control={<Choice label="Rank by" value={order} change={setOrder} options={Object.entries({...labels,rate:"Cashback rate"})}/>}>
      {(full ? ranked : ranked.slice(0,6)).map(g => <details key={g.name}>
        <summary><span>{g.name}</span><b>{order === "rate" ? percent(g.cashback,g.spend) : order === "count" ? count(g.count) : format(g[order])}</b></summary>
        <Entries rows={g.entries}/>
      </details>)}
      {groups.length > 6 && <button className="an-more" onClick={() => setFull(!full)}>{full ? "Show less" : "Show all merchants"}</button>}
    </Panel>
  </>;
}

function Records({entries,days}) {
  const {format} = useMoney();
  const purchases = entries.map(transaction);
  const months = monthly(entries);
  const max = (list,key) => list.reduce((a,b) => a[key] >= b[key] ? a : b);
  const largest = max(purchases,"spend"), reward = max(purchases,"cashback");
  const high = max(months,"spend"), low = months.reduce((a,b) => a.spend <= b.spend ? a : b);
  const best = max(months,"cashback");
  const busy = max(breakdown(entries,"date"),"count");
  const detail = item => (item.row.merchant || item.row.description)+" · "+date(item.row.date);
  return <Panel title="Spending records" icon="Records">
    <div className="an-records">{[
      ["Largest purchase",format(largest.spend),detail(largest)],
      ["Largest cashback",format(reward.cashback),reward.cashback ? detail(reward) : "No cashback recorded",[reward.row]],
      ["Busiest day",count(busy.count),date(busy.name)],
      ["Highest spend",format(high.spend),monthLabel(high.month)],
      ["Lowest spend",format(low.spend),monthLabel(low.month)],
      ["Best cashback month",format(best.cashback),best.cashback ? monthLabel(best.month) : "No cashback recorded",entries.filter(r=>r.date.startsWith(best.month))],
      ["No-spend days",days.quiet,"Across the selected dates"],
      ["Longest no-spend streak",days.longest + (days.longest === 1 ? " day" : " days"),"Consecutive days"],
     ].map(([title,value,note,purchases]) => <div key={title}><span>{title}</span>
      {purchases?<RewardLink title={title} rows={purchases} initial="earned"><strong>{value}</strong></RewardLink>:<strong>{value}</strong>}
      <span>{note}</span></div>)}</div>
    <p>Monthly records include partial months with activity. No-spend days have no matching spend within the selected dates.</p>
  </Panel>;
}

function YearTrends({entries,credits,year}) {
  const {format} = useMoney();
  const months = monthly(reportRows(entries,credits));
  const sorted = [...months].sort((a,b)=>b.spend-a.spend);
  return <div className="yr">
    <MonthlyChart months={months} year={year}/>
    <div className="an-grid">
      <Panel title="Monthly spending" icon="Bars">
        {[["Average",Math.round(summarize(entries).spend/months.length),months.length+" active months"],
          ["Highest",sorted[0].spend,monthLabel(sorted[0].month)],
          ["Lowest",sorted.at(-1).spend,monthLabel(sorted.at(-1).month)]].map(([label,n,note])=>
          <div className="an-line" key={label}><div><strong>{label}</strong><span>{note}</span></div><b>{format(n)}</b></div>)}
        <p>Includes partial months with transactions.</p>
      </Panel>
      <Distribution entries={entries}/>
    </div>
  </div>;
}

function DailyTrend({days}) {
  const {format,hidden} = useMoney();
  let running=0;
  const values=[];
  for (const day of days) { running+=day.spend; values.push({...day,total:running}); }
  const [chosen,pick]=useState("");
  const point=values.find(d=>d.date===chosen)||values.at(-1);
  const max=Math.max(1,...values.map(d=>d.spend));
  return <Panel title="Daily spending pace" icon="Bars">
    <div className="gp-bars">{values.map(d=>
      <button key={d.date} onClick={()=>pick(d.date)} aria-pressed={d===point} aria-label={date(d.date)+" · "+format(d.spend)}>
        <i style={{height:hidden?"0%":Math.max(2,d.spend/max*100)+"%"}}/>
      </button>)}</div>
    <div className="an-line"><span>{date(values[0].date)}</span><span>{date(values.at(-1).date)}</span></div>
    <div className="an-pair"><div>{date(point.date)}<strong>{format(point.spend)}</strong></div>
      <div>Spent through this day<strong>{format(point.total)}</strong></div></div>
  </Panel>;
}

export function Analytics({rows,credits=[],period,filters,clear,first,last,modern,range,setRange}) {
  const [view,setView] = useState("Insights");
  const [local,save] = useState(null);
  const mode = (range || local)?.mode || "";
  const custom = (range || local)?.custom || [first,last];
  const selected = mode || period || "";
  const [start,end] = reportPeriod(selected,first,last,custom);
  const valid = start && end && start >= first && end <= last && start <= end;
  const entries = valid ? between(rows,start,end) : [];
  const payments = valid ? between(credits,start,end) : [];
  const days = entries.length ? dailyStats(entries,start,end) : null;
  const yearly = !mode && period?.length===4;
  const monthlyView = !mode && period?.length===7;
  const prior = (yearly || monthlyView) && yearWindow(period,first,last);
  const options = [["","Selected period"],["30","Last 30 days"],["90","Last 90 days"],["custom","Custom dates"]];
  const update = setRange || save;
  return <div className="an">
    <div className="an-toolbar">
      <div className="an-tabs">{["Insights","Rewards","Calendar","Merchants","Records"].map(name =>
        <button key={name} aria-pressed={view===name} onClick={() => setView(name)}><Icon name={name}/>{modern&&name==="Insights"?"Trends":name}</button>)}</div>
      <Choice label="Date range" value={mode} change={v=>update({mode:v,custom})} options={options}/>
    </div>
    {mode === "custom" && <div className="an-custom">{["From","To"].map((label,i) =>
      <label key={label}>{label}<input type="date" value={custom[i]} min={first} max={last}
        onChange={e=>update({mode,custom:custom.map((v,j)=>i===j?e.target.value:v)})}/></label>)}</div>}
    {!!filters.length && <div className="an-applied">Filters · {filters.join(" / ")}<button onClick={clear}>Clear all</button></div>}
    {!valid ? <p role="alert">Choose a start and end date between {date(first)} and {date(last)}, in order.</p> :
      !days ? <p>No transactions match this period and filters.</p> : <>
        <div className="an-dates">{date(start)} – {date(end)}</div>
        {view==="Rewards"?<RewardsAnalytics rows={entries} history={rows} end={end}/>:<Summary credits={payments} entries={entries} days={days.days.length}/>}
        {view === "Insights" && <>
          {yearly && <YearTrends credits={payments} key={period} entries={entries} year={period}/>}
          {monthlyView && <DailyTrend days={days.days}/>}
          {!yearly && <PeriodChange credits={credits} rows={rows} window={comparisonWindows(selected,start,end,first)} allTime={!selected}/>}
          {prior && <PeriodChange credits={credits} annual rows={rows} window={prior}/>}
          {yearly && !prior && <p>Year-over-year comparison needs history from the start of the same period last year.</p>}
          <Patterns days={days} entries={entries}/>
        </>}
        {view === "Calendar" && <Calendar entries={entries} days={days} start={start} end={end}/>}
        {view === "Merchants" && <Merchants entries={entries}/>}
        {view === "Records" && <Records entries={entries} days={days}/>}
      </>}
  </div>;
}
