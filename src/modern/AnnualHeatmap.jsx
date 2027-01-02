import {useState} from "react";
import {ArrowUpRight, Expand} from "lucide-react";
import {monthLabel} from "../reports";
import {useMoney} from "../preferences";
import {Choice,Sheet} from "./Controls";
import {annualGrid} from "./monthReport";

export default function AnnualHeatmap({rows,go,initial,remember}) {
  const {hidden,format}=useMoney();
  const [full,toggle]=useState(false);
  const years=[...new Set(rows.map(r=>r.date.slice(0,4)))];
  const year=years.includes(initial?.year)?initial.year:years[0];
  const categories=[...new Set(rows.filter(r=>r.date.startsWith(year)).map(r=>r.category))].sort();
  const category=categories.includes(initial?.category)?initial.category:"";
  const metric=initial?.metric || "spend";
  const change=patch=>remember({year,category,metric,...patch});
  const {months,weekdays,weekends,quiet}=annualGrid(rows,year,category);
  const peak=Math.max(1,...months.flat().map(d=>d[metric]));
  const labels={spend:"Gross spend",cashback:"Cashback",count:"Transactions"};
  const value=d=>metric==="count"?d.count+" transactions":format(d[metric]);
  const [selected,select]=useState("");
  const active=months.flat().find(d=>d.date===selected);
  const jump=d=>go("Transactions",{period:"",start:d.date,end:d.date,...(metric==="cashback" && d.cashback>0?{status:"earned"}:{}),...(category?{category:[category]}:{})});
  const content=<div className="hm-content">
    <div className="hm-filters">
      <Choice compact label="Year" value={year} change={year=>{select("");change({year,category:""})}} options={years.map(v=>[v,v])}/>
      <Choice compact label="Measure" value={metric} change={metric=>change({metric})} options={Object.entries(labels)}/>
      <Choice compact label="Category" value={category} change={category=>change({category})} options={[["","All categories"],...categories.map(c=>[c,c])]}/>
    </div>
    <div className="hm-kpi">{[["Weekday average",weekdays],["Weekend average",weekends],["No-spend days",quiet]].map(([label,n],i)=>
      <span key={label}>{label}<b>{i===2?n:n===null?"—":format(n)}</b></span>)}</div>
    <small>Daily gross averages include days with no purchases. Blank dates fall outside recorded history.</small>
    <div className="hm-key">Low {[0,1,2,3,4].map(n=><i key={n} data-level={n}/>)} High</div>
    <div className="hm-months">{months.map(days=><div className="hm-month" key={days[0].date}>
      <b>{monthLabel(days[0].date.slice(0,7))}</b>
      <div className="hm-days">{[..."MTWTFSS"].map((day,i)=><small key={i}>{day}</small>)}
      {days.map(d=>{
        const label=d.date+" · "+(d.covered?value(d):"Outside history");
        return <button key={d.date} disabled={!d.covered} title={label} aria-label={label} style={{gridColumnStart:d.weekday+1}}
          data-level={hidden && metric!=="count"?0:Math.ceil(4*Math.sqrt(d[metric]/peak))}
          onClick={()=>d.count?jump(d):select(d.date)}>{+d.date.slice(8)}</button>;
      })}</div>
    </div>)}</div>
    {active && <Sheet title={active.date} close={()=>select("")}><p>No {category || "matching"} purchases recorded.</p>
      <button className="ds-action" onClick={()=>jump(active)}>View activity <ArrowUpRight/></button></Sheet>}
  </div>;
  return <section className="gc-box mr-page">
    <div className="gc-line"><h2>Year heatmap</h2><button className="gc-icon" aria-label="Expand heatmap" onClick={()=>toggle(true)}><Expand size={18}/></button></div>
    {full?<Sheet title="Year heatmap" close={()=>toggle(false)}><div className="ds-focus">{content}</div></Sheet>:content}
  </section>;
}
