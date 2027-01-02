import { breakdown, dayOf, monthOf, summarize, transaction } from "../analytics.js";
import { calendar, daysIn, pad, paymentPatterns, shiftMonth } from "../reports.js";
import { monthRows } from "./discovery.js";
import { classification } from "../spendingInsights.js";

const sum = list => list.reduce((a,b)=>a+b,0);
const mean = list => list.length ? Math.round(sum(list)/list.length) : null;
const median = list => {
  const values=[...list].sort((a,b)=>a-b);
  return (values[Math.floor(values.length/2)]+values[Math.floor((values.length-1)/2)])/2;
};

export function annualGrid(rows,year,category="") {
  const entries=rows.filter(r=>r.date.startsWith(year) && (!category || r.category===category));
  const totals=new Map(breakdown(entries,"date").map(g=>[g.name,g]));
  const first=rows.at(-1)?.date, last=rows[0]?.date;
  const work=[], weekend=[];
  const months=Array.from({length:12},(_,i)=>{
    const month=year+"-"+pad(i+1);
    return Array.from({length:daysIn(month)},(_,j)=>{
      const date=month+"-"+pad(j+1);
      const covered=date>=first && date<=last;
      const weekday=(new Date(date).getUTCDay()+6)%7;
      const stats=totals.get(date) || {spend:0,cashback:0,count:0};
      if(covered) (weekday>=5?weekend:work).push(stats.spend);
      return {...stats,date,covered,weekday};
    });
  });
  return {months,weekdays:mean(work),weekends:mean(weekend),quiet:[...work,...weekend].filter(v=>!v).length};
}

export function merchantAlerts(rows,month) {
  const history=new Map(), alerts=[];
  for(const row of rows.slice().reverse()){
    if(!row.merchant || row.amount<=0 || monthOf(row)>month) continue;
    const key=JSON.stringify([row.owner,row.merchant]);
    const previous=history.get(key) || [];
    const spend=transaction(row).spend;
    if(monthOf(row)===month){
      const earlier=previous.filter(p=>p.date<row.date).map(p=>p.spend);
      if(earlier.length>=5){
        const typical=median(earlier);
        if(typical>0 && spend>=3*typical) alerts.push({row,typical,spend});
      }
    }
    previous.push({date:row.date,spend});
    history.set(key,previous);
  }
  return alerts.sort((a,b)=>b.spend/b.typical-a.spend/a.typical);
}

export function monthReport(rows,credits,month) {
  const last=rows[0].date, first=rows.at(-1).date;
  const end=month===last.slice(0,7)?last:month+"-"+daysIn(month);
  const start=first>month+"-01"?first:month+"-01";
  const history=rows.filter(r=>r.date<=end);
  const entries=monthRows(history,month);
  const total=summarize(entries,monthRows(credits,month));
  const previous=shiftMonth(month,-1);
  const partial=Number(end.slice(8))<daysIn(month);
  const through=partial?Math.min(Number(end.slice(8)),daysIn(previous)):31;
  const ranges=[month,previous].map(m=>[m+"-01",m+"-"+pad(Math.min(through,daysIn(m)))]);
  const [now,before]=ranges.map(([a,b])=>{
    const inRange=r=>r.date>=a && r.date<=b;
    return summarize(rows.filter(inRange),credits.filter(inRange));
  });
  const comparable=first<=ranges[1][0] && before.count>0 && now.count>0;
  const differences=new Map();
  ranges.forEach(([a,b],i)=>{
    for(const g of breakdown(rows.filter(r=>r.date>=a && r.date<=b),"category"))
      differences.set(g.name,(differences.get(g.name)||0)+(i?-1:1)*g.spend);
  });
  const changes=[...differences].sort((a,b)=>b[1]-a[1]);
  const bills=paymentPatterns(history,end).active;
  const upcoming=bills.filter(b=>b.due>end && b.due.startsWith(month));
  const due=sum(upcoming.map(b=>b.amount));
  // Estimate remaining flexible purchases separately so rent and other bills
  // already paid this month are never extrapolated a second time.
  const scheduled=new Set(bills.flatMap(b=>b.history));
  const trailing=Array.from({length:6},(_,i)=>shiftMonth(month,-i-1))
    .filter(m=>m+"-01">=first && history.some(r=>monthOf(r)===m));
  const tails=trailing.slice(0,3).map(m=>summarize(history.filter(r=>
    monthOf(r)===m && dayOf(r)>Number(end.slice(8)) && !scheduled.has(r))).spend);
  const forecast=partial && tails.length>=2 ? total.spend+due+mean(tails) : null;
  const lifestyle=trailing.slice(0,6).map(m=>summarize(monthRows(history,m).filter(r=>classification(r)==="Discretionary")).spend);
  const days=calendar(entries,start,end);
  const record=calendar(history,first,end).longest;
  return {entries,total,end,start,history,previous,now,before,ranges,comparable,changes,
    bills,upcoming,due,forecast,tailMonths:tails.length,days,record,
    lifestyle:lifestyle.length===6 && trailing[5]===shiftMonth(month,-6)
      ? [mean(lifestyle.slice(0,3)),mean(lifestyle.slice(3))] : null,
    merchants:breakdown(entries.filter(r=>r.merchant),"merchant"),
    sources:breakdown(entries,"payment"),alerts:merchantAlerts(history,month)};
}
