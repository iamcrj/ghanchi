import RowSummary from "./modern/RowActions";
import {ledgerFilters} from "./modern/data";
import {SelectField} from "./modern/Controls"
import {Swipe} from "./modern/Controls"
import {recent} from "./modern/data"
import { useEffect, useRef, useState } from "react";
import { monthOf, summarize, transaction } from "./analytics.js";
import { monthLabel, paymentPatterns } from "./reports.js";
import { useMoney, useSetting } from "./preferences.js";
import { dimensions, grouped, initial, labelOf, lifestyle, matchingTransactions, opportunities, parseQuery, timeline, unusual } from "./explorer.js";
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
  Save:"M6 3h12v18l-6-4-6 4z",
  Filters:"M3 6h18M6 12h12M9 18h6",Down:"m6 9 6 6 6-6"};
const statusOptions = {all:"All payments",earned:"With cashback",none:"No cashback",refunds:"Refunded"};
const count = n => n + (n === 1 ? " transaction" : " transactions");
function Icon({name}) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={icons[name]}/></svg>;
}

function Pick({label,value,options,change}) {
  return <label className="tx-field">{label}
    <SelectField aria-label={label} value={value} onChange={e=>change(e.target.value)}>
      {Object.entries(options).map(([key,text])=><option key={key} value={key}>{text}</option>)}
    </SelectField>
  </label>;
}

function Multi({label,values,options,change}) {
  const [term,setTerm] = useState("");
  return <details className="tx-multi">
    <summary>{label} · {values.length || "All"}<Icon name="Down"/></summary>
    <div>
      <input type="search" placeholder={"Find "+label.toLowerCase()} aria-label={"Find "+label} value={term} onChange={e=>setTerm(e.target.value)}/>
      {values.length > 0 && <button onClick={()=>change([])}>Clear selection</button>}
      {options.filter(s=>s.toLowerCase().includes(term.toLowerCase())).map(s=>
        <label key={s}><input type="checkbox" checked={values.includes(s)}
          onChange={e=>change(e.target.checked ? [...values,s] : values.filter(x=>x!==s))}/>{s}</label>)}
    </div>
  </details>;
}

function Saved({filters,apply}) {
  const [views] = useSetting("views",[]);
  const [saved,save,failed] = useSetting("transactionFilters",[]);
  const [name,setName] = useState("");
  const duplicate = saved.some(item=>item.name===name.trim());
  return <details className="tx-save">
    <summary><Icon name="Save"/>Saved filters · {saved.length + views.length}<Icon name="Down"/></summary>
    {views.length>0 && <div className="tx-chips">{views.map((v,i)=>
      <button key={i} onClick={()=>apply({...initial,...ledgerFilters(v)})}>{Object.values(v).filter(Boolean).join(" · ")}</button>)}</div>}
    <form onSubmit={e=>{
      e.preventDefault();
      if (!duplicate && name.trim()) {
        save([...saved,{name:name.trim(),filters}]);
        setName("");
      }
    }}>
      <input maxLength={50} aria-label="Filter name" placeholder="Name these filters" value={name} onChange={e=>setName(e.target.value)}/>
      <button disabled={duplicate || !name.trim()}>Save filters</button>
    </form>
    <p>{failed ? "Unable to save to this browser." : duplicate ? "Choose a different name." : "Saved on this device, including the search text."}</p>
    <div className="tx-chips">{saved.map(item=><span key={item.name}>
      <button onClick={()=>apply({...initial,...item.filters})}>{item.name}</button>
      <button aria-label={"Delete "+item.name} onClick={()=>save(saved.filter(x=>x!==item))}>×</button>
    </span>)}</div>
  </details>;
}

function Filters({filters:f,apply,rows,defaultMonth,modern}) {
  const [open,setOpen] = useState(false);
  const panel = useRef(null);
  const [previous,undo] = useState(null);
  useEffect(() => {
    if (modern && !open) return;
    function dismissMenus(event) {
      const menus = panel.current.querySelectorAll(".tx-multi[open], .tx-save[open]");
      for (const menu of menus) {
        if (!menu.contains(event.target)) menu.open = false;
      }
    }
    document.addEventListener("click", dismissMenus, true);
    return () => document.removeEventListener("click", dismissMenus, true);
  }, [modern, open]);
  const update = patch=>apply({...f,...patch});
  const months = [...new Set(rows.map(monthOf))];
  const rules = parseQuery(f.query,rows[0]?.date);
  const period = rules.period ?? f.period ?? defaultMonth;
  const chips = Object.keys(dimensions).flatMap(k=>f[k].map(value=>
    <button key={k+value} onClick={()=>update({[k]:f[k].filter(x=>x!==value)})}>{value} ×</button>));
  return <div className="tx-panel" ref={panel}>
    <div className="tx-searchbar">
      <label><Icon name="Search"/><input type="search" aria-label="Search transactions" value={f.query}
        placeholder={modern?"Search":"Search transactions"} onChange={e=>update({query:e.target.value})}/></label>
      <button aria-expanded={open} onClick={()=>setOpen(!open)}><Icon name="Filters"/>Filters</button>
      <button onClick={()=>{undo(f);apply({...initial,period:""})}}>Reset</button>
      {previous && <button onClick={()=>{apply(previous);undo(null)}}>Undo reset</button>}
    </div>
    {(!modern||open)&&<><div className="tx-presets">
      <Saved filters={f} apply={apply}/>
    </div>
    <div className="tx-controls">
      <Pick label="Period" options={{"":"All time",...Object.fromEntries(months.map(m=>[m,monthLabel(m)])),...(rules.period ? {[rules.period]:monthLabel(rules.period)}:{})}}
        value={period} change={v=>update({period:v,start:"",end:"",query:f.query.replace(/\b(last|this|current) month\b/gi,"")})}/>
      <Pick label="Payment filter" options={statusOptions} value={rules.status || f.status}
        change={v=>update({status:v,query:f.query.replace(/\b(?:with )?(no cashback|zero cashback|cashback only|with cashback|refunds?|refunded)\b/gi,"")})}/>
      <Pick label="Sort by" options={{new:"Newest first",old:"Oldest first",spend:"Highest amount",low:"Lowest amount",cashback:"Cashback",rate:"Cashback rate",net:"Net spend"}} value={f.sort} change={sort=>update({sort})}/>
      <Pick label="Group by" options={{none:"No grouping",date:"Day",month:"Month",merchant:"Merchant",category:"Category",payment:"Payment source"}} value={f.group} change={group=>update({group})}/>
    </div>
    </>}
    {open && <div className="tx-advanced">
      <div className="tx-controls">
        {Object.entries({start:"From",end:"To",min:"Minimum ₹",max:"Maximum ₹"}).map(([key,label])=>{
          const isDate = key==="start" || key==="end";
          return <label className="tx-field" key={key}>{label}
            <input type={isDate ? "date":"number"} min={isDate ? undefined : "0"} step={isDate ? 1 : "0.01"}
              value={f[key]} onChange={e=>update({[key]:e.target.value,...(isDate ? {period:"",query:f.query.replace(/\b(last|this|current) month\b/gi,"")}:{})})}/>
          </label>;
        })}
      </div>
      <div className="tx-controls">{Object.entries(dimensions).map(([k,label])=>
        <Multi key={k} label={label} values={f[k]} options={[...new Set(rows.map(r=>labelOf(r,k)))].sort()} change={values=>update({[k]:values})}/>)}</div>
    </div>}
    <div className="tx-chips">
      {modern&&!open&&period&&<button onClick={()=>update({period:"",query:f.query.replace(/\b(last|this|current) month\b/gi,"")})}>{monthLabel(period)} ×</button>}
      {modern&&!open&&f.status!=="all"&&<button onClick={()=>update({status:"all"})}>{statusOptions[f.status]} ×</button>}
      {chips}
      {["start","end","min","max"].filter(k=>f[k]).map(k=><button key={k} onClick={()=>update({[k]:""})}>
        {{start:"From",end:"To",min:"Min ₹",max:"Max ₹"}[k]} {f[k]} ×</button>)}
    </div>
  </div>;
}

function Marked({text,query}){
  const i=text.toLowerCase().indexOf(query.toLowerCase())
  return !query||i<0?text:<>{text.slice(0,i)}<mark>{text.slice(i,i+query.length)}</mark>{text.slice(i+query.length)}</>
}
function Ledger({rows,modern,similar,query,dates,compact,open}) {
  const [copied,set]=useState("")
  async function copy(text){
    try {await navigator.clipboard.writeText(String(text));set("Copied")} catch {set("Copy unavailable")}
  }
  const totals=dates?new Map(grouped(rows,"date").map(g=>[g.name,g.spend])):null

  const [limit,setLimit] = useState(20);
  const {format,percent,hidden} = useMoney();
  const groups=dates?grouped(rows.slice(0,limit),"date"):[{name:"all",entries:rows.slice(0,limit)}]
  return <div className="tx-ledger">
    {groups.map(group=><div key={group.name}>
      {dates&&<div className="gc-date">{new Date(group.name).toLocaleDateString("en-IN",{weekday:"short",day:"numeric",month:"short",year:"numeric",timeZone:"UTC"})}<b>{format(totals.get(group.name))}</b></div>}
      {group.entries.map(row=>{
      const item = transaction(row);
      return <Swipe key={row.txnId} left={modern?()=>similar(row,false):null}>

        <details>
        <RowSummary row={row} open={open}>
          {modern&&row.merchant?<span className="gc-avatar">{row.merchant.slice(0,2).toUpperCase()}</span>:<TransactionIcon row={row}/>}
          <span><strong><Marked text={row.merchant || row.description} query={query||""}/></strong><span>{!dates&&row.date+" · "}{row.subType || row.category} · {row.payment}</span></span>
          <span><strong>{format(item.spend)}</strong>{!compact&&<span>{format(item.cashback)} back ({percent(item.cashback,item.spend)}) · Net {format(item.cashNet)}</span>}</span>
          <Icon name="Down"/>
        </RowSummary>
        <div className="tx-detail">
          <div>Category<strong>{row.category} · {row.subType || "Unspecified"}</strong></div>
          <div>Notes<strong>{row.notes || row.description}</strong></div>
          <div>Payment<strong>{row.payment}</strong></div>
          <div>Refunds<strong>{format(item.refunds)}</strong></div>
        </div>
          {modern&&<div className="gc-tools">
            {compact&&<span>{format(item.cashback)} back ({percent(item.cashback,item.spend)}) · Net {format(item.cashNet)}</span>}
            <button onClick={()=>similar(row,false)}>Similar purchases</button>
            {row.merchant&&<button onClick={()=>similar(row,true)}>Merchant history</button>}
            {!hidden&&<button onClick={()=>copy(row.amount)}>Copy amount</button>}
            <button onClick={()=>copy(row.notes||row.description)}>Copy notes</button><small role="status">{copied}</small>
          </div>}
      </details></Swipe>;
    })}</div>)}
    {limit < rows.length && <button className="tx-more" onClick={()=>setLimit(limit+20)}>Show more · {rows.length-limit} remaining</button>}
  </div>;
}

function Drill({title,note,value,entries}) {
  const [open,setOpen] = useState(false);
  return <details className="tx-drill" onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary><span><strong>{title}</strong><span>{note}</span></span><b>{value}</b><Icon name="Down"/></summary>
    {open && <Ledger rows={entries}/>}
  </details>;
}

function Insights({mode,entries,rows}) {
  const {format,percent} = useMoney();
  const [reviews,saveReviews,failed] = useSetting("subscriptionReviews",[]);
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
      <p>What if other purchases earned the highest historical rate for their subcategory? We compare cards with at least three purchases each across your history, excluding refunds. Offers, caps and eligibility may differ.</p>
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
        note={[g.partial && "Partial month",g.spend===peak && "Highest spend",best>0 && g.cashback===best && "Most cashback",count(g.count),format(g.cashback)+" back",g.previous?.spend && percent(g.spend-g.previous.spend,g.previous.spend)+" vs prior month"].filter(Boolean).join(" · ")}
        value={format(g.spend)} entries={g.entries}/>)}
    </>;
  }
  const {active,review} = paymentPatterns(rows,latest);
  const subscriptions = entries.filter(r=>/subscription|\bott\b|membership/i.test([r.category,r.subType,r.description].join(" ")));
  const groups = grouped(subscriptions.map(row=>({...row,service:row.merchant || row.description})),"service");
  return <>
    <p>Review subscription charges against services you still use. Payments alone can’t show usage. Your review status stays on this device.</p>
    {failed && <p>Could not save the review status.</p>}
    {groups.map(g=>{
      const matches = bill=>bill.history.some(r=>g.entries.some(e=>e.txnId===r.txnId));
      const bill = active.find(matches);
      const state = bill ? "Expected "+bill.due : review.some(matches) ? "Gap detected" : "No confirmed schedule";
      const status = reviews.find(r=>r.name===g.name)?.status || "Review";
      return <div className="tx-service" key={g.name}>
        <Drill title={g.name} note={state+" · "+count(g.count)} entries={g.entries} value={format(g.spend)}/>
        <Pick label="Usage" value={status} options={{Review:"To review",Using:"Still using",Unused:"Possibly unused",Cancelled:"Cancelled"}}
          change={status=>saveReviews([...reviews.filter(r=>r.name!==g.name),{name:g.name,status}])}/>
      </div>;
    })}
    {!groups.length && <p>No subscription charges found in these results.</p>}
  </>;
}

export default function Transactions({rows,defaultMonth,go,preset,compact,rememberActivity}) {
  const modern=!!go
  const [expanded,expand]=useState(false)
  const [simple,changeDensity]=useSetting("simpleLedger",null)
  const concise=simple??compact
  function similar(r,merchant){
    apply({...initial,period:"",...(merchant?{merchant:[r.merchant]}:r.subType?{subType:[r.subType]}:{category:[r.category]})})
    window.scrollTo(0,0)
  }
  const [filters,setFilters] = useState({...initial,...preset});
  function apply(next) {
    setFilters(next)
    rememberActivity?.(next)
  }
  const [mode,setMode] = useState("Activity");
  const {format,percent} = useMoney();
  const entries = matchingTransactions(rows,filters,defaultMonth);
  const periodError = filters.start && filters.end && filters.start>filters.end;
  const invalid = periodError || Number(filters.min)<0 || Number(filters.max)<0 || (filters.max!=="" && Number(filters.min)>Number(filters.max));
  const limited=modern&&mode==="Activity"&&!(filters.period??defaultMonth)&&!filters.query&&!filters.start&&!filters.end&&!filters.min&&!filters.max&&filters.status==="all"&&!Object.keys(dimensions).some(k=>filters[k].length)
  const visible=limited?recent(entries,rows[0]?.date):entries
  const groups = grouped(visible,filters.group);
  const total=summarize(visible)
  return <div className="tx">
    <Filters filters={filters} apply={apply} rows={rows} defaultMonth={defaultMonth} modern={modern}/>
    {modern&&<button className="gc-line" aria-expanded={expanded} onClick={()=>expand(!expanded)}>{limited?"Latest 30 days · ":""}{count(total.count)}<b>Net {format(total.cashNet)} {expanded?"−":"+"}</b></button>}
    {(!modern||expanded)&&<div className="tx-totals">
      {[["Gross spend",total.spend,count(total.count)],["Net spend",total.cashNet,"After rewards and refunds"],
        ["Cashback",total.cashback,percent(total.cashback,total.spend)+" rate"],["Refunds",total.refunds,count(visible.filter(r=>r.refunds>0).length)]].map(([label,value,note])=>
          <div key={label}><span>{label}</span><strong>{format(value)}</strong><span>{note}</span></div>)}
    </div>}
    <div className="tx-modes">
      {Object.keys(modes).map(name=><button key={name} aria-pressed={mode===name} onClick={()=>setMode(name)}><Icon name={name}/>{name}</button>)}
    </div>
    <div className="tx-panel" key={mode+JSON.stringify(filters)}>
      <div className="tx-heading">
        <h2><Icon name={mode}/>{{Activity:"Transactions",Alerts:"Spending alerts",Cashback:"Cashback optimizer",Timeline:"Financial timeline",Lifestyle:"Lifestyle analysis",Subscriptions:"Subscription tracker"}[mode]}</h2>
        {modern&&mode==="Activity"&&<button className="gc-chip" onClick={()=>changeDensity(!concise)}>{concise?"Show details":"Compact"}</button>}
      </div>
      {invalid ? <p role="alert">{periodError ? "The start date must be on or before the end date." : "Enter a valid nonnegative amount range."}</p> :
        !entries.length ? <p>No transactions match. Try resetting your filters.</p> :
        mode!=="Activity" ? <Insights mode={mode} rows={rows} entries={entries}/> :
        filters.group==="none" ? <Ledger open={modern ? params=>{apply({...initial,...params});window.scrollTo(0,0)} : null} rows={visible} modern={modern} similar={similar} query={filters.query} dates={modern&&["old","new"].includes(filters.sort)} compact={concise}/> :
        groups.map(g=><Drill key={g.name} title={filters.group==="month"?monthLabel(g.name):g.name}
          note={count(g.count)+" · Net "+format(g.cashNet)} value={format(g.spend)} entries={g.entries}/>)}
    </div>
  </div>;
}
