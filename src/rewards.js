import { summarize, transaction } from "./analytics.js";

export const rewardLabels = {cashback:"Total cashback", issuer:"Card cashback", merchantBonus:"Merchant bonus", unsplit:"Unsplit cashback"};

export function rewardValue(row, metric) {
  if (metric === "issuer") return row.reward?.issuer ?? 0;
  if (metric === "merchantBonus") return row.reward?.merchant ?? 0;
  if (metric === "unsplit" && row.reward) return 0;
  return transaction(row).cashback;
}

export function rewardStats(rows, metric="cashback") {
  const totals = summarize(rows);
  const earned = [], missed = [];
  for (const row of rows) (rewardValue(row,metric)>0 ? earned : missed).push(row);
  const rewardedSpend = summarize(earned).spend;
  return {...totals, issuer:totals.issuer ?? 0, merchantBonus:totals.merchantBonus ?? 0,
    unsplit:totals.unsplit ?? totals.cashback, earned, missed, rewardedSpend,
    missedSpend:totals.spend-rewardedSpend};
}

export function rewardGroups(rows, field, metric="cashback", sort=metric) {
  const groups = new Map();
  for (const row of rows) {
    const name = field==="month" ? row.date.slice(0,7) : row[field] || "Unspecified";
    if (!groups.has(name)) groups.set(name,[]);
    groups.get(name).push(row);
  }
  return Array.from(groups,([name,entries])=>({name,entries,...rewardStats(entries,metric)}))
    .sort((a,b)=>field==="month" ? b.name.localeCompare(a.name) : b[sort]-a[sort] || b.spend-a.spend);
}

export function limitProgress(item) {
  const {limit,rate,base} = item.terms;
  if (limit === null) return null;
  const used = item.issuer ?? 0;
  const left = Math.max(0,limit-used);
  return {used,left,ratio:limit ? used/limit : 0,
    eligibleSpend:left ? Math.max(base+1,Math.ceil(left*100/rate)) : 0};
}
