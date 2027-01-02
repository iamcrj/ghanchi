import { useState } from "react";
import { ChevronLeft, ChevronRight, ChevronDown } from "lucide-react";
import { pad, shiftMonth } from "../reports";
import { periodLabel } from "../periods";
import { Choice, Sheet, Swipe } from "./Controls";
import "./PeriodPicker.css";

const names = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

export default function PeriodPicker({months, value="", change, required=false, counts, placeholder="", label="Month", range, windowLabel}) {
  const [anchor, show] = useState(null);
  const [page, turn] = useState("");
  const years = [...new Set(months.map(m=>m.slice(0,4)))].sort().reverse();
  const year = value.slice(0,4);
  const shown = page || year || years[0];
  const index = years.indexOf(shown);
  const selected = windowLabel || (value.length===7 ? periodLabel(value) : placeholder ? "Month" : "All months");
  function choose(next) {
    show(null);
    change(next);
  }
  const ordered=[...months].sort();
  const move=delta=>{
    if(!value || value.length===4){
      const latest=ordered.filter(m=>m.startsWith(value)).at(-1);
      const index=ordered.indexOf(latest);
      if(index>=0)choose(ordered[Math.max(0,index+(delta<0?-1:0))]);
      return;
    }
    const index=ordered.indexOf(value);
    if(index>=0 && ordered[index+delta])choose(ordered[index+delta]);
  };
  return <Swipe className="gp-period" left={()=>move(1)} right={()=>move(-1)}>
    {!windowLabel && <Choice compact label="Year" placeholder={placeholder} value={placeholder && !year ? "-" : year}
      options={[...(required?[]:[["","All time"]]),...years.map(y=>[y,y])]}
      change={y=>choose(required ? months.find(m=>m===y+value.slice(4)) || months.find(m=>m.startsWith(y)) : y)}/>}
    <button type="button" className="gp-month" aria-label={label+" · "+selected}
      aria-haspopup="dialog" aria-expanded={!!anchor} disabled={!years.length}
      onClick={e=>{turn(years.includes(year) ? year : years[0]);show(e.currentTarget)}}>
      {selected}<ChevronDown size={16}/>
    </button>
    {windowLabel && <button className="gp-month" onClick={()=>choose("")}>All time</button>}
    {anchor && <Sheet title={label} anchor={anchor} close={()=>show(null)}>
      <div className="ux-presets">
        <button onClick={()=>choose(ordered.at(-1))}>Latest month</button>
        {months.includes(shiftMonth(ordered.at(-1),-1)) && <button onClick={()=>choose(shiftMonth(ordered.at(-1),-1))}>Previous month</button>}
        {range && ["3m","6m","ytd"].map(key=><button key={key} onClick={()=>{show(null);range(key)}}>{key.toUpperCase()}</button>)}
        {!required && <button onClick={()=>choose("")}>All time</button>}
      </div>
      {ordered.length>1 && <div className="ux-months">{ordered.slice(Math.max(0,(ordered.indexOf(value)<0?ordered.length:Math.min(ordered.indexOf(value)+3,ordered.length))-5),
          ordered.indexOf(value)<0?ordered.length:Math.max(5,ordered.indexOf(value)+3)).map(m=>
        <button key={m} aria-pressed={m===value} onClick={()=>choose(m)}>{names[Number(m.slice(5))-1]}<small>{m.slice(0,4)}</small></button>)}</div>}
      <div className="gp-years">
        <button aria-label="Previous year" disabled={!years[index+1]} onClick={()=>turn(years[index+1])}><ChevronLeft/></button>
        <b>{shown}</b>
        <button aria-label="Next year" disabled={index<=0} onClick={()=>turn(years[index-1])}><ChevronRight/></button>
      </div>
      <div className="gp-grid">
        {names.map((name,i)=>{
          const key=shown+"-"+pad(i+1);
          return <button type="button" key={key} disabled={!months.includes(key)}
            aria-pressed={value===key} onClick={()=>choose(key)}>{name}
            {counts?.has(key) && <small>{counts.get(key).fixes} to fix</small>}
          </button>;
        })}
        {!required && <button className="gp-full" aria-pressed={value===shown} onClick={()=>choose(shown)}>All months in {shown}</button>}
      </div>
    </Sheet>}
  </Swipe>;
}
