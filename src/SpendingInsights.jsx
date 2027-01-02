import MerchantCompare from "./modern/MerchantCompare";
import PeriodPicker from "./modern/PeriodPicker";
import { periodLabel } from "./periods";
import { dailyStats, reportPeriod } from "./insightStats";
import { behaviour } from "./exploration";
import { RewardLink } from "./RewardViews";
import { rewardStats } from "./rewards";
import Pulse from "./modern/Pulse"
import {MonthMap} from "./modern/Calendar"
import {gapDays,indiaDate} from "./modern/discovery"
import {Choice} from "./modern/Controls"
import {Modern} from "./modern/context"
import {Feed} from "./modern/Extras"
import { useContext, useRef, useState } from "react";
import { breakdown, monthOf, summarize, transaction } from "./analytics.js";
import { monthLabel } from "./reports.js";
import { useMoney } from "./preferences.js";
import { classification, comparison, habits, merchantProfile, monthDays, split } from "./spendingInsights.js";
import PreviewList from "./PreviewList.jsx";
import "./SpendingInsights.css";

const icons = {
  Changes:"M3 17l6-6 4 4 8-10M14 5h7v7",
  Merchants:"M4 11v10h16V11M2 9l3-6h14l3 6q-2 5-7 1-3 4-6 0-5 4-7-1ZM10 21v-6h4v6",
  Habits:"M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 15l3 3 5-5",
  Priorities:"M10 3a9 9 0 1 0 11 11H10zM14 2v8h8a9 9 0 0 0-8-8Z",
};
const controls = {
  arrow:"m6 9 6 6 6-6",
  close:"m6 6 12 12M6 18 18 6",
  check:"m5 12 4 4L19 6",
  search:"M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6",
  layers:"m3 7 9-5 9 5-9 5zM3 12l9 5 9-5M3 17l9 5 9-5",
  next:"M5 12h14m-6-6 6 6-6 6",
};
function Icon({name}) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name] || controls[name]}/></svg>;
}
function Panel({icon,title,children}) {
  return <section className="si-panel" data-icon={icon}><h3><Icon name={icon}/>{title}</h3>{children}</section>;
}
function Pick(props){return useContext(Modern)?<Choice {...props} options={props.options.map(v=>Array.isArray(v)?v:[v,v])}/>:<LegacyPick {...props}/> }
function LegacyPick({label,value,options,change}) {
  const dialog = useRef(null);
  const [query,setQuery] = useState("");
  const choices = options.map(item => Array.isArray(item) ? item : [item,item]);
  const selected = choices.find(([key])=>key===value)?.[1];
  const matches = choices.filter(([,name])=>name.toLowerCase().includes(query.trim().toLowerCase()));
  const icon = {Month:"Habits",Category:"layers",Merchant:"Merchants",Measure:"Changes"}[label] || "Priorities";
  function open(event) {
    const box = event.currentTarget.getBoundingClientRect();
    const menu = dialog.current;
    menu.style.setProperty("--left", Math.max(12,Math.min(box.left,window.innerWidth-376))+"px");
    menu.style.setProperty("--top", Math.max(12,Math.min(box.bottom+8,window.innerHeight-424))+"px");
    menu.showModal();
    const active = menu.querySelector('[aria-pressed="true"]');
    if (!menu.querySelector("input")) active?.focus({preventScroll:true});
    active?.scrollIntoView({block:"nearest"});
  }
  function navigate(event) {
    const options = [...event.currentTarget.querySelectorAll(".si-options button")];
    if (!options.length) return;
    if (event.key === "Enter" && event.target.type === "search") {
      event.preventDefault();
      options[0].click();
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const current = options.indexOf(event.target);
    const next = event.key === "ArrowDown" ? current+1 : current<=0 ? options.length-1 : current-1;
    options[next % options.length].focus();
  }
  return <div className="si-field si-picker">
    <button type="button" aria-haspopup="dialog" onClick={open}>
      <Icon name={icon}/><span><span className="si-picker-label">{label}</span><b>{selected}</b></span><Icon name="arrow"/>
    </button>
    <dialog ref={dialog} aria-label={label} onKeyDown={navigate} onClose={()=>setQuery("")} onClick={e=>{
      if (e.target === dialog.current) dialog.current.close();
    }}>
      <div className="si-menu">
        <div><strong>{label}</strong><button type="button" aria-label="Close" onClick={()=>dialog.current.close()}><Icon name="close"/></button></div>
        {options.length>7 && <label><Icon name="search"/><input type="search" aria-label={"Search "+label} placeholder="Search options" value={query} onChange={e=>setQuery(e.target.value)}/></label>}
        <div className="si-options">
          {matches.map(([key,name])=><button type="button" key={key} aria-pressed={value===key} onClick={()=>{
            dialog.current.close();
            change(key);
          }}>{name}{value===key && <Icon name="check"/>}</button>)}
          {!matches.length && <p role="status">No matches. Try a shorter search.</p>}
        </div>
      </div>
    </dialog>
  </div>;
}
function Stats({items}) {
  return <dl>{items.map(([label,value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
}
function Hero({label,value,children,chart}) {
  return <div className="si-hero"><div><span>{label}</span><strong>{value}</strong><span>{children}</span></div>{chart}</div>;
}
function ProfileChart({items,title}) {
  const {format,hidden} = useMoney();
  const max = Math.max(1,...items.map(([,value])=>Math.abs(value)));
  if (hidden) return null;
  return <div className="si-profile">
    <b>{title}</b>
    {items.map(([name,value])=><div key={name}>
      <span>{name}</span><div><i style={{width:Math.abs(value)/max*100+"%"}}/></div><b>{format(value)}</b>
    </div>)}
  </div>;
}
function Ring({part,total,caption}) {
  const {hidden} = useMoney();
  if (!total || hidden) return null;
  return <div className="si-ring" style={{"--share":part/total*100+"%"}}>
    <div><b>{Math.round(100*part/total)}%</b><small>{caption}</small></div>
  </div>;
}
function Bars({items,signed=false,choose}) {
  const {format,hidden} = useMoney();
  const max = Math.max(1,...items.map(([,value]) => Math.abs(value)));
  const Row = choose ? "button" : "div";
  return <PreviewList items={items}>{([name,value,note],i) =>
    <Row className="si-bar" key={i} onClick={choose ? ()=>choose(name) : undefined}
      data-direction={!hidden && signed && value ? value<0?"down":"up":undefined}>
      <span className="si-bar-head">
        <span>{name}{choose && <Icon name="next"/>}</span>
        <b>{!hidden && signed && value>0 ? "+" : ""}{format(value)}</b>
      </span>
      {!hidden && <span className="si-track"><i className={value<0 ? "si-negative" : ""} style={{width:Math.abs(value)/max*100+"%"}}/></span>}
      {note && <small>{note}</small>}
    </Row>
  }</PreviewList>;
}
const unique = list => [...new Set(list)].sort();
const count = (n,unit="transaction") => n+" "+unit+(n===1?"":"s");
const signed = (n,format) => (n>0 ? "+" : "") + format(n);
const average = totals => totals.count ? Math.round(totals.spend/totals.count) : 0;

function Changes({rows,credits,month,latest,openMerchant}) {
  const [choice,setChoice] = useState("");
  const categories = unique(rows.map(r=>r.category));
  const category = categories.includes(choice) ? choice : "";
  const {format,hidden} = useMoney();
  const {previous,days,now,then,effects,groups,newcomers,singles,recurring} = comparison(rows,month,latest,category,credits);
  const delta = now.cashNet-then.cashNet;
  const hasPrior = rows.some(r => monthOf(r)===previous);
  const money = value => hidden ? format(value) : signed(value,format);
  return <>
    <Pick label="Category" value={category} change={setChoice} options={[["","All categories"],...categories]}/>
    {!hasPrior ? <p>No transactions recorded in {monthLabel(previous)} for comparison.</p> : <>
      <Hero label="Change in net spend" value={money(delta)}
        chart={<ProfileChart title="Net spend" items={[[monthLabel(previous),then.cashNet],[monthLabel(month),now.cashNet]]}/>}>
        {monthLabel(month)} vs {monthLabel(previous)} · Days 1–{days}
      </Hero>
      <div className="si-grid" key={category+month}>
        <Panel icon="Changes" title="What drove the change">
          <Stats items={[["Transactions",then.count+" → "+now.count],["Average purchase",format(average(then))+" → "+format(average(now))]]}/>
          <Bars signed items={[
            ["Purchase frequency",effects.frequency],["Average purchase size",effects.average],
            ["Cashback impact",effects.cashback],["Refund impact",effects.refunds],
            ...(effects.paidBack ? [["Paid Back impact",effects.paidBack]] : []),
          ]}/>
          <p>Frequency uses the previous average purchase. The remaining gross change comes from purchase size. More cashback or refunds reduce net spend.</p>
        </Panel>
        <Panel icon="Priorities" title="Net change by subcategory">
          {groups.length ? <Bars signed items={groups}/> : <p>No change in net spending.</p>}
        </Panel>
        <Panel icon="Merchants" title="First-time merchants">
          {newcomers.length ? <Bars items={newcomers.map(g=>[g.name,g.spend])} choose={openMerchant}/> : <p>No new merchants recorded.</p>}
        </Panel>
        <Panel icon="Habits" title="Charges worth checking">
          <h4>Higher monthly charges</h4>
          {recurring.length ? <Bars items={recurring} signed/> : <p>No increases found for charges with the same description once a month for three months.</p>}
          <h4>Possible one-time purchases</h4>
          <p>Descriptions seen only once in their category through day {days}.</p>
          {singles.length ? <Bars items={singles.map(r=>[r.description,transaction(r).spend,r.date])}/> : <p>No one-time purchases found.</p>}
        </Panel>
      </div>
    </>}
  </>;
}

function Merchants({rows,selected,choose,go,period,peers,savePeers,compareOpen,toggleCompare}) {
  const {format,percent} = useMoney();
  const [metric,setMetric] = useState("spend");
  const merchants = breakdown(rows.filter(r=>r.merchant),"merchant").map(g=>g.name);
  if (!merchants.length) return <p>No merchant names recorded yet.</p>;
  const name = merchants.includes(selected) ? selected : merchants[0];
  const g = merchantProfile(rows,name);
  const best = g.best;
  const rewards=rewardStats(g.purchases);
  const refunded=g.purchases.filter(r=>transaction(r).refunds>0);
  const ordered=g.purchases.filter(r=>r.amount>0).sort((a,b)=>b.amount-a.amount);
  return <>
    <Pick label="Merchant" options={merchants.slice().sort()} value={name} change={choose}/>
    <Hero label={name+" · "+(period ? periodLabel(period)+" spend" : "Lifetime spend")} value={format(g.spend)}
      chart={<ProfileChart title="Recent spending" items={g.monthly.slice(0,3).reverse().map(m=>[monthLabel(m.name),m.spend])}/>}>
      {count(g.count)} · Last purchase {g.last}
    </Hero>
    {go && <MerchantCompare open={compareOpen} toggle={toggleCompare} rows={rows} merchant={g} merchants={merchants} period={period} go={go} selected={peers} remember={savePeers}/>}
    <div className="si-grid" key={name}>
      <Panel title="Purchase history" icon="Merchants">
        <Stats items={[
          ["Net spend",format(g.cashNet)],["Cashback",format(g.cashback)],["Average purchase",format(average(g))],
          ["Transactions / month",(g.count/g.months).toFixed(1)],["Average gap",g.gap === null ? "—" : g.gap.toFixed(1)+" days"],
          ["First purchase",g.purchases.at(-1).date],["Last purchase",g.last],["Most used source",g.source.name],
          ["Days since purchase",Math.max(0,gapDays(indiaDate(),g.last))],
        ]}/>
        {go && <button className="ds-action" onClick={()=>go("Transactions",{period,merchant:[name]})}>View {count(g.count)}</button>}
        <h4>Purchase range</h4>
        {ordered.length>0 && [["Highest",ordered[0]],["Lowest",ordered.at(-1)]].map(([title,row])=>
          <RewardLink key={title} title={title+" purchase"} className="gx-stat" rows={[row]}>
            <span>{title} purchase<small>{row.date}</small></span><b>{format(transaction(row).spend)}</b>
          </RewardLink>)}
        <h4>Highest recorded cashback rate</h4>
        <p>{best ? best.name+" · "+percent(best.cashback,best.spend)+" across "+count(best.count,"non-refunded purchase") : "No eligible cashback recorded."}</p>
      </Panel>
      <Panel title="Rewards and refunds" icon="Merchants">
        {[["issuer","Card cashback"],["merchantBonus","Merchant bonuses"],["unsplit","Unsplit cashback"]].map(([key,title])=>
          <RewardLink key={key} title={title} rows={g.purchases} metric={key} initial="earned" className="gx-stat">
            <span>{title}<small>{count(rewardStats(g.purchases,key).earned.length)} · {percent(rewards[key],g.spend)} of spend</small></span>
            <b>{format(rewards[key])}</b>
          </RewardLink>)}
        <RewardLink rows={refunded} title="Refunded transactions" className="gx-stat">
          <span>Refunds<small>{refunded.length} of {g.count} transactions · {percent(refunded.length,g.count)}</small></span>
          <b>{format(g.refunds)}</b>
        </RewardLink>
        <p>Card and merchant rewards are estimated using configured card rules. Purchases without a listed rate show unsplit cashback.</p>
      </Panel>
      <Panel title="Monthly trend" icon="Changes">
        <Pick label="Measure" value={metric} change={setMetric} options={[["spend","Gross spend"],["average","Average purchase"],["count","Transaction count"]]}/>
        {g.frequency && <p>Through day {g.frequency.days} · {count(g.frequency.current)} in {monthLabel(g.frequency.month)} vs {count(g.frequency.before)} in {monthLabel(g.frequency.previous)}.</p>}
        {metric==="count" ? <PreviewList items={g.monthly}>{m=><div className="si-line" key={m.name}>{monthLabel(m.name)}<b>{m.count}</b></div>}</PreviewList> :
          <Bars items={g.monthly.map(m=>[monthLabel(m.name),metric==="average" ? average(m) : m.spend,count(m.count)])}/>}
      </Panel>
      {go && <MonthMap key={name+period} rows={g.purchases} first={rows.at(-1).date} last={rows[0].date} initial={g.last.slice(0,7)} merchant={name} go={go}/>}
      <Panel title={"Merchant comparison · "+g.category} icon="Merchants">
        <p>Spending in this merchant’s largest category. Select a merchant to see its profile.</p>
        <Bars items={g.peers.map(p=>[p.name,p.spend,count(p.count)])} choose={choose}/>
      </Panel>
    </div>
  </>;
}

function Behaviour({rows,month,choose,scope=month}) {
  const {format,percent,hidden}=useMoney();
  const b=behaviour(rows,month,scope);
  const topSpend=b.top.reduce((n,m)=>n+m.spend,0);
  const rising=b.categories.filter(c=>c.rising);
  return <>
    <Panel title="Small purchases" icon="layers">
      <p>Each threshold includes smaller purchases. Shares use gross spend for the selected period.</p>
      {b.small.map(g=><RewardLink key={g.limit} title={"Up to ₹"+g.limit} rows={g.entries} className="gx-stat">
        <span>Up to ₹{g.limit}<small>{count(g.count)}</small></span>
        <span>{format(g.spend)}<small>{percent(g.spend,b.total)}</small></span>
      </RewardLink>)}
    </Panel>
    <Panel title="Merchant concentration" icon="Merchants">
      {b.top.length?<><Stats items={[["Top "+b.top.length+" share",percent(topSpend,b.total)],["Combined spend",format(topSpend)]]}/>
        <Bars items={b.top.map(g=>[g.name,g.spend,percent(g.spend,b.total)])} choose={choose}/>
        <p>Named merchants ranked against all spend in this period. Select one for its lifetime profile.</p>
      </>:<p>No merchants recorded.</p>}
    </Panel>
    <Panel title="Purchase frequency" icon="Habits">
      <PreviewList items={b.frequency}>{g=><RewardLink key={g.name} title={g.name} rows={g.entries} className="gx-stat">
        <span>{g.name}<small>{count(g.days,"active day")}</small></span>
        <span>{count(g.count,"purchase")}<small>{format(g.spend)}</small></span>
      </RewardLink>}</PreviewList>
    </Panel>
    <Panel title="Frequent purchases in a day" icon="Habits">
      {b.clusters.length?<PreviewList items={b.clusters}>{g=><RewardLink key={g.date} title={g.date} rows={g.entries} className="gx-stat">
        <span>{g.date}<small>{count(g.count,"purchase")}</small></span><b>{format(g.spend)}</b>
      </RewardLink>}</PreviewList>:<p>No days with three or more purchases in this period.</p>}
    </Panel>
    {scope===month && <><Panel title="Rising category spend" icon="Changes">
      <p>Spending rose each month across three consecutive months. Each comparison includes purchases through day {b.cutoff}.</p>
      {rising.length?rising.map(g=><RewardLink key={g.name} title={g.name} rows={g.entries.filter(r=>monthOf(r)>=b.observed.at(-3))} className="gx-stat">
        <span>{g.name}<small>{g.totals.slice(-3).map(format).join(" → ")}</small></span>
      </RewardLink>):<p>No sustained increases found for this period.</p>}
      <h4>Recurring payment increases</h4>
      {b.bills.length?b.bills.map(bill=><RewardLink key={bill.category+bill.name} rows={bill.history} title={bill.name} className="gx-stat">
        <span>{bill.name}<small>{format(bill.amount-bill.change)} → {format(bill.amount)}</small></span>
        <b>{hidden?"": "+"}{format(bill.change)}</b>
      </RewardLink>):<p>No increases detected in recurring payments this month.</p>}
    </Panel>
    <Panel title="Spending volatility" icon="Changes">
      {b.observed.length<3?<p>At least three months of recorded spending are needed.</p>:<>
        <p>Most variable first · {b.observed.length} recorded months ending {monthLabel(month)}, through day {b.cutoff}. Lower percentages mean steadier spending.</p>
        <PreviewList items={b.categories}>{g=><RewardLink key={g.name} title={g.name} rows={g.entries} className="gx-stat">
          <span>{g.name}<small>{format(Math.min(...g.totals))} – {format(Math.max(...g.totals))}</small></span>
          <b>{percent(g.variation,1)}</b>
        </RewardLink>}</PreviewList>
        <p>Monthly standard deviation divided by average spend. Months with other purchases but none in the category count as zero.</p>
      </>}
    </Panel></>}
  </>;
}

function AnnualHabits({rows,period,choose}) {
  const {format}=useMoney();
  const [start,end]=reportPeriod(period,rows.at(-1).date,rows[0].date);
  const current=rows.filter(r=>r.date.startsWith(period));
  const data=dailyStats(current,start,end);
  let streak=0,longest=0;
  for(const d of data.days) {
    streak=d.spend ? streak+1 : 0;
    longest=Math.max(longest,streak);
  }
  return <>
    <Hero label="Days without recorded spend" value={data.quiet+" of "+data.days.length}
      chart={<Ring part={data.quiet} total={data.days.length} caption="No spend"/>}>
      {start} – {end} · {count(current.length)}
    </Hero>
    <div className="si-grid">
      <Panel title="Spending habits" icon="Habits">
        <Stats items={[["Longest spending streak",count(longest,"day")],["Longest no-spend streak",count(data.longest,"day")],
          ["Weekday average",data.weekday===null?"—":format(data.weekday)],["Weekend average",data.weekend===null?"—":format(data.weekend)]]}/>
      </Panel>
      <Panel title="Spending by month" icon="Changes">
        <Bars items={breakdown(current.map(r=>({...r,month:monthOf(r)})),"month").sort((a,b)=>a.name.localeCompare(b.name)).map(g=>[monthLabel(g.name),g.spend,count(g.count)])}/>
      </Panel>
      <Behaviour rows={current} month={monthOf(current[0])} scope={period} choose={choose}/>
    </div>
  </>;
}

function Habits({rows,month,latest,choose}) {
  const {format,percent,hidden} = useMoney();
  const days = monthDays(month,latest);
  const h = habits(rows,month,days);
  const peak = h.weeks.reduce((a,b)=>a.amount>b.amount?a:b);
  const gap = h.weekends-h.weekdays;
  return <>
    <Hero label="Days without recorded spend" value={h.quiet+" of "+days} chart={<Ring part={h.quiet} total={days} caption="No spend"/>}>
      {count(h.count,"purchase")} · {(h.count/days).toFixed(1)} per day
    </Hero>
    <div className="si-grid">
      <Behaviour rows={rows} month={month} choose={choose}/>
      <Panel title="Spending habits" icon="Habits">
        <Stats items={[
          ["Longest spending streak",count(h.longestOn,"day")],["Longest no-spend streak",count(h.longestOff,"day")],
          ["Weekday average",h.weekdays===null?"—":format(h.weekdays)],["Weekend average",h.weekends===null?"—":format(h.weekends)],
          ["Purchases under ₹200",h.small.count],["Small purchase total",format(h.small.spend)],
        ]}/>
        {!hidden && h.weekdays>0 && h.weekends!==null && <p>Weekend spending per day was {gap===0?"the same as":percent(Math.abs(gap),h.weekdays)+(gap>0?" higher than":" lower than")} on weekdays.</p>}
      </Panel>
      <Panel title="Spending by week" icon="Changes">
        <Bars items={h.weeks.map(w=>["Days "+w.start+"–"+w.end,w.amount,w===peak && w.amount>0?"Highest spend":""])}/>
        <p>Includes days with no recorded purchases. The latest month ends on the last recorded date.</p>
      </Panel>
    </div>
  </>;
}

function Priorities({rows,month,months,openTransactions}) {
  const {format,percent,hidden} = useMoney();
  const [cut,setCut] = useState(10);
  const current = rows.filter(r => r.date.startsWith(month));
  const total = summarize(current).spend;
  const groups = split(current);
  const discretionary = current.filter(r=>classification(r)==="Discretionary");
  const flexible = summarize(discretionary).spend;
  const trend = (month.length===7 ? months.filter(m=>m<=month).slice(0,6) : months.filter(m=>m.startsWith(month))).map(m=>{
    const parts = split(rows.filter(r=>monthOf(r)===m));
    return [monthLabel(m),parts.find(g=>g.name==="Discretionary")?.spend || 0,
      "Essential "+format(parts.find(g=>g.name==="Essential")?.spend || 0)];
  });
  return <>
    <Hero label="Discretionary spend" value={format(flexible)} chart={<Ring part={flexible} total={total} caption="Of gross"/>}>
      {periodLabel(month)} · {format(total)} gross spend
    </Hero>
    <div className="si-grid">
      <Panel title="Spending split" icon="Priorities">
        <div className="si-priority-links">
          <Bars items={groups.map(g=>[g.name,g.spend,count(g.count)+" · "+percent(g.spend,total)])}
            choose={priority=>openTransactions({period:month,priority})}/>
        </div>
        <p>Categories are classified automatically by subcategory. Unrecognised subcategories remain unassigned.</p>
      </Panel>
      <Panel title="Potential savings" icon="Changes">
        <label className="si-field">Reduce discretionary spending by {cut}%
          <input type="range" min="0" max="100" step="5" value={cut} onChange={e=>setCut(Number(e.target.value))}/>
        </label>
        <Stats items={[["Potential savings",format(Math.round(flexible*cut/100))],["Adjusted gross spend",format(total-Math.round(flexible*cut/100))]]}/>
        <h4>Discretionary categories</h4>
        {discretionary.length ? <div className="si-priority-links">
          <Bars items={breakdown(discretionary,"category").map(g=>[g.name,g.spend])}
            choose={name=>openTransactions({period:month,priority:"Discretionary",category:[name]})}/>
        </div> : <p>No discretionary purchases in this period.</p>}
      </Panel>
      <Panel title="Discretionary trend" icon="Habits">
        <Bars items={trend}/>
        {!hidden && month.length===7 && <p>Up to six recorded months ending in {monthLabel(month)}.</p>}
      </Panel>
    </div>
  </>;
}

export default function SpendingInsights({rows,credits,months,go,initialMerchant,rememberMerchant,periods,rememberPeriods,preferred,openTransactions = filters=>go("Transactions",filters)}) {
  const [local,save]=useState({});
  const state=periods || local;
  const update=patch=>(rememberPeriods || save)({...state,...patch});
  const tab=state.tab || (initialMerchant?"Merchants":"Changes");
  const merchant=state.merchant || initialMerchant || "";
  if (!rows.length) return <p>No expenses to analyse yet.</p>;
  const month=state[tab] ?? (tab==="Merchants" ? "" : tab==="Priorities" ? preferred ?? months[0] : months[0]);
  const entries=rows.filter(r=>r.date.startsWith(month));
  function openMerchant(name) {
    update({merchant:name,tab:"Merchants",...(tab==="Merchants"?{}:{Merchants:""})});
    rememberMerchant?.(name);
    window.scrollTo(0,0);
  }
  return <div className="si">
    <div className="si-tabs" role="group" aria-label="Spending insights">
      {Object.keys(icons).map(name=><button key={name} aria-pressed={name===tab} onClick={()=>update({tab:name})}><Icon name={name}/>{name}</button>)}
    </div>
    <div className="si-filters">
      <PeriodPicker required={tab==="Changes"} value={month} change={v=>update({[tab]:v})} months={months}/>
    </div>
    {go&&tab==="Changes"&&<Pulse rows={rows} month={month} last={rows[0].date} go={go} openMerchant={openMerchant}/>}
    {go&&tab==="Changes"&&<Feed rows={rows} month={month} latest={rows[0].date} go={go}/>}
    {tab==="Changes" && <Changes credits={credits} rows={rows} latest={rows[0]} month={month} openMerchant={openMerchant}/>}
    {tab==="Merchants" && <Merchants compareOpen={!!state.compareOpen} toggleCompare={compareOpen=>update({compareOpen})} peers={state.peers} savePeers={peers=>update({peers})} key={month} period={month} go={go} rows={entries} selected={merchant} choose={openMerchant}/>}
    {tab==="Habits" && month.length!==7 && <AnnualHabits rows={rows} period={month} choose={openMerchant}/>}
    {tab==="Habits" && month.length===7 && <Habits choose={openMerchant} rows={rows} latest={rows[0]} month={month}/>}
    {tab==="Priorities" && <Priorities openTransactions={openTransactions} rows={rows} months={months} month={month}/>}
  </div>;
}
