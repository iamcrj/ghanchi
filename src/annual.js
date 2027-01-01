import { reportRows, breakdown, monthly, summarize, transaction } from "./analytics.js";
import { calendar } from "./reports.js";

// Compare only dates within both years' recorded ranges, skipping months
// absent from either year. Rows arrive newest first.
export function annualComparison(rows, year) {
  const current = rows.filter(row => row.date.startsWith(year));
  const prior = rows.filter(row => row.date.startsWith(String(Number(year) - 1)));
  if (!current.length || !prior.length) return null;
  const day = row => row.date.slice(5);
  const start = [day(current.at(-1)), day(prior.at(-1))].sort()[1];
  const end = [day(current[0]), day(prior[0])].sort()[0];
  const inRange = row => day(row) >= start && day(row) <= end;
  const a = current.filter(inRange), b = prior.filter(inRange);
  const month = row => row.date.slice(5,7);
  const before = new Set(b.map(month));
  const shared = new Set(a.map(month).filter(m => before.has(m)));
  if (!shared.size) return null;
  const sum = entries => summarize(entries.filter(row => shared.has(month(row))));
  return { current:sum(a), prior:sum(b), start, end, months:[...shared].sort() };
}

export function annualStats(entries,credits=[]) {
  const totals = summarize(entries,credits);
  const months = monthly(reportRows(entries,credits));
  const first = entries.at(-1).date, last = entries[0].date;
  const days = calendar(entries, first, last);
  const purchases = entries.map(transaction);
  const max = (list, key) => list.reduce((a,b) => a[key] >= b[key] ? a : b);
  return {
    totals, months, first, last, days,
    topCategory: breakdown(entries, "category")[0],
    largest: max(purchases,"spend"), reward: max(purchases,"cashback"),
    highest: max(months,"spend"), lowest: months.reduce((a,b) => a.spend <= b.spend ? a : b),
    best: max(months,"cashback"),
  };
}
