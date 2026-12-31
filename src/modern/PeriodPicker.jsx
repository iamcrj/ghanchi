import { useState } from "react";
import { ChevronLeft, ChevronRight, ChevronDown } from "lucide-react";
import { pad } from "../reports";
import { periodLabel } from "../periods";
import { Choice, Sheet } from "./Controls";
import "./PeriodPicker.css";

const names = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

export default function PeriodPicker({months, value="", change, required=false, counts, placeholder="", label="Month"}) {
  const [anchor, show] = useState(null);
  const [page, turn] = useState("");
  const years = [...new Set(months.map(m=>m.slice(0,4)))].sort().reverse();
  const year = value.slice(0,4);
  const shown = page || year || years[0];
  const index = years.indexOf(shown);
  const selected = value.length===7 ? periodLabel(value) : placeholder ? "Month" : "All months";
  function choose(next) {
    show(null);
    change(next);
  }
  return <div className="gp-period">
    <Choice compact label="Year" placeholder={placeholder} value={placeholder && !year ? "-" : year}
      options={[...(required?[]:[["","All time"]]),...years.map(y=>[y,y])]}
      change={y=>choose(required ? months.find(m=>m===y+value.slice(4)) || months.find(m=>m.startsWith(y)) : y)}/>
    <button type="button" className="gp-month" aria-label={label+" · "+selected}
      aria-haspopup="dialog" aria-expanded={!!anchor} disabled={!years.length}
      onClick={e=>{turn(years.includes(year) ? year : years[0]);show(e.currentTarget)}}>
      {selected}<ChevronDown size={16}/>
    </button>
    {anchor && <Sheet title={label} anchor={anchor} close={()=>show(null)}>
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
  </div>;
}
