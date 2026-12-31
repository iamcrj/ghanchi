import { breakdown, summarize } from "./analytics.js";
import { calendar, daysIn, pad, shiftMonth } from "./reports.js";

export function offsetDate(date, days) {
  return new Date(Date.parse(date) + days * 86400000).toISOString().slice(0,10);
}

export const between = (rows, start, end) => rows.filter(r => r.date >= start && r.date <= end);

export function reportPeriod(period, first, last, custom) {
  if (period === "custom") return custom;
  if (period === "30" || period === "90") {
    const start = offsetDate(last, 1 - Number(period));
    return [start < first ? first : start,last];
  }
  if (!period) return [first,last];
  if (period.length===4) return [first > period+"-01-01" ? first : period+"-01-01",
    last < period+"-12-31" ? last : period+"-12-31"];
  const start = period + "-01", end = period + "-" + daysIn(period);
  return [start < first ? first : start, end > last ? last : end];
}

// All-time summaries retain a separate latest-month comparison.
export function comparisonWindows(period, start, end, first) {
  let previousStart, previousEnd;
  if (period === "custom" || period === "30" || period === "90") {
    const length = (Date.parse(end) - Date.parse(start)) / 86400000 + 1;
    previousEnd = offsetDate(start,-1);
    previousStart = offsetDate(start,-length);
  } else {
    const month = end.slice(0,7);
    const previous = shiftMonth(month,-1);
    start = month + "-01";
    previousStart = previous + "-01";
    const day = Number(end.slice(8));
    const complete = day === daysIn(month);
    const cutoff = Math.min(day,daysIn(previous));
    if (!complete) end = month + "-" + pad(cutoff);
    previousEnd = previous + "-" + pad(complete ? daysIn(previous) : cutoff);
  }
  return { start, end, previousStart, previousEnd, available:previousStart >= first };
}

export function spendingChanges(current, prior, field) {
  const totals = rows => new Map(breakdown(rows, field).map(g => [g.name,g.spend]));
  const after = totals(current), before = totals(prior);
  return [...new Set([...after.keys(),...before.keys()])].map(name => {
    const spend = after.get(name) ?? 0;
    const previous = before.get(name) ?? 0;
    return { name, spend, previous, change:spend-previous };
  }).filter(g => g.change).sort((a,b) => Math.abs(b.change)-Math.abs(a.change));
}

export function dailyStats(rows,start,end) {
  const result = calendar(rows,start,end);
  const weekdays = Array.from({length:7}, () => ({spend:0,count:0}));
  for (const day of result.days) {
    const index = (new Date(day.date).getUTCDay()+6)%7;
    weekdays[index].spend += day.spend;
    weekdays[index].count++;
  }
  const average = days => {
    const count = days.reduce((n,d) => n+d.count,0);
    return count ? Math.round(days.reduce((n,d) => n+d.spend,0)/count) : null;
  };
  return {...result, averages:weekdays.map(d => average([d])),
    weekday:average(weekdays.slice(0,5)), weekend:average(weekdays.slice(5))};
}

export function merchantGroups(rows) {
  const groups = new Map();
  for (const row of rows) {
    const name = row.merchant || row.notes || row.description || "Unspecified";
    if (!groups.has(name)) groups.set(name,[]);
    groups.get(name).push(row);
  }
  return [...groups].map(([name,entries]) => {
    const totals = summarize(entries);
    return {name, entries, ...totals, rate: totals.spend ? totals.cashback/totals.spend : -1};
  }).sort((a,b) => b.spend-a.spend);
}
