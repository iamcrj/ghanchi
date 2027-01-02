import {useState} from "react";
import {ArrowUpRight, CalendarClock, CreditCard, Store, Telescope, TrendingUp, Coins, ScanSearch, ChevronLeft, ChevronRight} from "lucide-react";
import {monthLabel} from "../reports";
import {summarize} from "../analytics";
import {opportunities} from "../explorer";
import {useMoney} from "../preferences";
import PreviewList from "../PreviewList";
import {Choice, Swipe} from "./Controls";
import PeriodPicker from "./PeriodPicker";
import {monthReport} from "./monthReport";

function List({title,icon:Icon,items,open,empty}) {
  return <section className="gc-box discover">
    <h2><Icon/>{title}</h2>
    {!items.length && <small>{empty}</small>}
    <PreviewList items={items}>{([name,note,value,target],i)=>
      <button className="mr-line" key={i} onClick={()=>open(target)}>
        <span>{name}<small>{note}</small></span><b>{value}</b><ArrowUpRight size={15}/>
      </button>}</PreviewList>
  </section>;
}

function Report({rows,month,credits,go}) {
  const {format,percent,hidden}=useMoney();
  const [limit,set]=useState(200);
  const r=monthReport(rows,credits,month);
  const {total,now,before,previous,entries}=r;
  const small=summarize(entries.filter(x=>x.amount>0 && x.amount<limit));
  const delta=now.cashNet-before.cashNet;
  const change=(a,b)=>a===b?"unchanged":(b>0?percent(Math.abs(a-b),b):format(Math.abs(a-b)))+(a>b?" higher":" lower");
  const open=extra=>go("Transactions",{period:month,...extra});
  const gaps=hidden?[]:opportunities(entries,r.history);
  const bills=r.bills.filter(b=>b.due.startsWith(month)||b.history[0].date.startsWith(month));
  const levers=[r.changes.find(([,n])=>n>0),r.changes.slice().reverse().find(([,n])=>n<0)].filter(Boolean);
  return <>
    <section className="mr-hero">
      <span>{monthLabel(month)} · Net spend</span>
      <strong tabIndex={0} data-formula="Net spend">{format(total.cashNet)}</strong>
      <small>{r.start} – {r.end} · {total.count} transactions</small>
      {r.comparable && !hidden && <p>Compared with {monthLabel(previous)}, net spend was {change(now.cashNet,before.cashNet)}{delta!==0 && " ("+format(Math.abs(delta))+")"}. Gross spend was {change(now.spend,before.spend)}. Cashback was {change(now.cashback,before.cashback)}.</p>}
      <div>{[["Gross spend",total.spend,{}],["Cashback",total.cashback,{status:"earned"}],["Refunds",total.refunds,{status:"refunds"}],...(total.paidBack?[["Paid Back",total.paidBack,null]]:[])].map(([name,value,extra])=>
        <button data-formula={name} key={name} onClick={()=>extra?open(extra):go("Paid Back")}>{name}<b>{format(value)}</b></button>)}</div>
    </section>
    <div className="mr-grid">
      <section className="gc-box discover">
        <h2><TrendingUp/>Spending pace</h2>
        {r.comparable ? <>
          <small>Compared with {monthLabel(previous)} through {r.ranges[1][1]}. Largest changes in gross spend by category</small>
          {levers.map(([name,value])=><button key={name} className="mr-line" onClick={()=>go("Compare",{anchor:month,ranges:r.ranges,filters:{category:name}})}>
            <span>{name}</span><b>{!hidden && value>0?" +":""}{format(value)}</b><ArrowUpRight size={15}/></button>)}
          <button className="ds-action" onClick={()=>go("Compare",{anchor:month,ranges:r.ranges,metric:"cashNet"})}>Compare periods <ArrowUpRight/></button>
        </>:<small>Another month of activity is needed to compare spending.</small>}
        <div className="ds-tile"><small>No-spend days · {r.days.quiet} this month</small>Longest streak · {r.days.longest} days</div>
        <small>Personal record through {r.end} · {r.record} consecutive days without recorded spending.</small>
      </section>
      <section className="gc-box discover">
        <h2><Telescope/>Outlook</h2>
        {r.forecast!==null?<><div className="ds-tile"><small>Estimated month-end gross</small>{format(r.forecast)}</div>
          <small>Recorded {format(total.spend)} + {format(r.due)} expected bills + {format(r.forecast-total.spend-r.due)} typical remaining purchases. Based on the last {r.tailMonths} recorded months, excluding detected bills.</small></>:<small>{r.end===rows[0].date?"Forecasts need an incomplete month and at least two earlier months of history.":"This month has ended."}</small>}
        <h3>Lifestyle inflation</h3>
        {r.lifestyle && !hidden ? <><b>Discretionary spending was {change(...r.lifestyle)}.</b>
          <small>{format(r.lifestyle[0])} per month over the previous three months versus {format(r.lifestyle[1])} over the three before that. This measures spending, not price changes.</small></>:<small>{hidden?"Amounts hidden":"Needs six consecutive earlier months."}</small>}
        <button className="ds-action" onClick={()=>go("Insights",{tab:"Priorities",month})}>Explore priorities <ArrowUpRight/></button>
      </section>
      <section className="gc-box discover">
        <h2><Coins/>Small purchases</h2>
        <Choice label="Purchase size" value={limit} change={set} options={[100,200,500].map(n=>[n,"Under ₹"+n])}/>
        <button className="ds-action" disabled={!small.count} onClick={()=>open({min:"0.01",max:String(limit-0.01)})}>{format(small.spend)} · {small.count} purchases <ArrowUpRight/></button>
        <small>{percent(small.spend,total.spend)} of gross spend</small>
        {!hidden && <><h3>Potential extra cashback</h3><b>{format(gaps.reduce((sum,g)=>sum+g.extra,0))}</b>
          <small>Based on other payment sources with at least three purchases and recorded cycle limits. Actual offers may differ.</small>
          {gaps.slice(0,3).map(g=><button key={g.name} className="mr-line" onClick={()=>open({gapIds:g.entries.map(x=>x.txnId)})}><span>{g.name}<small>{g.leaders[0].name}</small></span><b>{format(g.extra)}</b><ArrowUpRight size={15}/></button>)}</>}
      </section>
      <List title="Recurring payments" icon={CalendarClock} open={()=>go("Recurring")} empty="No monthly patterns detected." items={bills.map(b=>[b.name,b.due.startsWith(month)?"Expected "+b.due:"Paid "+b.history[0].date,format(b.amount)])}/>
      <List title="Top merchants" icon={Store} open={merchant=>go("Insights",{merchant,month})} empty="No merchant names recorded." items={r.merchants.map(g=>[g.name,g.count+" transactions",format(g.spend),g.name])}/>
      <List title="Payment performance" icon={CreditCard} open={payment=>open({payment:[payment]})} empty="No payments." items={r.sources.map(g=>[g.name,format(g.spend)+" spent · "+percent(g.cashback,g.spend)+" total cashback rate",format(g.cashback),g.name])}/>
      <List title="Unusual purchases" icon={ScanSearch} open={open} empty={hidden?"Amounts hidden":"No purchases at least three times the merchant median with five earlier purchases."} items={hidden?[]:r.alerts.map(({row,typical,spend})=>[row.merchant,row.date+" · Median "+format(typical),format(spend),{merchant:[row.merchant],start:row.date,end:row.date,min:String(spend/100),max:String(spend/100)}])}/>
    </div>
  </>;
}

export default function MonthlyReport({rows,credits,months,selected,choose,go}) {
  const month=months.includes(selected)?selected:months[0];
  if(!month) return <p>No transactions yet.</p>;
  const i=months.indexOf(month);
  const move=n=>{if(months[i+n]) choose(months[i+n])};
  return <div className="mr-page">
    <div className="mr-nav">
      <button className="gc-icon" aria-label="Previous month" disabled={!months[i+1]} onClick={()=>move(1)}><ChevronLeft/></button>
      <PeriodPicker required months={months} value={month} change={choose}/>
      <button className="gc-icon" aria-label="Next month" disabled={!i} onClick={()=>move(-1)}><ChevronRight/></button>
    </div>
    <Swipe className="mr-body" left={()=>move(-1)} right={()=>move(1)}>
      <Report key={month} {...{rows,credits,month,go}}/>
    </Swipe>
  </div>;
}
