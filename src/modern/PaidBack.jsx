import {useState} from "react";
import {HandCoins} from "lucide-react";
import {monthOf, summarize} from "../analytics";
import {monthLabel} from "../reports";
import {useMoney} from "../preferences";
import {Choice} from "./Controls";
import PeriodPicker from "./PeriodPicker";
import "./PaidBack.css";

export default function PaidBack({credits}) {
  const [period,setPeriod]=useState("");
  const [category,setCategory]=useState("");
  const {format}=useMoney();
  const months=[...new Set(credits.map(monthOf))];
  const scoped=credits.filter(r=>r.date.startsWith(period));
  const categories=[...new Set(scoped.map(r=>r.category))].sort();
  const entries=scoped.filter(r=>!category || r.category===category);
  const groups=new Map();
  for(const entry of entries) {
    const month=monthOf(entry);
    if(!groups.has(month)) groups.set(month,[]);
    groups.get(month).push(entry);
  }
  return <div className="pb-page">
    <section className="gc-box">
      <div className="pb-controls">
        <PeriodPicker months={months} value={period} change={value=>{setPeriod(value);setCategory("")}}/>
        <Choice compact label="Category" value={category} change={setCategory}
          options={[["","All categories"],...categories.map(c=>[c,c])]}/>
      </div>
      <div className="pb-total"><HandCoins/><strong>{format(summarize(entries).paidBack || 0)}</strong>
        <span>{entries.length} {entries.length===1?"payment":"payments"}</span>
      </div>
      <small>Deducted from net spend in the month received. Cashback and refunds stay separate.</small>
    </section>
    {!entries.length && <section className="gc-box">No Paid Back entries for this view.</section>}
    {[...groups].map(([month,items])=><section className="gc-box" key={month}>
      <div className="gc-line"><h2>{monthLabel(month)}</h2><strong>{format(summarize(items).paidBack || 0)}</strong></div>
      {items.map((r,i)=><div className="pb-entry" key={i}>
        <div><b>{r.subType || r.category}</b>
          <small>{[r.date,r.subType && r.category,r.owner].filter(Boolean).join(" · ")}</small>
          {r.notes && <span>{r.notes}</span>}
        </div>
        <strong>{format(r.paidBack)}</strong>
      </div>)}
    </section>)}
  </div>;
}
