import { breakdown, summarize } from "../analytics.js";
import { calendar, daysIn, shiftMonth } from "../reports.js";

function previousWindow(period, end) {
  if (period.length===4) {
    const year=String(Number(period)-1);
    const last=year+end.slice(4);
    return [year+"-01-01",last.endsWith("02-29") ? year+"-02-28" : last];
  }
  const prior=shiftMonth(period,-1);
  const day=Number(end.slice(8));
  const cutoff=day===daysIn(period)?daysIn(prior):Math.min(day,daysIn(prior));
  return [prior+"-01",prior+"-"+String(cutoff).padStart(2,"0")];
}

export function wrappedStats(rows, credits, period) {
  const inPeriod=r=>r.date.startsWith(period);
  const entries=rows.filter(inPeriod);
  if(!entries.length) return null;
  const total=summarize(entries,credits.filter(inPeriod));
  const start=period.length===4?period+"-01-01":period+"-01";
  const finish=period.length===4?period+"-12-31":period+"-"+daysIn(period);
  const first=rows.at(-1).date>start?rows.at(-1).date:start;
  const end=rows[0].date<finish?rows[0].date:finish;
  const {peak,longest,quiet,days}=calendar(entries,first,end);
  const merchant=breakdown(entries.filter(r=>r.merchant && r.merchant!=="—"),"merchant")
    .sort((a,b)=>b.count-a.count)[0];
  const categories=breakdown(entries,"category");
  const card=breakdown(entries.filter(r=>r.reward),"payment")
    .filter(c=>c.issuer>0).sort((a,b)=>b.issuer-a.issuer)[0];
  const [from,to]=previousWindow(period,end);
  const before=rows.filter(r=>r.date>=from && r.date<=to);
  let improvement;
  if(first===start && rows.at(-1).date<=from && before.length) {
    const current=new Map(categories.map(c=>[c.name,c.spend]));
    improvement=breakdown(before,"category")
      .map(c=>({name:c.name,drop:c.spend-(current.get(c.name)||0),from,to}))
      .filter(c=>c.drop>0).sort((a,b)=>b.drop-a.drop)[0];
  }
  const personality=total.count<3 ? ["Just getting started","A few more purchases will reveal your patterns."]
    : merchant && merchant.count>=total.count/2 ? ["The regular","At least half your purchases were at one merchant."]
    : categories[0].spend>total.spend/2 ? ["The specialist","One category accounted for over half your spending."]
    : quiet>=days.length/2 ? ["The planner","At least half your recorded days were spend-free."]
    : ["The explorer","Your purchases were spread across categories and merchants."];
  return {total,peak,longest,quiet,merchant,category:categories[0],card,improvement,personality,first,end};
}
