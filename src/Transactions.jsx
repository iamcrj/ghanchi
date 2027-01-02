import ExpenseBatch, {BatchActions} from "./ExpenseBatch";
import {allowedAction,editableIds} from "./batchRequests.js";
import {MerchantMark,Credits} from "./modern/Inspect";
import {tapFeedback} from "./modern/feedback";
import ActivityFilters from "./ActivityFilters.jsx";
import {activityCredits,activityResults} from "./activityQuery.js";
import { createContext, useContext } from "react";
import { ArrowUpRight, CheckCircle2, Circle, CopyPlus, ListChecks, Plus } from "lucide-react";
import Selection from "./modern/Selection";
import MerchantLink from "./modern/MerchantLink";
import Amount from "./modern/Amount";
import { BackAmount, TransactionDetail, CashbackSummary } from "./TransactionReturns";
import RowSummary from "./modern/RowActions";
import {Choice, Swipe, Sheet} from "./modern/Controls"
import { useState } from "react";
import { summarize, transaction } from "./analytics.js";
import { monthLabel, subscriptionStatus } from "./reports.js";
import { useMoney, useSetting } from "./preferences.js";
import { grouped, labelOf, initial, lifestyle, opportunities, timeline, unusual } from "./explorer.js";
import TransactionIcon from "./TransactionIcon.jsx";
import "./Transactions.css";

const modes = {
  Activity:"M4 6h16M4 12h16M4 18h16",
  Alerts:"M2 12h5l3-9 4 18 3-9h5",
  Cashback:"M12 2q1 9 10 10-9 1-10 10-1-9-10-10 9-1 10-10Z",
  Lifestyle:"M12 21Q1 20 2 9q8 1 10 12Zm0 0Q23 20 22 9q-8 1-10 12ZM8 11l4-8 4 8",
  Timeline:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM12 7v5l4 2",
  Subscriptions:"m16 2 4 4-4 4M20 6H8a5 5 0 0 0-5 5m5 11-4-4 4-4M4 18h12a5 5 0 0 0 5-5",
};
const icons = {...modes,Search:"M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6",
  Filters:"M3 6h18M6 12h12M9 18h6",Down:"m6 9 6 6 6-6"};
const count = n => n + (n === 1 ? " transaction" : " transactions");
function Icon({name}) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]}/></svg>;
}

function Marked({text,query}){
  const i=text.toLowerCase().indexOf(query.toLowerCase())
  return !query||i<0?text:<>{text.slice(0,i)}<mark>{text.slice(i,i+query.length)}</mark>{text.slice(i+query.length)}</>
}
const SelectionContext=createContext(null);
function Ledger({rows,modern,similar,query,dates,compact,open}) {
  const selection=useContext(SelectionContext);
  const manager=selection?.manager;
  const totals=dates?new Map(grouped(rows,"date").map(g=>[g.name,g.spend])):null

  const [limit,setLimit] = useState(20);
  const [actions,reveal]=useState(null);
  const {format} = useMoney();
  const groups=dates?grouped(rows.slice(0,limit),"date"):[{name:"all",entries:rows.slice(0,limit)}]
  return <div className="tx-ledger">
    {groups.map(group=><div key={group.name}>
      {dates&&<div className="gc-date">{new Date(group.name).toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short",year:"numeric",timeZone:"UTC"})}<b>{format(totals.get(group.name))}</b></div>}
      {group.entries.map(row=>{
      const item = transaction(row);
      const selected=selection?.ids.has(row.txnId);
      const enabled=manager && !manager.blocked && !selection.enabled;
      const canEdit=enabled && manager.ids.has(row.txnId) && allowedAction(manager.configs,"edit");
      return <Swipe className="ux-swipe" key={row.txnId}
        left={canEdit?()=>{tapFeedback();manager.start("edit",[row])}:null}
        right={enabled?()=>{tapFeedback();reveal(row)}:null}>

        <details data-picked={selected||undefined}>
        <RowSummary previewRows={rows} row={row} open={open} onHold={selection?()=>{tapFeedback();selection.toggle(row)}:null}
          onSelect={selection?.enabled?()=>selection.toggle(row):null}
          aria-checked={selection?.enabled?selected:undefined} role={selection?.enabled?"checkbox":undefined}>

          {modern?<MerchantMark row={row}/>:<TransactionIcon row={row}/>}
          <span><strong><Marked text={row.merchant || row.description} query={query||""}/></strong><span>{!dates&&row.date+" · "}{row.subType || row.category} · {row.payment}</span></span>
          <span><Amount value={item.spend}/>{!compact&&<span><BackAmount item={item}/> · Net {format(item.cashNet)}</span>}</span>
          {selection?.enabled?(selected?<CheckCircle2/>:<Circle/>):<Icon name="Down"/>}
        </RowSummary>
        {!selection?.enabled && <><Credits item={item}/><TransactionDetail item={item}/>
          {modern&&<div className="gc-tools">
            {compact&&<span><BackAmount item={item}/></span>}
            <button onClick={()=>similar(row,false)}>Similar purchases</button>
            <MerchantLink row={row}/>
            <BatchActions manager={manager} rows={[row]}/>
            {row.merchant&&<button onClick={()=>similar(row,true)}>Merchant history</button>}
            {allowedAction(manager?.configs,"add") &&
              <button className="eb-duplicate" disabled={manager.blocked} onClick={()=>manager.start("add",[row])}>
                <CopyPlus size={16}/>Duplicate transaction
              </button>}
          </div>}
        </>}
      </details>
      {!selection?.enabled && <BatchActions quick manager={manager} rows={[row]}/>}
      </Swipe>;
    })}</div>)}
    {actions && manager && <Sheet title={actions.merchant||actions.description||"Transaction actions"} close={()=>reveal(null)}>
      <div className="ux-row-actions">
        <TransactionDetail item={transaction(actions)}/>
        <BatchActions rows={[actions]} manager={{...manager,start:(action,list)=>{reveal(null);manager.start(action,list)}}}/>
        {allowedAction(manager.configs,"add") &&
          <button className="ds-action" disabled={manager.blocked} onClick={()=>{manager.start("add",[actions]);reveal(null)}}>
            <CopyPlus size={16}/>Duplicate transaction
          </button>}
        <button className="ds-action" onClick={()=>{reveal(null);similar(actions,false)}}>Similar purchases</button>
      </div>
    </Sheet>}
    {limit < rows.length && <button className="tx-more" onClick={()=>setLimit(limit+20)}>Show more · {rows.length-limit} remaining</button>}
  </div>;
}

function Drill({title,note,value,entries,status,ledger}) {
  const [open,setOpen] = useState(false);
  const [year,selectYear]=useState("");
  const years=[...new Set(entries.map(r=>r.date.slice(0,4)))];
  const selected=entries.filter(r=>r.date.startsWith(year));
  const {format}=useMoney();
  return <details className="tx-drill" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary>
      <span>
        <strong>{title}{status && <em className="tx-status" data-status={status}>{status}</em>}</strong>
        <span>{note}</span>
      </span>
      <b>{value}</b><Icon name="Down"/>
    </summary>
    {open && status && years.length>1 && <div className="gc-line">
      <Choice compact label="Payment history" value={year} change={selectYear} options={[["","All time"],...years.map(y=>[y,y])]}/>
      <small>{count(selected.length)} · {format(summarize(selected).spend)}</small>
    </div>}
    {open && <Ledger key={year} rows={selected} {...ledger}/>}
  </details>;
}

function Insights({mode,entries,rows}) {
  const {format,percent} = useMoney();
  const [status,filterStatus]=useState("");
  const latest = rows[0].date;
  const months = timeline(entries,latest);
  if (mode==="Alerts") {
    const flagged = unusual(entries,rows);
    const spikes = months.filter(m=>m.previous?.spend && m.spend >= 1.25*m.previous.spend);
    return <>
      <p>Purchases at least three times the category median, using categories with five or more positive purchases in your full history.</p>
      {flagged.length ? <Ledger rows={flagged}/> : <p>No unusually large purchases found.</p>}
      <h3>Monthly spending spikes</h3>
      <p>At least 25% more than the previous calendar month in these results. Filters and partial months can affect comparisons.</p>
      {spikes.map(g=><Drill key={g.name} title={monthLabel(g.name)} entries={g.entries}
        note={format(g.previous.spend)+" → "+format(g.spend)} value={"+"+percent(g.spend-g.previous.spend,g.previous.spend)}/>)}
      {!spikes.length && <p>No spikes in consecutive months.</p>}
    </>;
  }
  if (mode==="Cashback") {
    const choices = opportunities(entries,rows);
    return <>
      <h3>Estimated additional cashback · {format(choices.reduce((n,g)=>n+g.extra,0))}</h3>
      <p>What if other purchases earned the highest historical rate for their subcategory? We compare cards with at least three purchases each across your history, excluding refunds. Known merchant bonuses are excluded. Estimates respect recorded purchase minimums and remaining statement limits.</p>
      {choices.map(g=><Drill key={g.name} title={g.name+" · "+g.leaders.map(l=>l.name).join(" or ")}
        note={percent(g.leaders[0].cashback,g.leaders[0].spend)+" historical rate · "+count(g.entries.length)}
        value={"+"+format(g.extra)} entries={g.entries}/>)}
      {!choices.length && <p>No higher historical rate found with enough matching activity.</p>}
    </>;
  }
  if (mode==="Lifestyle") {
    const totals = summarize(entries);
    return <>
      <p>Estimated from category labels. Essentials include groceries, rent, fuel, utilities and medical expenses. Dining, delivery, shopping and entertainment count as discretionary.</p>
      {["Essentials","Discretionary","Other","Food delivery","Shopping"].map((name,i)=>{
        const matches = entries.filter(r=>i<3 ? lifestyle(r)===name : i===3 ? /food delivery/i.test(r.subType) : /shopping/i.test(r.category+" "+r.subType));
        const group = summarize(matches);
        return <div key={name}>
          {i===3 && <h3>Purchase frequency</h3>}
          {matches.length ? <Drill title={name} entries={matches} note={count(group.count)+" · "+(i<3 ? percent(group.spend,totals.spend)+" of spend" : new Set(matches.map(r=>r.date)).size+" distinct days")} value={format(group.spend)}/> : <p>{name} · No purchases</p>}
        </div>;
      })}
    </>;
  }
  if (mode==="Timeline") {
    const peak = Math.max(...months.map(m=>m.spend));
    const best = Math.max(...months.map(m=>m.cashback));
    return <>
      <p>Monthly milestones for matching transactions. Expand any month to see its payments.</p>
      {months.map(g=><Drill key={g.name} title={monthLabel(g.name)}
        note={[g.partial && "Partial month",g.spend===peak && "Highest spend",best>0 && g.cashback===best && "Most cashback",count(g.count),format(g.cashback)+" cashback",g.previous?.spend && percent(g.spend-g.previous.spend,g.previous.spend)+" vs prior month"].filter(Boolean).join(" · ")}
        value={format(g.spend)} entries={g.entries}/>)}
    </>;
  }
  const isSubscription = r => /subscription|\bott\b|membership/i.test([r.category,r.subType,r.description].join(" "));
  const service = r => (r.merchant || r.description) + (r.owner ? " · "+r.owner : "");
  const history = rows.filter(isSubscription);
  const groups = grouped(entries.filter(isSubscription).map(row=>({...row,service:service(row)})),"service");
  const services=groups.map(g=>{
    const charges=history.filter(r=>service(r)===g.name).sort((a,b)=>b.date.localeCompare(a.date));
    return {g,bill:subscriptionStatus(charges,latest),increased:charges[0]?.amount>charges[1]?.amount};
  });
  const shown=services.filter(item=>!status || (status==="increase" ? item.increased : item.bill.status===status));
  return <>
    <p>Subscription status uses the full payment history.</p>
    <Choice label="Subscription status" value={status} change={filterStatus}
      options={[["","All subscriptions"],["Active","Active"],["Not active","Not active"],["Possible gap","Possible gap"],["increase","Payment increased"],["Irregular","Irregular"],["Limited history","Limited history"]]}/>
    {shown.map(({g,bill})=>{
      return <Drill key={g.name} title={g.name} status={bill.status}
        note={`Last paid ${bill.last ?? "—"} · Expected ${bill.due ?? "—"}`}
        entries={g.entries} value={format(g.spend)}/>;
    })}
    <details className="tx-status-help">
      <summary>How status is estimated <Icon name="Down"/></summary>
      <p>Three monthly charges around the same day establish a pattern. Active means the next expected date has not passed. One missed date suggests a possible gap. Two or more suggest the subscription is no longer active.</p>
      <p>Limited history means fewer than three paid months. Irregular means no recent monthly pattern was found. Only your provider can confirm cancellation.</p>
    </details>
    {!shown.length && <p>No subscription charges found in these results.</p>}
  </>;
}

export default function Transactions({rows,paidBack,defaultMonth,go,preset,compact,rememberActivity,recentActivity,recordActivity,configs,onSubmit,writeBlocked,writePending}) {
  const modern=!!go
  const [expanded,expand]=useState(!!preset?.priority || ["earned","issuer","bonus","unsplit"].includes(preset?.status))
  const [simple,changeDensity]=useSetting("simpleLedger",null)
  const concise=simple??compact
  function similar(r,merchant){
    apply({...initial,period:"",...(merchant?{merchant:[r.merchant]}:r.subType?{subType:[r.subType]}:{category:[r.category]})})
    window.scrollTo(0,0)
  }
  const [filters,setFilters] = useState(()=>{
    const f={...initial,...preset};
    // A full calendar year can arrive as two bounds from an Overview drill-down.
    if (!f.period && f.start?.endsWith("-01-01") && f.end===f.start.slice(0,4)+"-12-31")
      return {...f,period:f.start.slice(0,4),start:"",end:"",quick:"pick"};
    return f;
  });
  function apply(next) {
    setFilters(next)
    rememberActivity?.(next)
  }
  const [mode,setMode] = useState("Activity");
  const [selection,pick]=useState(null);
  const [batch,manage]=useState(null);
  const privateMode=useMoney().hidden;
  const manager={configs,ids:editableIds(rows),blocked:writeBlocked||writePending||privateMode,
    start:(action,initial)=>manage({action,initial})};
  const enabled=selection!==null;
  const selected=enabled?rows.filter(r=>selection.has(r.txnId)):[];
  function toggle(row) {
    pick(prev=>{
      const next=new Set(prev);
      if (next.has(row.txnId)) next.delete(row.txnId);
      else next.add(row.txnId);
      return next;
    });
  }
  const {format,percent} = useMoney();
  const context={automatic:modern && mode==="Activity",subscriptions:mode==="Subscriptions",defaultMonth};
  const result=activityResults(rows,filters,context);
  const {entries,error}=result;
  const credits=mode==="Activity" ? activityCredits(paidBack,filters,result,rows[0]?.date) : [];
  const groups = grouped(entries,filters.group);
  const total=summarize(entries,credits)
  function groupNet(group) {
    if (!credits.length || !["month","date","category","subType"].includes(filters.group)) return group.cashNet;
    const adjustments=credits.filter(r=>(filters.group==="month" ? r.date.slice(0,7) : labelOf(r,filters.group))===group.name);
    return summarize(group.entries,adjustments).cashNet;
  }
  const ledger={modern,similar,compact:concise,query:filters.query,
    open:modern ? params=>{apply({...initial,...params});window.scrollTo(0,0)} : null};
  return <div className="tx">
    <ActivityFilters {...{filters,apply,rows,context,result,paidBack,recentActivity,recordActivity}}/>
    {modern&&<button className="gc-line activity-net" data-formula="Net spend" aria-expanded={expanded} onClick={()=>expand(!expanded)}>{count(total.count)}<b>Net <Amount value={total.cashNet}/> {expanded?"−":"+"}</b></button>}
    {(!modern||expanded)&&<div className="tx-totals">
      {[["Gross spend",total.spend,count(total.count)],["Net spend",total.cashNet,total.paidBack?"After cashback, refunds and Paid Back":"After rewards and refunds"],
        ["Cashback",total.cashback,percent(total.cashback,total.spend)+" rate"],["Refunds",total.refunds,count(entries.filter(r=>r.refunds>0).length)]].map(([label,value,note])=>
          <div key={label} tabIndex={0} data-formula={label}><span>{label}</span><Amount value={value}/><span>{note}</span></div>)}
      {!!total.paidBack && <div className="tx-paid-back" data-formula="Paid Back">
        <button onClick={()=>go("Paid Back")}>Paid Back <ArrowUpRight/></button>
        <strong>{format(total.paidBack)}</strong>
        <span>{credits.length} {credits.length===1?"payment":"payments"}</span>
      </div>}
    </div>}
    {(!modern||expanded)&&<CashbackSummary total={total}/>}
    {!enabled && <div className="tx-modes">
      {Object.keys(modes).map(name=><button key={name} aria-pressed={mode===name} onClick={()=>setMode(name)}><Icon name={name}/>{name}</button>)}
    </div>}
    {batch && <ExpenseBatch {...batch} selected={selected} pick={pick} ids={manager.ids} rows={rows} configs={configs} onSubmit={onSubmit}
      blocked={writeBlocked || (writePending && batch.action!=="add")} close={()=>{manage(null);pick(null)}}/>}
    {enabled && !batch && <Selection manager={manager} rows={selected} toggle={toggle} clear={()=>pick(null)}/>}
    <SelectionContext.Provider value={modern && mode==="Activity"?{enabled,ids:selection||new Set(),toggle,manager}:null}>
    <div className="tx-panel" key={mode+JSON.stringify(filters)}>
      <div className="tx-heading">
        <h2><Icon name={mode}/>{{Activity:"Transactions",Alerts:"Spending alerts",Cashback:"Cashback optimizer",Timeline:"Financial timeline",Lifestyle:"Lifestyle analysis",Subscriptions:"Subscription tracker"}[mode]}</h2>
        {modern&&mode==="Activity"&&<div className="gx-actions">
          {!enabled && allowedAction(configs,"add") && <button className="eb-btn primary" disabled={writeBlocked || privateMode} onClick={()=>manager.start("add",[])}><Plus size={17}/>Add</button>}
          {!batch && <button className="gc-chip" onClick={()=>pick(enabled?null:new Set())}><ListChecks size={16}/>{enabled?"Done":"Select"}</button>}
          <button className="gc-chip" onClick={()=>changeDensity(!concise)}>{concise?"Show details":"Compact"}</button></div>}
      </div>
      {error ? <p role="alert">{error}</p> :
        !entries.length ? <div className="ux-empty"><p>{rows.length ? "No transactions match this selection." : "No transactions yet."}</p>
          {!!rows.length && <button className="ds-action" onClick={()=>apply({...initial,period:"",explicit:true})}>See all transactions</button>}
          {go && result.status==="earned" && <button className="ds-action" onClick={()=>go("Card assistant")}>Explore card rewards</button>}
        </div> :
        mode!=="Activity" ? <Insights mode={mode} rows={rows} entries={entries}/> :
        filters.group==="none" ? <Ledger {...ledger} rows={entries} dates={modern&&["old","new"].includes(filters.sort)}/> :
        groups.map(g=><Drill ledger={ledger} key={g.name} title={filters.group==="month"?monthLabel(g.name):g.name}
          note={count(g.count)+" · Net "+format(groupNet(g))} value={format(g.spend)} entries={g.entries}/>)}
    </div>
    </SelectionContext.Provider>
  </div>;
}
