import Pulse from "./modern/Pulse"
import {MonthMap} from "./modern/Calendar"
import {gapDays,indiaDate} from "./modern/discovery"
import {Choice} from "./modern/Controls"
import {Modern} from "./modern/context"
import {Feed} from "./modern/Extras"
import { useContext, useRef, useState } from "react";
import { breakdown, monthOf, summarize, transaction } from "./analytics.js";
import { monthLabel } from "./reports.js";
import { useMoney, useSetting } from "./preferences.js";
import { classKey, classification, comparison, habits, merchantProfile, monthDays, split, tripKey } from "./spendingInsights.js";
import PreviewList from "./PreviewList.jsx";
import "./SpendingInsights.css";

const icons = {
  Changes:"M3 17l6-6 4 4 8-10M14 5h7v7",
  Merchants:"M4 11v10h16V11M2 9l3-6h14l3 6q-2 5-7 1-3 4-6 0-5 4-7-1ZM10 21v-6h4v6",
  Habits:"M4 5h16v16H4zM4 10h16M8 3v4m8-4v4M8 15l3 3 5-5",
  Priorities:"M10 3a9 9 0 1 0 11 11H10zM14 2v8h8a9 9 0 0 0-8-8Z",
  Trips:"M3 7h18v13H3zM9 7V3h6v4M7 7v13m10-13v13",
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
  return <PreviewList items={items}>{([name,value,note],i) =>
    <div className="si-bar" key={i} data-direction={!hidden && signed && value ? value<0?"down":"up":undefined}>
      <div>{choose ? <button onClick={() => choose(name)}>{name}<Icon name="next"/></button> : <span>{name}</span>}
        <b>{!hidden && signed && value>0 ? "+" : ""}{format(value)}</b></div>
      {!hidden && <div className="si-track"><i className={value<0 ? "si-negative" : ""} style={{width:Math.abs(value)/max*100+"%"}}/></div>}
      {note && <small>{note}</small>}
    </div>
  }</PreviewList>;
}
const unique = list => [...new Set(list)].sort();
const count = (n,unit="transaction") => n+" "+unit+(n===1?"":"s");
const signed = (n,format) => (n>0 ? "+" : "") + format(n);
const average = totals => totals.count ? Math.round(totals.spend/totals.count) : 0;

function Changes({rows,month,latest,openMerchant}) {
  const [choice,setChoice] = useState("");
  const categories = unique(rows.map(r=>r.category));
  const category = categories.includes(choice) ? choice : "";
  const {format,hidden} = useMoney();
  const {previous,days,now,then,effects,groups,newcomers,singles,recurring} = comparison(rows,month,latest,category);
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

function Merchants({rows,selected,choose,go}) {
  const {format,percent} = useMoney();
  const [metric,setMetric] = useState("spend");
  const merchants = breakdown(rows.filter(r=>r.merchant),"merchant").map(g=>g.name);
  if (!merchants.length) return <p>No merchant names recorded yet.</p>;
  const name = merchants.includes(selected) ? selected : merchants[0];
  const g = merchantProfile(rows,name);
  const best = g.best;
  return <>
    <Pick label="Merchant" options={merchants.slice().sort()} value={name} change={choose}/>
    <Hero label={name+" · Lifetime spend"} value={format(g.spend)}
      chart={<ProfileChart title="Recent spending" items={g.monthly.slice(0,3).reverse().map(m=>[monthLabel(m.name),m.spend])}/>}>
      {count(g.count)} · Last purchase {g.last}
    </Hero>
    <div className="si-grid" key={name}>
      <Panel title="Purchase history" icon="Merchants">
        <Stats items={[
          ["Net spend",format(g.cashNet)],["Cashback",format(g.cashback)],["Average purchase",format(average(g))],
          ["Transactions / month",(g.count/g.months).toFixed(1)],["Average gap",g.gap === null ? "—" : g.gap.toFixed(1)+" days"],
          ["Most used source",g.source.name],
          ["Days since purchase",Math.max(0,gapDays(indiaDate(),g.last))],
        ]}/>
        {go && <button className="ds-action" onClick={()=>go("Transactions",{period:"",merchant:[name]})}>View {count(g.count)}</button>}
        <h4>Highest recorded cashback rate</h4>
        <p>{best ? best.name+" · "+percent(best.cashback,best.spend)+" across "+count(best.count,"non-refunded purchase") : "No eligible cashback recorded."}</p>
      </Panel>
      <Panel title="Monthly trend" icon="Changes">
        <Pick label="Measure" value={metric} change={setMetric} options={[["spend","Gross spend"],["average","Average purchase"],["count","Transaction count"]]}/>
        {metric==="count" ? <PreviewList items={g.monthly}>{m=><div className="si-line" key={m.name}>{monthLabel(m.name)}<b>{m.count}</b></div>}</PreviewList> :
          <Bars items={g.monthly.map(m=>[monthLabel(m.name),metric==="average" ? average(m) : m.spend,count(m.count)])}/>}
      </Panel>
      {go && <MonthMap key={name} rows={g.purchases} first={rows.at(-1).date} last={rows[0].date} initial={g.last.slice(0,7)} merchant={name} go={go}/>}
      <Panel title={"Merchant comparison · "+g.category} icon="Merchants">
        <p>Lifetime spending in this merchant’s largest category. Select a merchant to see its profile.</p>
        <Bars items={g.peers.map(p=>[p.name,p.spend,count(p.count)])} choose={choose}/>
      </Panel>
    </div>
  </>;
}

function Habits({rows,month,latest}) {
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

function Priorities({rows,month,months}) {
  const {format,percent,hidden} = useMoney();
  const [choices,save,failed] = useSetting("insights:classes",{});
  const [cut,setCut] = useState(10);
  const current = rows.filter(r => monthOf(r)===month);
  const total = summarize(current).spend;
  const groups = split(current,choices);
  const discretionary = current.filter(r=>classification(r,choices)==="Discretionary");
  const flexible = summarize(discretionary).spend;
  const labels = [...new Map(rows.map(r=>[classKey(r),r])).values()].sort((a,b)=>classKey(a).localeCompare(classKey(b)));
  const trend = months.filter(m=>m<=month).slice(0,6).map(m=>{
    const parts = split(rows.filter(r=>monthOf(r)===m),choices);
    return [monthLabel(m),parts.find(g=>g.name==="Discretionary")?.spend || 0,
      "Essential "+format(parts.find(g=>g.name==="Essential")?.spend || 0)];
  });
  return <>
    <Hero label="Discretionary spend" value={format(flexible)} chart={<Ring part={flexible} total={total} caption="Of gross"/>}>
      {monthLabel(month)} · {format(total)} gross spend
    </Hero>
    <div className="si-grid">
      <Panel title="Spending split" icon="Priorities">
        <Bars items={groups.map(g=>[g.name,g.spend,percent(g.spend,total)])}/>
        <details>
          <summary>Edit classifications<Icon name="arrow"/></summary>
          <p>Applies to all months in Insights on this browser. Unassigned purchases stay separate.</p>
          {failed && <p role="alert">Couldn’t save changes on this device.</p>}
          {labels.map(r=><Pick key={classKey(r)} label={r.category+" / "+(r.subType || "Unspecified")}
            value={classification(r,choices)} change={v=>save({...choices,[classKey(r)]:v})} options={["Essential","Discretionary","Unassigned"]}/>)}
        </details>
      </Panel>
      <Panel title="Potential savings" icon="Changes">
        <label className="si-field">Reduce discretionary spending by {cut}%
          <input type="range" min="0" max="100" step="5" value={cut} onChange={e=>setCut(Number(e.target.value))}/>
        </label>
        <Stats items={[["Potential savings",format(Math.round(flexible*cut/100))],["Adjusted gross spend",format(total-Math.round(flexible*cut/100))]]}/>
        <h4>Discretionary categories</h4>
        {discretionary.length ? <Bars items={breakdown(discretionary,"category").map(g=>[g.name,g.spend])}/> : <p>No discretionary purchases this month.</p>}
      </Panel>
      <Panel title="Discretionary trend" icon="Habits">
        <Bars items={trend}/>
        {!hidden && <p>Up to six recorded months ending in {monthLabel(month)}.</p>}
      </Panel>
    </div>
  </>;
}

function TripForm({rows,initial,save,cancel}) {
  const {format} = useMoney();
  const [name,setName] = useState(initial?.name || "");
  const [start,setStart] = useState(initial?.start || monthOf(rows[0])+"-01");
  const [end,setEnd] = useState(initial?.end || rows[0].date);
  const [selected,setSelected] = useState(new Set(initial?.keys));
  const [query,setQuery] = useState("");
  const range = rows.filter(r=>r.date>=start && r.date<=end);
  const visible = range.filter(r=>[r.description,r.category,r.payment,r.merchant,r.subType].join(" ").toLowerCase().includes(query.trim().toLowerCase()));
  const included = range.filter(r=>selected.has(tripKey(r)));
  const toggle = (items,on) => {
    const next = new Set(selected);
    for (const item of items) {
      if (on) next.add(tripKey(item));
      else next.delete(tripKey(item));
    }
    setSelected(next);
  };
  function submit(e) {
    e.preventDefault();
    if (!included.length || !name.trim()) return;
    save({id:initial.id || initial.newId,name:name.trim(),start,end,keys:included.map(tripKey)});
  }
  return <form onSubmit={submit}>
    <label className="si-field">Trip or occasion<input required maxLength={80} value={name} onChange={e=>setName(e.target.value)} placeholder="e.g. Goa weekend"/></label>
    <div className="si-dates">
      <label className="si-field">From<input required type="date" value={start} onChange={e=>setStart(e.target.value)}/></label>
      <label className="si-field">Through<input required type="date" min={start} value={end} onChange={e=>setEnd(e.target.value)}/></label>
    </div>
    <label className="si-field">Find purchases<input type="search" placeholder="Merchant, notes or category" value={query} onChange={e=>setQuery(e.target.value)}/></label>
    <div className="si-actions">
      <button type="button" onClick={()=>toggle(visible,true)}>Select matches ({visible.length})</button>
      <button type="button" onClick={()=>toggle(visible,false)}>Deselect matches</button>
    </div>
    {!visible.length && <p>No matching transactions in this date range.</p>}
    <PreviewList key={JSON.stringify([start,end,query])} items={visible} size={8}>{(r,i)=>
      <label className="si-purchase" key={i}>
        <input type="checkbox" checked={selected.has(tripKey(r))} onChange={e=>toggle([r],e.target.checked)}/>
        <span>{r.merchant || r.description}<small>{r.date} · {r.payment} · {r.merchant && r.notes ? r.notes : r.subType || r.category}</small></span>
        <b>{format(transaction(r).spend)}</b>
      </label>
    }</PreviewList>
    <p>{included.length} selected in this date range · {format(summarize(included).spend)}</p>
    <div className="si-actions">
      <button className="si-primary" disabled={!included.length || !name.trim()}>Save occasion</button>
      <button type="button" onClick={cancel}>Cancel</button>
    </div>
  </form>;
}

function Trips({rows,trips,save}) {
  const {format} = useMoney();
  const [editing,edit] = useState(null);
  const [remove,setRemove] = useState(null);
  return <>
    {editing ? <Panel icon="Trips" title={editing.id?"Edit occasion":"New occasion"}>
      <TripForm rows={rows} initial={editing} cancel={()=>edit(null)} save={trip=>{
        save([trip,...trips.filter(t=>t.id!==trip.id)]);
        edit(null);
      }}/>
    </Panel> : <>
      <div className="si-trip-intro">
        <Icon name="Trips"/>
        <div><h3>Trips &amp; occasions</h3><p>Group purchases without changing their categories. Saved in this browser.</p></div>
        <button className="si-primary" onClick={()=>edit({newId:String(Date.now())})}>+ Add trip or occasion</button>
      </div>
      <div className="si-grid">{trips.map(t=>{
        const keys = new Set(t.keys);
        const entries = rows.filter(r=>keys.has(tripKey(r)));
        const totals = summarize(entries);
        return <Panel key={t.id} title={t.name} icon="Trips">
          <p>{t.start} – {t.end} · {count(entries.length)}</p>
          {entries.length!==t.keys.length && <p role="alert">Some saved purchases have changed or are unavailable. Review the selection.</p>}
          <Stats items={[["Gross spend",format(totals.spend)],["Net spend",format(totals.cashNet)]]}/>
          <Bars items={breakdown(entries,"category").map(g=>[g.name,g.spend])}/>
          <div className="si-actions">
            {remove===t.id ? <>
              <button onClick={()=>{save(trips.filter(item=>item.id!==t.id));setRemove(null);}}>Confirm removal</button>
              <button onClick={()=>setRemove(null)}>Cancel</button>
            </> : <>
              <button onClick={()=>edit(t)}>Edit</button>
              <button onClick={()=>setRemove(t.id)}>Remove</button>
            </>}
          </div>
        </Panel>;
      })}</div>
    </>}
  </>;
}

export default function SpendingInsights({rows,months,go,initialMerchant,rememberMerchant}) {
  const [tab,setTab] = useState(initialMerchant?"Merchants":"Changes");
  const [period,setPeriod] = useState("");
  const [merchant,setMerchant] = useState(initialMerchant||"");
  const [trips,save,failed] = useSetting("insights:trips",[]);
  const [exclude,setExclude] = useState(false);
  if (!rows.length) return <p>No expenses to analyse yet.</p>;
  const month = months.includes(period) ? period : months[0];
  const excluded = new Set(trips.flatMap(t=>t.keys));
  const compared = exclude ? rows.filter(r=>!excluded.has(tripKey(r))) : rows;
  function openMerchant(name) {
    setMerchant(name);
    rememberMerchant?.(name);
    setTab("Merchants");
    window.scrollTo(0,0);
  }
  return <div className="si">
    <div className="si-tabs" role="group" aria-label="Spending insights">
      {Object.keys(icons).map(name=><button key={name} aria-pressed={name===tab} onClick={()=>setTab(name)}><Icon name={name}/>{name}</button>)}
    </div>
    {failed && <p role="alert">Occasions could only be saved for this session.</p>}
    {tab!=="Trips" && tab!=="Merchants" && <div className="si-filters">
      <Pick label="Month" value={month} change={setPeriod} options={months.map(m=>[m,monthLabel(m)])}/>
      {tab==="Changes" && !!trips.length && <label className="si-toggle"><input type="checkbox" checked={exclude} onChange={e=>setExclude(e.target.checked)}/>Exclude trips and occasions</label>}
    </div>}
    {go&&tab==="Changes"&&<Pulse rows={compared} month={month} last={rows[0].date} go={go} openMerchant={openMerchant}/>}
    {go&&tab==="Changes"&&<Feed rows={compared} month={month} latest={rows[0].date} go={go}/>}
    {tab==="Changes" && <Changes rows={compared} latest={rows[0]} month={month} openMerchant={openMerchant}/>}
    {tab==="Merchants" && <Merchants go={go} rows={rows} selected={merchant} choose={openMerchant}/>}
    {tab==="Habits" && <Habits rows={rows} latest={rows[0]} month={month}/>}
    {tab==="Priorities" && <Priorities rows={rows} months={months} month={month}/>}
    {tab==="Trips" && <Trips rows={rows} trips={trips} save={save}/>}
  </div>;
}
