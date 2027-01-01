import { breakdown, dayOf, monthOf, summarize, transaction } from "./analytics.js";
import { daysIn, paymentPatterns, shiftMonth } from "./reports.js";

const fields = ["date","merchant","notes","category","subType","payment","spend","cashback","refunds"];
const amounts = ["spend","cashback","refunds","cashNet"];

// Never infer an edit from a row position or an ambiguous ID.
export function refreshChanges(before, after, oldCredits=[], newCredits=[]) {
  const unreliable = new Set();
  function index(rows) {
    const map = new Map();
    for (const row of rows) {
      const id = row.txnId;
      if (!id || id.startsWith("legacy-") || map.has(id)) unreliable.add(id);
      map.set(id,row);
    }
    return map;
  }
  const prior=index(before), current=index(after);
  const added=[], removed=[], edited=[];
  for (const row of after) {
    if (unreliable.has(row.txnId)) continue;
    const old=prior.get(row.txnId);
    if (!old) { added.push(row); continue; }
    const a=transaction(old), b=transaction(row);
    const changes=fields.filter(k=>amounts.includes(k)?a[k]!==b[k]:old[k]!==row[k]);
    if (changes.length) edited.push({row,old,changes});
  }
  for (const row of before) {
    if (!unreliable.has(row.txnId) && !current.has(row.txnId)) removed.push(row);
  }
  const previous=summarize(before,oldCredits), next=summarize(after,newCredits);
  const delta=Object.fromEntries(amounts.map(k=>[k,next[k]-previous[k]]));
  const creditsChanged=JSON.stringify(oldCredits)!==JSON.stringify(newCredits);
  if (creditsChanged) delta.paidBack=(next.paidBack||0)-(previous.paidBack||0);
  return {added,removed,edited,delta,unreliable:unreliable.size>0,count:added.length+removed.length+edited.length+Number(creditsChanged)};
}

function buckets(rows, key) {
  const result=new Map();
  for (const row of rows) {
    const name=key(row);
    if (!result.has(name)) result.set(name,[]);
    result.get(name).push(row);
  }
  return result;
}

export function behaviour(rows, month, scope=month) {
  const purchases=rows.filter(r=>r.amount>0 && monthOf(r)<=month);
  const current=purchases.filter(r=>r.date.startsWith(scope));
  const total=summarize(current).spend;
  const small=[50,100,250,500].map(limit=>{
    const entries=current.filter(r=>transaction(r).spend<=limit*100);
    return {limit,entries,...summarize(entries)};
  });
  const top=breakdown(current.filter(r=>r.merchant),"merchant").slice(0,5);
  const frequency=Array.from(buckets(current,r=>r.subType||r.category),([name,entries])=>({
    name,entries,days:new Set(entries.map(r=>r.date)).size,...summarize(entries)
  })).sort((a,b)=>b.count-a.count || b.spend-a.spend);
  const clusters=Array.from(buckets(current,r=>r.date),([date,entries])=>({
    date,entries,...summarize(entries)
  })).filter(g=>g.count>=3).sort((a,b)=>b.count-a.count || b.spend-a.spend);
  if (scope!==month) return {total,small,top,frequency,clusters,categories:[]};
  // Use the same calendar cutoff in every month, including partial months.
  const months=Array.from({length:6},(_,i)=>shiftMonth(month,i-5));
  const cutoff=Math.min(...months.map(daysIn),rows.length && monthOf(rows[0])===month?dayOf(rows[0]):31);
  const history=purchases.filter(r=>months.includes(monthOf(r)) && dayOf(r)<=cutoff);
  const observed=months.filter(m=>history.some(r=>monthOf(r)===m));
  const categories=Array.from(buckets(history,r=>r.category),([name,entries])=>{
    const totals=observed.map(m=>summarize(entries.filter(r=>monthOf(r)===m)).spend);
    const average=totals.reduce((a,b)=>a+b,0)/totals.length;
    const deviation=Math.sqrt(totals.reduce((n,v)=>n+(v-average)**2,0)/totals.length);
    const [a,b,c]=totals.slice(-3);
    return {name,entries,totals,variation:average?deviation/average:0,
      rising:observed.slice(-3).join()===months.slice(-3).join() && a>0 && a<b && b<c};
  }).sort((a,b)=>b.variation-a.variation);
  const bills=paymentPatterns(purchases,month+"-31").active.filter(b=>monthOf(b.history[0])===month && b.change>0);
  return {total,small,top,frequency,clusters,cutoff,observed,categories,bills};
}

export function milestones(entries) {
  let gross=0, cashback=0;
  const reached=[];
  const targets=[["spend",10000000],["cashback",1000000]];
  for (const row of [...entries].sort((a,b)=>a.date.localeCompare(b.date))) {
    const t=transaction(row);
    gross+=t.spend;
    cashback+=t.cashback;
    for (const [metric,target] of targets) {
      if ((metric==="spend"?gross:cashback)>=target && !reached.some(m=>m.metric===metric))
        reached.push({metric,target,date:row.date});
    }
  }
  const favourite=breakdown(entries.filter(r=>r.merchant && r.amount>0),"merchant").sort((a,b)=>b.count-a.count)[0];
  const best=breakdown(entries.filter(r=>r.reward?.issuer>0 && r.reward.card.type.endsWith("card")),"payment")
    .sort((a,b)=>b.issuer-a.issuer)[0];
  return {reached,favourite,best};
}
