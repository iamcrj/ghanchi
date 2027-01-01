import { breakdown, monthOf, summarize, transaction } from "../analytics.js";
import { calendar, daysIn, pad, shiftMonth } from "../reports.js";
import { cycleDates, performanceRow, remainingLimit, rewardCeiling } from "../cardDetails.js";

export const indiaDate = () => new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Kolkata"});
export const gapDays = (a,b) => Math.round((Date.parse(a)-Date.parse(b))/86400000);
export const monthRows = (rows,m) => rows.filter(r=>monthOf(r)===m);

export function monthGrid(rows,month,first,last,cards) {
  const start = month+"-01", end = month+"-"+daysIn(month);
  const entries = monthRows(rows,month);
  const byDay = new Map(breakdown(entries,"date").map(g=>[g.name,g]));
  const closing = new Map();
  for (const card of cards?.values() || []) {
    if (!card.day) continue;
    const date = cycleDates(card.day,start).end;
    if (!closing.has(date)) closing.set(date,[]);
    closing.get(date).push(card.name);
  }
  const from = first>start ? first : start, to = last<end ? last : end;
  const days = Array.from({length:daysIn(month)},(_,i)=>{
    const date = month+"-"+pad(i+1);
    return {date, ...byDay.get(date), covered:date>=from && date<=to, cards:closing.get(date)||[]};
  });
  return {days,offset:(new Date(start).getUTCDay()+6)%7, ...summarize(entries),
    streak:from<=to?calendar(entries,from,to):null};
}

export function timeline(rows) {
  const events = [], seen = new Set();
  let total = 0, record = 0, milestone = 10000000;
  for (const r of [...rows].sort((a,b)=>a.date.localeCompare(b.date))) {
    const {spend}=transaction(r);
    if(!spend) continue;
    for (const field of ["payment","merchant"]) {
      const id = field+r[field];
      if(!r[field] || r[field]==="—" || seen.has(id)) continue;
      seen.add(id);
      events.push({kind:field==="payment"?"Sources":"Merchants",date:r.date,title:"First purchase · "+r[field],value:spend,filter:{[field]:[r[field]]}});
    }
    total+=spend;
    if(total>=milestone){
      milestone=Math.floor(total/10000000)*10000000;
      events.push({kind:"Milestones",date:r.date,title:"Cumulative gross spend reached",value:milestone,filter:{end:r.date}});
      milestone+=10000000;
    }
  }
  const days = breakdown(rows,"date");
  for(const [metric,title] of [["spend","Highest spending day"],["cashback","Most cashback in a day"]]){
    const peak=[...days].sort((a,b)=>b[metric]-a[metric])[0];
    if(peak?.[metric]) events.push({kind:"Records",date:peak.name,title,value:peak[metric]});
  }
  for(const m of breakdown(rows.map(r=>({...r,month:monthOf(r)})),"month").sort((a,b)=>a.name.localeCompare(b.name))){
    if(m.spend>record){
      record=m.spend;
      events.push({kind:"Records",date:monthRows(rows,m.name).map(r=>r.date).sort().at(-1),title:"New monthly spending record",value:record,filter:{period:m.name}});
    }
  }
  return events.sort((a,b)=>b.date.localeCompare(a.date));
}

export function intelligence(rows,month,last) {
  const elapsed = month===last.slice(0,7)?Number(last.slice(8)):daysIn(month);
  const previous=shiftMonth(month,-1);
  const limit=Math.min(elapsed,daysIn(previous));
  const periods=Array.from({length:4},(_,i)=>monthRows(rows,shiftMonth(month,-i))
    .filter(r=>Number(r.date.slice(8))<=Math.min(limit,daysIn(shiftMonth(month,-i)))));
  const [now,before]=periods.map(entries=>summarize(entries));
  const entries=monthRows(rows,month);
  const total=summarize(entries);
  const growth=breakdown(periods[0],"category").find(g=>{
    const values=periods.map(p=>summarize(p.filter(r=>r.category===g.name)).spend);
    return values.every((v,i)=>v>0 && (!i || v<values[i-1]));
  });
  const merchant=breakdown(entries.filter(r=>r.merchant),"merchant")[0];
  const outlier=entries.filter(r=>r.amount>0).map(r=>{
    const history=rows.filter(t=>t.category===r.category && t.date<r.date && t.amount>0).map(t=>t.amount).sort((a,b)=>a-b);
    const middle=Math.floor(history.length/2);
    const median=history.length%2?history[middle]:(history[middle-1]+history[middle])/2;
    return history.length>=5 && r.amount>=3*median ? {row:r,ratio:r.amount/median}:null;
  }).filter(Boolean).sort((a,b)=>b.ratio-a.ratio)[0];
  const forecast=elapsed>=7 && elapsed<daysIn(month) && total.count && rows.some(r=>r.date<=month+"-01")
    ? Math.round(total.spend*daysIn(month)/elapsed):null;
  return {now,before,limit,forecast,growth,merchant,total,outlier};
}

export function cardEstimates(rows,cards,amount,today,latest,history=rows) {
  const purchases=rows.filter(r=>r.amount>0 && !r.refunds && cards.get(r.payment.trim().toLowerCase())?.type==="Credit card").map(performanceRow);
  const cutoff=shiftMonth(latest.slice(0,7),-2);
  return breakdown(purchases,"payment").filter(g=>g.spend>0).map(g=>{
    const card=cards.get(g.name.trim().toLowerCase());
    const recent=summarize(purchases.filter(r=>r.payment===g.name && monthOf(r)>=cutoff));
    const remaining=remainingLimit(history,card,today);
    const ceiling=rewardCeiling(card,amount,remaining);
    const extra=Math.min(ceiling,Math.round(amount*g.cashback/g.spend));
    return {...g, rate:g.cashback/g.spend,recent,extra,remaining,terms:card.terms,
      days:card.day?cycleDates(card.day,today).daysLeft:null};
  }).sort((a,b)=>Number(b.count>=3)-Number(a.count>=3)||b.extra-a.extra||b.rate-a.rate||b.count-a.count);
}

export function simulate(total,selected,months,cut,flat,bestRate,estimate) {
  const fraction=selected.spend ? Math.min(1,cut/100+flat*months/selected.spend) : 0;
  const reduced=Math.round(selected.cashNet*fraction);
  const rewards=estimate ? estimate(1-fraction) : Math.round(Math.max(0,selected.spend*bestRate-selected.cashback)*(1-fraction));
  const saving=reduced+rewards;
  return {saving,rewards,reduced,after:total.cashNet-saving,annual:Math.round(saving*12/months)};
}
