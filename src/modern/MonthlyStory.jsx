import { useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, CirclePlay, Columns2, Gift, ShoppingBag, Wallet, Store, Sparkles } from "lucide-react";
import { breakdown, monthOf, summarize } from "../analytics";
import { monthLabel } from "../reports";
import { useMoney } from "../preferences";
import { Sheet, Swipe } from "./Controls";
import "./Story.css";

export default function MonthlyStory({rows,month,go,drill}) {
  const [page,set] = useState(null);
  const {format,percent,hidden} = useMoney();
  const entries = rows.filter(r=>monthOf(r)===month);
  const total = summarize(entries);
  const top = field => breakdown(entries.filter(r=>r.paidBack==null && r[field] && r[field]!=="—"),field)[0];
  const category = top("category"), merchant = top("merchant");
  const slides = [
    [Wallet,"Net spend",format(total.cashNet),total.count+" transactions · "+format(total.spend)+" gross"+(total.paidBack?" · "+format(total.paidBack)+" Paid Back":""),{}],
    category && [ShoppingBag,"Top category",category.name,format(category.spend)+" · "+percent(category.spend,total.spend)+" of gross spend",{category:[category.name]}],
    merchant && [Store,"Top merchant",merchant.name,format(merchant.spend)+" across "+merchant.count+(merchant.count===1?" purchase":" purchases"),{merchant:[merchant.name]}],
    total.cashback>0 && [Gift,"Cashback earned",format(total.cashback),percent(total.cashback,total.spend)+" of gross spend",{status:"earned"}],
  ].filter(Boolean);
  const index = Math.min(page??0,slides.length-1);
  const [Icon,title,value,note,extra] = slides[index];
  const next = ()=>set(index===slides.length-1 ? null : index+1);
  const back = ()=>set(Math.max(0,index-1));
  return <section className="gc-box month-story">
    <button disabled={!total.count||hidden} onClick={()=>set(0)}><CirclePlay/> {monthLabel(month)} recap <ArrowRight/></button>
    <button onClick={()=>go("Monthly report",{month})}><Wallet/> Monthly report <ArrowRight/></button>
    <button onClick={()=>go("Compare")}><Columns2/> Compare periods <ArrowRight/></button>
    <button disabled={hidden} onClick={()=>go("Financial Wrapped",{period:month})}><Sparkles/> Financial Wrapped <ArrowRight/></button>
    {page!==null && !hidden && <Sheet title={monthLabel(month)+" recap"} close={()=>set(null)}>
      <Swipe className="story-stage" left={next} right={back}>
        <div className="story-steps">{slides.map((s,i)=><i key={s[1]} data-filled={i<=index}/>)}</div>
        <div className="story-slide" key={index} aria-live="polite">
          <Icon size={36}/><span>{title}</span><strong>{value}</strong><span>{note}</span>
          <button onClick={()=>drill({period:month,...extra})}>View transactions <ArrowRight size={16}/></button>
        </div>
      </Swipe>
      <div className="gc-line story-nav">
        <button onClick={back} disabled={!index}><ChevronLeft/> Back</button>
        {index+1} / {slides.length}
        <button onClick={next}>{index===slides.length-1?"Done":"Next"} <ChevronRight/></button>
      </div>
    </Sheet>}
  </section>;
}
