import { performanceRow } from "./cardDetails.js";
import { breakdown, dayOf, monthOf, summarize, transaction } from "./analytics.js";
import { daysIn, pad, shiftMonth } from "./reports.js";

export function monthDays(month, latest) {
  return month === monthOf(latest) ? dayOf(latest) : daysIn(month);
}

export function comparison(rows, month, latest, category = "", credits = []) {
  const previous = shiftMonth(month, -1);
  const days = Math.min(monthDays(month, latest), daysIn(previous));
  const end = month + "-" + pad(days);
  const history = rows.filter(r => r.date < month);
  const known = new Set(history.map(r => r.merchant));
  const scoped = rows.filter(r => (!category || r.category === category) && dayOf(r) <= days);
  const current = scoped.filter(r => monthOf(r) === month);
  const before = scoped.filter(r => monthOf(r) === previous);
  const payments = credits.filter(r=>(!category || r.category===category) && dayOf(r)<=days && [month,previous].includes(monthOf(r)));
  const now = summarize(current,payments.filter(r=>monthOf(r)===month));
  const then = summarize(before,payments.filter(r=>monthOf(r)===previous));
  const volume = then.count && now.count ? Math.round((now.count-then.count)*then.spend/then.count) : now.spend-then.spend;
  const effects = {
    frequency: volume,
    average: now.spend-then.spend-volume,
    cashback: then.cashback-now.cashback,
    refunds: then.refunds-now.refunds,
    ...(payments.length ? {paidBack:(then.paidBack||0)-(now.paidBack||0)} : {}),
  };
  const changes = new Map();
  for (const r of [...current,...before,...payments]) {
    const name = r.subType || r.category;
    changes.set(name, (changes.get(name) || 0) + (monthOf(r) === month ? 1 : -1)*transaction(r).cashNet);
  }
  const groups = [...changes].filter(([,v]) => v).sort((a,b) => Math.abs(b[1])-Math.abs(a[1]));
  const recurring = [];
  const singles = [];
  const key = r => JSON.stringify([r.category,r.description.toLowerCase()]);
  const seen = new Map();
  for (const r of rows) {
    if (r.date > end || !r.amount) continue;
    const id = key(r);
    if (!seen.has(id)) seen.set(id, []);
    seen.get(id).push(r);
  }
  for (const r of current) {
    if (!r.amount) continue;
    const matches = seen.get(key(r));
    if (matches.length === 1) singles.push(r);
    const recent = [month,previous,shiftMonth(month,-2)].map(m => matches.filter(t => monthOf(t) === m));
    if (recent.every(group => group.length === 1)) {
      const prior = recent[1][0];
      const diff = transaction(r).spend - transaction(prior).spend;
      if (diff > 0) recurring.push([r.description,diff]);
    }
  }
  return { previous, days, now, then, effects, groups, recurring,
    singles: singles.sort((a,b) => b.amount-a.amount),
    newcomers: breakdown(current.filter(r => r.merchant && !known.has(r.merchant)), "merchant") };
}

export function habits(rows, month, days) {
  const daily = Array(days).fill(0);
  const purchases = rows.filter(r => monthOf(r) === month && dayOf(r) <= days && r.amount > 0);
  for (const r of purchases) daily[dayOf(r)-1] += transaction(r).spend;
  let on = 0, off = 0, longestOn = 0, longestOff = 0;
  const weeks = [], weekend = [], weekday = [];
  daily.forEach((amount,i) => {
    const day = new Date(month + "-" + pad(i+1)).getUTCDay();
    (day === 0 || day === 6 ? weekend : weekday).push(amount);
    on = amount ? on+1 : 0;
    off = amount ? 0 : off+1;
    longestOn = Math.max(longestOn,on);
    longestOff = Math.max(longestOff,off);
    if (i%7 === 0) weeks.push({start:i+1,amount:0});
    weeks.at(-1).amount += amount;
    weeks.at(-1).end = i+1;
  });
  const mean = values => values.length ? values.reduce((a,b) => a+b,0)/values.length : null;
  return { daily, longestOn, longestOff, weekends:mean(weekend), weekdays:mean(weekday),
    quiet:daily.filter(v => !v).length, weeks, count:purchases.length,
    small:summarize(purchases.filter(r => r.amount < 200)) };
}

export function merchantProfile(rows, merchant) {
  const purchases = rows.filter(r => r.merchant === merchant).sort((a,b) => b.date.localeCompare(a.date));
  if (!purchases.length) return null;
  const first = purchases.at(-1).date, last = purchases[0].date;
  const months = (Number(last.slice(0,4))-Number(first.slice(0,4)))*12 + Number(last.slice(5,7))-Number(first.slice(5,7))+1;
  const sources = breakdown(purchases,"payment").sort((a,b) => b.count-a.count);
  const best = breakdown(purchases.filter(r => r.amount && !r.refunds && r.payment !== "—").map(performanceRow),"payment")
    .filter(s => s.cashback > 0).sort((a,b) => b.cashback/b.spend - a.cashback/a.spend)[0];
  const category = breakdown(purchases,"category")[0].name;
  const peers = breakdown(rows.filter(r => r.category === category && r.merchant), "merchant");
  const latest=rows.reduce((a,b)=>a.date>b.date?a:b);
  const month=monthOf(latest), previous=shiftMonth(month,-1);
  const days=Math.min(dayOf(latest),daysIn(previous));
  const frequency=rows.some(r=>r.date<=previous+"-01") ? {
    month, previous, days,
    current:purchases.filter(r=>monthOf(r)===month && dayOf(r)<=days).length,
    before:purchases.filter(r=>monthOf(r)===previous && dayOf(r)<=days).length
  } : null;
  return { name:merchant, frequency, purchases, ...summarize(purchases), last, months, source:sources[0], best, category, peers,
    gap: purchases.length > 1 ? (Date.parse(last)-Date.parse(first))/86400000/(purchases.length-1) : null,
    monthly: breakdown(purchases.map(r => ({...r,month:monthOf(r)})), "month").sort((a,b) => b.name.localeCompare(a.name)) };
}

const essentials = new Set(["Rent","Electricity","Gas","Maintenance","Petrol","Vehicle Service","Hospital","Medicines","Medical Tests","Online Groceries","Offline Groceries","Metro","Trains","Recharges"]);
const discretionary = new Set(["Food Delivery","Dining Out","Movies","Shows","OTT","Online Shopping","Offline Shopping"]);
export function classification(row) {
  return essentials.has(row.subType) ? "Essential" : discretionary.has(row.subType) ? "Discretionary" : "Unassigned";
}
export function split(rows) {
  return breakdown(rows.map(r => ({...r,group:classification(r)})), "group");
}
