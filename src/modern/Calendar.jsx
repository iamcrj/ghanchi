import AnnualHeatmap from "./AnnualHeatmap";
import PeriodPicker from "./PeriodPicker";
import { useState } from "react";
import { CalendarRange, CalendarDays, ChevronLeft, ChevronRight, History, ArrowUpRight, Trophy, Store, CreditCard, Flag } from "lucide-react";
import { useMoney } from "../preferences";
import { shiftMonth } from "../reports";
import { cardDirectory } from "../cardDetails";
import { monthGrid, timeline, indiaDate } from "./discovery";
import { Choice, Sheet, Swipe } from "./Controls";
import TransactionIcon from "../TransactionIcon";
import { reportRows, transaction } from "../analytics";

const metrics={spend:"Gross",cashNet:"Net",cashback:"Cashback"};
const icons={Records:Trophy,Merchants:Store,Sources:CreditCard,Milestones:Flag};
const compact=new Intl.NumberFormat("en-IN",{notation:"compact",maximumFractionDigits:1});

function HistoryList({rows,go}) {
  const [kind,set]=useState("");
  const [limit,more]=useState(10);
  const {format,hidden}=useMoney();
  const events=timeline(rows).filter(e=>(!kind||e.kind===kind) && (!hidden||["Sources","Merchants"].includes(e.kind)));
  return <section className="gc-box discover">
    <h2><History/>Financial timeline</h2>
    <Choice label="Events" value={kind} options={[["","All events"],...Object.keys(icons).map(k=>[k,k])]} change={v=>{set(v);more(10)}}/>
    <small>First appearances and records in your available history. Partial months are included.</small>
    {events.slice(0,limit).map(({kind,date,title,value,filter},i)=>{
      const Icon=icons[kind];
      return <button key={i} className="ds-row" onClick={()=>go("Transactions",filter?.period||filter?.end?{period:"",...filter}:{period:"",start:date,end:date,...filter})}>
        <Icon/><span><small>{date}</small>{title}<b>{format(value)}</b></span><ChevronRight/>
      </button>;
    })}
    {!events.length && <small>No visible events for this filter.</small>}
    {limit<events.length && <button className="ds-action" onClick={()=>more(limit+20)}>Show more</button>}
  </section>;
}

export function MonthMap({rows,paidBack,first,last,initial,cards,go,merchant,remember,bounded=false}) {
  const [month,choose]=useState(initial);
  function set(value){choose(value);remember?.(value)}
  const [selected,select]=useState("");
  const [metric,measure]=useState("spend");
  const {format,hidden}=useMoney();
  const grid=monthGrid(reportRows(rows,paidBack),month,first,last,cards);
  const max=Math.max(1,...grid.days.map(d=>Math.abs(d[metric]||0)));
  const start=first.slice(0,7), end=merchant||bounded?last.slice(0,7):[last.slice(0,7),shiftMonth(indiaDate().slice(0,7),1)].sort().at(-1);
  const months=[];
  for(let m=end;m>=start;m=shiftMonth(m,-1)) months.push(m);
  const move=n=>{const next=shiftMonth(month,n); if(next>=start&&next<=end)set(next)};
  const day=grid.days.find(d=>d.date===selected);
  const matches=rows.filter(r=>r.date===selected);
  const jump=date=>go("Transactions",{period:"",start:date,end:date,...(merchant?{merchant:[merchant]}:{})});
  return <section className="gc-box discover ds-calendar">
    <h2><CalendarDays/>{merchant?"Purchase calendar":"Spending calendar"}</h2>
    {(!bounded || start!==end) && <div className="ds-month">
      <button aria-label="Previous month" disabled={month<=start} onClick={()=>move(-1)}><ChevronLeft/></button>
      <PeriodPicker required label="Calendar month" value={month} months={months} change={set}/>
      <button aria-label="Next month" disabled={month>=end} onClick={()=>move(1)}><ChevronRight/></button>
    </div>}
    <div className="ds-switch">{Object.entries(metrics).map(([k,v])=><button key={k} aria-pressed={metric===k} onClick={()=>measure(k)}>{v}</button>)}</div>
    <button className="ds-stat" disabled={!grid.count}
      onClick={()=>go("Transactions",{period:month,...(merchant?{merchant:[merchant]}:{}),status:metric==="cashback"?"earned":"all"})}>
      <span>{metrics[metric]} · {grid.count} {grid.count===1?"transaction":"transactions"}</span>
      <strong>{format(grid[metric])}</strong><ArrowUpRight/>
    </button>
    <Swipe className="ds-days" left={()=>move(1)} right={()=>move(-1)}>
      {["Mo","Tu","We","Th","Fr","Sa","Su"].map(d=><small key={d}>{d}</small>)}
      {grid.days.map((d,i)=>{
        const v=d[metric]||0;
        const level=hidden||!v?0:Math.ceil(4*Math.sqrt(Math.abs(v)/max));
        return <button key={i} style={{gridColumnStart:i===0?grid.offset+1:undefined,"--delay":(i%7)*18+"ms"}}
          data-heat={level} disabled={!d.covered&&!d.cards.length&&!d.paidBack}
          aria-label={d.date+" · "+format(v)+(d.cards.length?" · Statements "+d.cards.join(", "):"")}
          onClick={()=>select(d.date)}>{i+1}
          {!!d.cards.length && <i/>}
          {!!v && !hidden && <span>{compact.format(v/100)}</span>}
        </button>;
      })}
    </Swipe>
    <small>{!hidden && "Darker cells show larger amounts in ₹. "}{cards && "Gold dots mark statement closing days."}</small>
    {grid.streak && !merchant && <div className="ds-kpis">
      <span>No-spend days<b>{grid.streak.quiet}</b></span><span>Longest streak<b>{grid.streak.longest} {grid.streak.longest===1?"day":"days"}</b></span>
    </div>}
    {!merchant && <small>Counts cover {first} through {last}. Days without recorded spend count as no-spend days.</small>}
    {day && <Sheet title={selected} close={()=>select("")}>
      <div className="discover">
        {!!day.paidBack && <div className="ds-tile">Paid Back · {format(day.paidBack)}</div>}
        {day.cards.map(name=><div className="ds-tile" key={name}>{name} · Statement closes</div>)}
        {(!!day.count || !!day.paidBack) && <div className="ds-kpis">{Object.entries(metrics).map(([k,v])=><span key={k}>{v}<b>{format(day[k])}</b></span>)}</div>}
        {matches.slice(0,6).map((r,i)=><div key={i} className="ds-row"><TransactionIcon row={r}/><span>{r.merchant||r.description}<small>{r.payment}</small></span><b>{format(transaction(r).spend)}</b></div>)}
        {matches.length?<button className="ds-action" onClick={()=>jump(selected)}>View transactions <ArrowUpRight/></button>:<small>No recorded transactions</small>}
      </div>
    </Sheet>}
  </section>;
}

export default function Calendar({rows,paidBack,cardDetails,go,initial,remember}) {
  const {mode="Calendar",month,heatmap}=initial || {};
  if(!rows.length) return <p>No transactions yet.</p>;
  const save=patch=>remember({...initial,...patch});
  return <>
    <div className="ds-switch hm-tabs">{[["Calendar",CalendarDays],["Heatmap",CalendarRange],["Timeline",History]].map(([name,Icon])=>
      <button key={name} aria-pressed={mode===name} onClick={()=>save({mode:name})}><Icon/>{name}</button>)}</div>
    {mode==="Timeline"?<HistoryList {...{rows,go}}/>:mode==="Heatmap"?
      <AnnualHeatmap rows={rows} go={go} initial={heatmap} remember={heatmap=>save({heatmap})}/>:
      <MonthMap paidBack={paidBack} remember={month=>save({month})} rows={rows} first={rows.at(-1).date} last={rows[0].date}
        initial={month||rows[0].date.slice(0,7)} cards={cardDirectory(cardDetails)} go={go}/>}
  </>;
}
