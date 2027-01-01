import {useState} from "react";
import {ArrowDownWideNarrow, CalendarDays, ChevronDown,
  IndianRupee, RotateCcw, Search, SlidersHorizontal, X} from "lucide-react";
import {initial} from "./explorer";
import {activityResults,clearCriteria,dateSelection,fields,statuses,statusSelection} from "./activityQuery.js";
import {periodLabel} from "./periods";
import {monthOf} from "./analytics";
import {Choice, Sheet} from "./modern/Controls";
import PeriodPicker from "./modern/PeriodPicker";
import DimensionFields from "./DimensionFields";

const sorts={new:"Newest first",old:"Oldest first",spend:"Highest amount",low:"Lowest amount",cashback:"Cashback",rate:"Cashback rate",net:"Net spend"};
const groups={none:"No grouping",date:"Day",month:"Month",merchant:"Merchant",category:"Category",payment:"Payment source"};
const titles={dates:"Date range",criteria:"Filters",order:"Sort and group"};
const transactionCount=n=>n.toLocaleString("en-IN")+" transaction"+(n===1?"":"s");

function dateLabel(f,{limited,period}) {
  if (period) return periodLabel(period);
  if (limited || f.quick==="30") return "Last 30 days";
  if (f.start && f.start===f.end) return f.start;
  if (f.start || f.end) return "Custom dates";
  return "All time";
}

function Dates({f,set,rows,result}) {
  const latest=rows[0]?.date;
  const months=[...new Set(rows.map(monthOf))];
  const month=months[0], year=month?.slice(0,4);
  const previousYear=String(Number(year)-1);
  const presets=[["all","All time"],["30","Last 30 days"],[month,periodLabel(month)]];
  if(months[1]) presets.push([months[1],periodLabel(months[1])]);
  presets.push([year,year]);
  if(months.some(m=>m.startsWith(previousYear))) presets.push([previousYear,previousYear]);
  const [picking,pick]=useState(!!result.period && !presets.some(([key])=>key===result.period));
  presets.push(["pick","Year and month"],["custom","Custom dates"]);
  const choose=(key,value)=>set(dateSelection(f,key,latest,value));
  const selected = result.period || (result.limited ? "30" : f.start || f.end ? f.quick==="30"?"30":"custom" : f.quick || "all");
  return <>
    <div className="af-presets">
      {presets.map(([key,name])=>
        <button key={key} aria-pressed={picking?key==="pick":selected===key}
          onClick={()=>{
            pick(key==="pick");
            if(key==="pick") choose(key,result.period || year);
            else if(key==="all" || key==="30" || key==="custom") choose(key);
            else choose("pick",key);
          }}>{name}</button>)}
    </div>
    {picking && <PeriodPicker months={months} value={result.period}
      change={v=>{if(!v) pick(false);choose(v?"pick":"all",v)}}/>}
    {selected==="custom" && <div className="af-range">
      {[["start","From"],["end","To"]].map(([key,name])=><label key={key}>{name}
        <input type="date" value={f[key]} onChange={e=>set({...f,[key]:e.target.value,quick:"custom"})}/>
      </label>)}
    </div>}
    <small>Latest transaction · {latest}</small>
  </>;
}

function Criteria({rows,f,set,result,context}) {
  return <>
    <small className="af-scope"><CalendarDays/>{result.limited ? "Filters search all dates unless you choose a range." : dateLabel(f,result)}</small>
    <DimensionFields {...{rows,f,set,context}}/>
    <Choice label="Cashback and refunds" options={Object.entries(statuses)}
      value={result.status} change={status=>set(statusSelection(f,status))}/>
    <div className="af-block"><strong><IndianRupee/>Transaction amount</strong>
      <div className="af-range">
        {[["min","Minimum"],["max","Maximum"]].map(([key,name])=>
          <label key={key}>{name}<input type="text" inputMode="decimal" value={f[key]} placeholder={key==="min"?"0":"No limit"}
            onChange={e=>set({...f,[key]:e.target.value.replaceAll(",","")})}/></label>)}
      </div>
    </div>
  </>;
}

function FilterSheet({kind,rows,filters,context,apply,close}) {
  const [draft,set]=useState(filters);
  const result=activityResults(rows,draft,context);
  const [revision,resetPicker]=useState(0);
  const reset=()=>{
    resetPicker(n=>n+1);
    if(kind==="order") set({...draft,sort:"new",group:"none"});
    if(kind==="criteria") set(clearCriteria(statusSelection(draft,"all")));
    if(kind==="dates") set({...dateSelection(draft,"",rows[0].date),explicit:false});
  };
  return <Sheet title={titles[kind]} close={close}>
    <div className="af-sheet">
      {kind==="dates" && <Dates key={revision} f={draft} {...{set,rows,result}}/>}
      {kind==="criteria" && <Criteria key={revision} f={draft} {...{set,rows,result,context}}/>}
      {kind==="order" && <>
        <Choice label="Sort by" options={Object.entries(sorts)} value={draft.sort} change={sort=>set({...draft,sort})}/>
        <Choice label="Group by" options={Object.entries(groups)} value={draft.group} change={group=>set({...draft,group})}/>
      </>}
    </div>
    <div className="af-footer">
      {result.error && <p role="alert">{result.error}</p>}
      <button onClick={reset}>Reset</button>
      <button aria-live="polite" disabled={!!result.error}
        onClick={()=>{apply(draft);close()}}>Show {transactionCount(result.entries.length)}</button>
    </div>
  </Sheet>;
}

export default function ActivityFilters({filters:f,rows,result,context,apply}) {
  const [panel,open]=useState("");
  const [previous,undo]=useState(null);
  const update=next=>{undo(null);apply(next)};
  const chips=[];
  function chip(label,patch) {
    chips.push(<button key={chips.length} aria-label={"Remove "+label} onClick={()=>update({...f,...patch})}>{label}<X/></button>);
  }
  if(f.gapIds) chip("Estimated cashback gap",{gapIds:null});
  if(f.purchaseHistory) chip("Purchases without refunds",{purchaseHistory:false});
  if(f.priority) chip(f.priority,{priority:""});
  for(const key of fields) for(const value of f[key]) chip(value,{[key]:f[key].filter(v=>v!==value)});
  if(result.status!=="all") chip(statuses[result.status],statusSelection(f,"all"));
  if(f.min!=="" || f.max!=="") chip(f.min!=="" && f.max!=="" ? "₹"+f.min+" – ₹"+f.max : f.min!==""?"From ₹"+f.min:"Up to ₹"+f.max,{min:"",max:""});
  const count=chips.length;
  const ordered=f.sort!=="new" || f.group!=="none";
  if(f.sort!=="new") chip(sorts[f.sort],{sort:"new"});
  if(f.group!=="none") chip("By "+groups[f.group],{group:"none"});
  if(!context.subscriptions && (f.start||f.end) && f.quick!=="30" && !result.period && f.start!==f.end)
    chip([f.start && "From "+f.start,f.end && "To "+f.end].filter(Boolean).join(" · "),{start:"",end:"",quick:"",explicit:false});
  return <div className="af-bar">
    <div className="af-tools">
      <label><Search/><input type="search" aria-label="Search transactions" placeholder="Search transactions"
        value={f.query} onChange={e=>update({...f,query:e.target.value})}/></label>
      {!context.subscriptions && rows.length>0 && <button aria-label={"Date range · "+dateLabel(f,result)} onClick={()=>open("dates")}>
        <CalendarDays/>{dateLabel(f,result)}<ChevronDown/></button>}
      <button className="af-open" onClick={()=>open("criteria")}><SlidersHorizontal/>Filters{count>0 && <b>{count}</b>}</button>
      <button className="af-sort" aria-label="Sort and group" title="Sort and group" aria-pressed={ordered}
        onClick={()=>open("order")}><ArrowDownWideNarrow/><span>Sort</span></button>
    </div>
    <div className="af-chips">
      {chips}
      {(chips.length>0 || f.query || f.explicit || result.period || f.start || f.end) && <button className="af-clear"
        onClick={()=>{undo(f);apply({...initial,period:""})}}>Clear all</button>}
      {previous && <button onClick={()=>update(previous)}><RotateCcw/>Undo reset</button>}
    </div>
    {panel && <FilterSheet kind={panel} rows={rows} context={context} filters={f} apply={update} close={()=>open("")}/>}
  </div>;
}
