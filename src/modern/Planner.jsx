import { useState } from "react";
import { Calculator, CreditCard, ArrowUpRight, Sparkles } from "lucide-react";
import { useMoney } from "../preferences";
import { cardDirectory, estimateSwitch } from "../cardDetails";
import { breakdown, summarize } from "../analytics";
import { monthLabel } from "../reports";
import { cardEstimates, indiaDate, monthRows, simulate } from "./discovery";
import { Choice } from "./Controls";
import Amount from "./Amount";

function Recommendations({list,go,filter}) {
  const {percent,format}=useMoney();
  return <section className="gc-box discover">
    <h2><Sparkles/>Historical card rates</h2>
    <small>Cards with at least three purchases rank first. Known merchant bonuses are excluded. Unlisted rates use total recorded cashback. Recent rates cover the last three calendar months of data. Refunds are excluded.</small>
    {list.map((g,i)=><button key={g.name} className="ds-row" onClick={()=>go("Transactions",{...filter,period:"",payment:[g.name],purchaseHistory:true})}>
      <CreditCard/><span>{g.name} {i===0 && g.count>=3 && g.extra>0 && <em>Top estimate</em>}
        <small>{g.count} {g.count===1?"purchase":"purchases"} · {g.count>=10?"Stronger":g.count>=3?"Moderate":"Limited"} history</small>
        <small>All time {percent(g.cashback,g.spend)} · Recent {percent(g.recent.cashback,g.recent.spend)}</small>
        {g.days!==null && <small>{g.days===0?"Statement closes today":"Statement closes in "+g.days+" days"}</small>}
        {g.terms && <small>Up to {g.terms.rate}%{g.terms.base>0 && " above "+format(g.terms.base)}{Number.isFinite(g.remaining) && " · "+format(g.remaining)+" left this cycle"}</small>}
        <b>{format(g.extra)} estimated cashback</b>
      </span><ArrowUpRight/>
    </button>)}
    {!list.length && <p>No matching credit card purchases. Try a broader category.</p>}
    <small>Historical estimates only. Offers, limits and eligibility can change. Statement dates use India time.</small>
  </section>;
}

export default function Planner({rows,paidBack,cardDetails,months,go,assistant=false}) {
  const [category,choose]=useState("");
  const [sub,setSub]=useState("");
  const [amount,setAmount]=useState("5000");
  const [month,setMonth]=useState("");
  const [cut,setCut]=useState(20);
  const [fixed,setFixed]=useState(0);
  const [flat,toggle]=useState(false);
  const [useBest,reward]=useState(false);
  const {hidden,format,percent}=useMoney();
  if(!rows.length) return <p>No purchases yet.</p>;
  if(hidden) return <p>Show amounts to use these estimates.</p>;
  const focus=month||months[0];
  const base=monthRows(rows,focus);
  const choices=breakdown(assistant?rows:base,"category").map(g=>g.name);
  const active=choices.includes(category)?category:choices[0];
  const scope=rows.filter(r=>r.category===active);
  const subs=breakdown((assistant?scope:monthRows(scope,focus)).filter(r=>r.subType),"subType").map(g=>g.name);
  const currentSub=subs.includes(sub)?sub:"";
  const matches=scope.filter(r=>!currentSub||r.subType===currentSub);
  const selected=summarize(monthRows(matches,focus));
  const total=summarize(base,monthRows(paidBack,focus));
  const valid=/^\d+(\.\d{1,2})?$/.test(amount) && Number(amount)>0 && Number.isSafeInteger(Math.round(Number(amount)*100));
  const list=cardEstimates(matches,cardDirectory(cardDetails),assistant&&valid?Math.round(Number(amount)*100):0,indiaDate(),rows[0].date,rows);
  const best=list.find(g=>g.count>=3&&(assistant?g.extra:g.rate)>0);
  const max=Math.floor(Math.max(0,selected.spend)/100);
  const result=simulate(total,selected,1,flat?0:cut,flat?Math.min(fixed,max)*100:0,0,
    useBest&&best ? fraction=>estimateSwitch(monthRows(matches,focus),rows,best,new Map(),fraction).extra : null);
  const filter={category:[active],...(currentSub?{subType:[currentSub]}:{})};
  return <>
    <div className="ds-switch">
      <button aria-pressed={assistant} onClick={()=>go("Card assistant")}><CreditCard/>Card assistant</button>
      <button aria-pressed={!assistant} onClick={()=>go("Simulator")}><Calculator/>Simulator</button>
    </div>
    <div className="ds-grid">
      <section className="gc-box discover">
        <h2>{assistant?"Which card should I use?":"What if I spent less?"}</h2>
        {!assistant && <Choice label="Baseline month" options={months.map(m=>[m,monthLabel(m)])} value={focus} change={m=>{setMonth(m);setSub("");setFixed(0)}}/>}
        <Choice label="Category" options={choices.map(c=>[c,c])} value={active} change={c=>{choose(c);setSub("");setFixed(0)}}/>
        <Choice label="Subcategory" options={[["","All subcategories"],...subs.map(c=>[c,c])]} value={currentSub} change={s=>{setSub(s);setFixed(0)}}/>
        {assistant ? <>
          <label>Purchase amount (₹)<input type="number" min="0.01" step="0.01" inputMode="decimal" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
          {!valid?<small>Enter a positive amount with up to two decimal places.</small>:best?<div className="ds-hero"><small>Recommended cashback estimate</small>
            <Amount value={best.extra}/>{best.name} · {percent(best.cashback,best.spend)}
          </div>:<small>No positive estimate for this amount. Check the purchase minimum, remaining limit and history of at least three purchases.</small>}
        </>:<>
          <button className="ds-action" disabled={!selected.count} onClick={()=>go("Transactions",{...filter,period:focus})}>
            {format(selected.spend)} gross · {selected.count} {selected.count===1?"purchase":"purchases"} <ArrowUpRight/></button>
          <div className="ds-switch">{["Percentage","Fixed amount"].map((s,i)=><button key={s} aria-pressed={flat===!!i} onClick={()=>toggle(!!i)}>{s}</button>)}</div>
          <label><span>Reduce by <b>{flat?format(Math.min(fixed,max)*100):cut+"%"}</b></span>
            <input type="range" min="0" max={flat?max:100} value={flat?Math.min(fixed,max):cut} onChange={e=>(flat?setFixed:setCut)(Number(e.target.value))}/>
          </label>
          <div className="ds-preview">Monthly savings <Amount value={result.saving}/></div>
          {flat && <label>Monthly reduction (₹)<input type="number" min="0" max={max} value={Math.min(fixed,max)} onChange={e=>setFixed(Math.min(max,Math.max(0,Math.round(Number(e.target.value)))))}/></label>}
          {best?<label className="ds-check"><input type="checkbox" checked={useBest} onChange={e=>reward(e.target.checked)}/>Apply {best.name} at {percent(best.cashback,best.spend)} if it improves cashback</label>:<small>No card has enough positive cashback history for this scenario.</small>}
        </>}
      </section>
      {assistant ? valid && <Recommendations {...{list,filter,go}}/> :
        <section className="gc-box discover">
          <h2><Calculator/>Estimated impact</h2>
          <div className="ds-hero"><small>Potential annual savings</small><Amount value={result.annual}/><span>{format(result.saving)} per month</span></div>
          <div className="ds-kpis"><span>Original net<b>{format(total.cashNet)}</b></span><span>Projected net<b><Amount value={result.after}/></b></span></div>
          <div className="ds-kpis"><span>Lower spending<b>{format(result.reduced)}</b></span><span>Extra cashback<b>{format(result.rewards)}</b></span></div>
          <small>Repeats {monthLabel(focus)} for 12 months, even if incomplete. Reductions scale recorded rewards and refunds proportionally. Card estimates use remaining purchases and recorded cycle limits.</small>
          <button className="ds-action" onClick={()=>{setCut(0);setFixed(0);reward(false)}}>Reset scenario</button>
        </section>}
    </div>
  </>;
}
