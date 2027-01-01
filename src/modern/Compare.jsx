import PeriodPicker from "./PeriodPicker";
import { useState } from "react";
import { ArrowLeftRight, ArrowUpRight, CalendarRange, SlidersHorizontal, TrendingUp } from "lucide-react";
import { monthLabel, shiftMonth } from "../reports";
import { useMoney } from "../preferences";
import { Choice } from "./Controls";
import Amount from "./Amount";
import { comparePeriods, contributors, initialRanges, periodRange } from "./periodComparison.js";
import { ledgerFilters, keys } from "./data";
import "./Compare.css";

const modes = { month:"Months", half:"First 15 days", year:"Years", custom:"Custom dates" };
const metrics = { cashNet:"Net spend", spend:"Gross spend", cashback:"Cashback", refunds:"Refunds", count:"Transactions" };
const fields = {category:"Category", merchant:"Merchant", payment:"Payment source", subType:"Subcategory"};
const letters = ["A","B"];

function Changes({periods, field, metric, open}) {
  const {format, hidden} = useMoney();
  const [selected, select] = useState(null);
  const [all, expand] = useState(false);
  const groups = contributors(periods,field,metric);
  const max = Math.max(1,...groups.flatMap(g=>g.values.map(Math.abs)));
  const show = n => metric==="count" ? n : format(n);
  const leader = groups[0];
  return <>
    {!hidden && !!leader?.change && <p className="cmp-lead">
      <strong>{leader.name}</strong> had the largest change in {metrics[metric].toLowerCase()}, {show(Math.abs(leader.change))} {leader.change>0?"higher":"lower"} in A.
    </p>}
    {(all ? groups : groups.slice(0,5)).map(({name,values,change}) =>
      <div key={name} className="cmp-group">
        <button className="cmp-bar" aria-expanded={selected===name} onClick={()=>select(selected===name?null:name)}>
          <span>{name}</span>
          <b>{!hidden && change>0?"+":""}{show(change)}</b>
          {!hidden && values.map((v,i)=><span className="cmp-track" key={i}>
            {letters[i]}<i style={{width:Math.abs(v)/max*100+"%"}}/>
          </span>)}
        </button>
        {selected===name && <div className="cmp-pair cmp-detail">
          {values.map((v,i)=><button key={i} onClick={()=>open(i,{[field]:[name]})}>
            {letters[i]} · {show(v)} <ArrowUpRight/>
          </button>)}
        </div>}
      </div>)}
    {groups.length>5 && <button className="gc-link" onClick={()=>expand(!all)}>{all?"Show less":"Show all ("+groups.length+")"}</button>}
  </>;
}

export default function Compare({rows,credits,filters,latest,first,go,edit,months:available,comparison,remember}) {
  const anchor = filters.month || latest.slice(0,7);
  const state = comparison?.anchor===anchor ? comparison : {
    anchor, mode:"month", ranges:initialRanges(anchor,"month"), metric:"cashNet", field:"category",
  };
  const {mode,ranges,metric,field} = state;
  const updateReport = patch => remember({...state,...patch});
  const setRanges = dates => updateReport({ranges:dates});
  const {format,hidden,percent} = useMoney();
  const valid = ranges.every(([a,b])=>a && b && a<=b);
  const periods = valid ? comparePeriods(rows,ranges,credits) : [];
  const [a,b] = periods;
  const hasData = p => !!(p?.count || (metric==="cashNet" && p?.paidBack));
  const comparable = hasData(a) && hasData(b);
  const months = Array.from(new Set([...available,anchor,shiftMonth(anchor,-1)] )).sort().reverse();
  const years = [...new Set([...months.map(m=>m.slice(0,4)),String(Number(anchor.slice(0,4))-1)])].sort().reverse();
  const change = comparable ? a[metric]-b[metric] : 0;
  function open(i,extra={}) {
    const [start,end] = ranges[i];
    go("Transactions",ledgerFilters(filters,{period:"",start,end,...extra}));
  }
  function update(i,range) {
    setRanges(ranges.map((r,j)=>i===j?range:r));
  }
  return <div className="cmp">
    <section className="gc-box">
      <div className="cmp-line">
        <h2><CalendarRange/>Periods</h2>
        <button className="gc-chip" onClick={edit}><SlidersHorizontal/>Filters</button>
      </div>
      {keys.some(k=>filters[k]) && <p>{keys.flatMap(k=>filters[k]).filter(Boolean).join(" · ")}</p>}
      <Choice label="Compare by" value={mode} options={Object.entries(modes)} change={m=>{
        updateReport({mode:m,ranges:m==="custom"?ranges:initialRanges(anchor,m)});
      }}/>
      <div className="cmp-pair">
        {ranges.map(([start,end],i)=><div key={i}>
          <strong>{letters[i]} · {i?"Baseline":"Focus"}</strong>
          {mode==="custom" ? [start,end].map((v,j)=><label key={j}>{j?"To":"From"}
            <input type="date" value={v} onChange={e=>update(i,j?[start,e.target.value]:[e.target.value,end])}/>
          </label>) : mode==="year" ?
            <Choice compact label={"Period "+letters[i]} value={start.slice(0,4)} options={years.map(y=>[y,y])}
              change={v=>update(i,periodRange(mode,v))}/> :
            <PeriodPicker required label={"Period "+letters[i]} months={months} value={start.slice(0,7)}
              change={v=>update(i,periodRange(mode,v))}/>}
        </div>)}
      </div>
      <button className="gc-link" onClick={()=>setRanges([...ranges].reverse())}><ArrowLeftRight/> Swap periods</button>
      {!valid ? <p role="alert">Enter both dates for each period, with the start on or before the end.</p> :
        ranges.some(([s,e])=>s<first || e>latest) && <small>Available records span {first} to {latest}. Some periods may be incomplete.</small>}
    </section>
    {valid && <>
      <section className="gc-box cmp-summary">
        <Choice label="Measure" options={Object.entries(metrics)} value={metric} change={v=>updateReport({metric:v})}/>
        <div className="cmp-pair">
          {periods.map((p,i)=><button key={i} disabled={!p.count} onClick={()=>open(i)}>
            {mode==="custom"?"Period "+letters[i]:letters[i]+" · "+(mode==="year"?p.start.slice(0,4):monthLabel(p.start.slice(0,7)))} {p.count>0 && <ArrowUpRight/>}
            {!hasData(p) ? <strong>No records</strong> : metric==="count" ? <strong>{p.count}</strong> : <Amount value={p[metric]}/> }
            {metric==="cashNet" && !!p.paidBack && <small>Paid Back {format(p.paidBack)}</small>}
            {metric!=="count" && !!p.count && <small>{p.count} {p.count===1?"transaction":"transactions"}</small>}
          </button>)}
        </div>
        {comparable && !hidden && <p aria-live="polite">{change===0?"No change":<>
          {metric==="count"?Math.abs(change):format(Math.abs(change))} {change>0?"more":"less"} in A
          {b[metric]>0 && " · "+percent(Math.abs(change),b[metric])}</>}</p>}
        {comparable && !hidden && <div className="cmp-legend">
          {periods.map((p,i)=><div key={i}><b>{letters[i]}</b>
            <span>{p.start} – {p.end}</span></div>)}
        </div>}
        {!comparable && <small>Choose two periods with transactions to compare changes.</small>}
      </section>
      {comparable && !hidden && <section className="gc-box">
        <h2><TrendingUp/>What changed</h2>
        <Choice label="Group by" value={field} options={Object.entries(fields)} change={v=>updateReport({field:v})}/>
        {metric==="cashNet" && ["payment","merchant"].includes(field) && periods.some(p=>p.paidBack) &&
          <small>Paid Back has no merchant or payment source, so this breakdown excludes it.</small>}
        <Changes key={JSON.stringify([field,metric,ranges,filters])} {...{periods,field,metric,open}}/>
      </section>}
    </>}
  </div>;
}
