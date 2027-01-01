import { summarize } from "../analytics.js";
import { daysIn, shiftMonth } from "../reports.js";
import { labelOf } from "../explorer.js";

export function periodRange(mode, month) {
  if (mode === "year") return [month.slice(0,4)+"-01-01", month.slice(0,4)+"-12-31"];
  return [month+"-01", month+"-"+(mode === "half" ? 15 : daysIn(month))];
}

export function initialRanges(month, mode) {
  return [month, shiftMonth(month, mode === "year" ? -12 : -1)].map(m => periodRange(mode,m));
}

export function comparePeriods(rows, ranges, credits=[]) {
  return ranges.map(([start,end]) => {
    const entries = rows.filter(r => r.date >= start && r.date <= end);
    const payments = credits.filter(r=>r.date>=start && r.date<=end);
    return { start, end, entries, ...(payments.length ? {payments} : {}), ...summarize(entries,payments) };
  });
}

export function contributors(periods, field, metric) {
  const groups = new Map();
  for (const [index,period] of periods.entries()) {
    const includeCredits = metric==="cashNet" && ["category","subType"].includes(field);
    for (const row of includeCredits ? period.entries.concat(period.payments || []) : period.entries) {
      const name = labelOf(row, field);
      if (!groups.has(name)) groups.set(name,[[],[]]);
      groups.get(name)[index].push(row);
    }
  }
  return Array.from(groups, ([name, entries]) => {
    const values = entries.map(group => summarize(group)[metric]);
    return { name, values, change:values[0]-values[1] };
  }).sort((a,b)=>Math.abs(b.change)-Math.abs(a.change) || b.values[0]-a.values[0]);
}
