import { breakdown, dayOf, monthOf, summarize, transaction } from "./analytics.js";

export const pad = n => String(n).padStart(2, "0");
export const monthLabel = m => new Date(m + "-01").toLocaleDateString("en-IN", { month: "short", year: "numeric", timeZone: "UTC" });
export const daysIn = m => new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5)), 0)).getUTCDate();
export function shiftMonth(m, n) {
  const date = new Date(m + "-01");
  date.setUTCMonth(date.getUTCMonth() + n);
  return date.toISOString().slice(0, 7);
}
export function compareRange(rows, [start, end]) {
  const day = 86400000;
  const priorEnd = Date.parse(start) - day;
  const priorStart = priorEnd - (Date.parse(end) - Date.parse(start));
  const iso = ms => new Date(ms).toISOString().slice(0,10);
  const previous = [iso(priorStart), iso(priorEnd)];
  const between = (a,b) => rows.filter(row => row.date >= a && row.date <= b);
  const prior = previous[0] < rows.at(-1)?.date ? [] : between(...previous);
  return { ...compareGroups(between(start, end), prior), previous };
}

export function comparison(rows, month, asOf) {
  const previous = shiftMonth(month, -1);
  const limit = month === asOf.slice(0, 7) && Number(asOf.slice(8)) < daysIn(month)
    ? Math.min(Number(asOf.slice(8)), daysIn(previous)) : 31;
  const group = m => rows.filter(row => monthOf(row) === m && dayOf(row) <= limit);
  return { ...compareGroups(group(month), group(previous)), previous, limit };
}

function compareGroups(current, prior) {
  const before = new Map(breakdown(prior, "category").map(item => [item.name, item.spend]));
  const changes = breakdown(current, "category").map(item => ({
    ...item, change: item.spend - (before.get(item.name) ?? 0),
  })).sort((a, b) => b.change - a.change);
  return { current: summarize(current), prior: summarize(prior), increase: changes[0] };
}

export function calendar(rows, start, end) {
  const totals = new Map(breakdown(rows, "date").map(item => [item.name, item.spend]));
  let quiet = 0, streak = 0, longest = 0;
  const days = [];
  for (let time = Date.parse(start); time <= Date.parse(end); time += 86400000) {
    const date = new Date(time).toISOString().slice(0, 10);
    const spend = totals.get(date) ?? 0;
    if (!spend) {
      quiet++;
      longest = Math.max(longest, ++streak);
    } else streak = 0;
    days.push({ date, spend });
  }
  return { days, quiet, longest, peak: days.reduce((a, b) => b.spend > a.spend ? b : a, { spend: 0 }) };
}

export function recurring(rows, asOf) {
  return paymentPatterns(rows, asOf).active;
}

function regularWindow(entries) {
  if (entries.length !== 3 || new Set(entries.map(monthOf)).size !== 3) return null;
  const days = entries.map(dayOf).sort((a,b) => a-b);
  return days[2] - days[0] <= 10 ? days[1] : null;
}

export function paymentPatterns(rows, asOf) {
  const groups = new Map();
  for (const row of rows) {
    if (!row.amount || row.date > asOf) continue;
    const key = JSON.stringify([row.category, row.description.toLowerCase()]);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  const active = [], review = [];
  const month = asOf.slice(0, 7);
  for (const entries of groups.values()) {
    const history = entries.sort((a,b) => b.date.localeCompare(a.date));
    const last = history[0];
    const latest = monthOf(last);
    const windowEnding = end => {
      const start = shiftMonth(end, -2);
      return history.filter(r => monthOf(r) >= start && monthOf(r) <= end);
    };
    const recent = windowEnding(latest);
    const typicalDay = regularWindow(recent);
    const scheduled = typicalDay && latest >= shiftMonth(month, -1);
    if (!scheduled) {
      // Interrupted runs are useful for review, but never forecast a charge.
      const lastSix = history.filter(r => monthOf(r) >= shiftMonth(month, -5));
      if (lastSix.length < 3 || new Set(lastSix.map(monthOf)).size !== lastSix.length) continue;
      if (![1,2,3].some(n => regularWindow(windowEnding(shiftMonth(month, -n))))) continue;
    }
    const next = shiftMonth(latest, 1);
    const amount = transaction(last).spend;
    const prior = transaction(history[1]).spend;
    const firstMonth = monthOf(history.at(-1));
    const missingMonths = [];
    const end = scheduled || latest === month ? latest : shiftMonth(month, -1);
    for (let cursor = firstMonth; cursor <= end; cursor = shiftMonth(cursor, 1)) {
      if (!history.some(row => monthOf(row) === cursor)) missingMonths.push(cursor);
    }
    const bill = { name: last.description, category: last.category, amount, change: amount - prior, history, missingMonths };
    if (scheduled) {
      active.push({ ...bill, fixed: recent.every(row => transaction(row).spend === amount),
        due: next + "-" + pad(Math.min(typicalDay, daysIn(next))) });
    } else if (missingMonths.some(m => m >= shiftMonth(month, -2))) review.push(bill);
  }
  return { active: active.sort((a,b) => a.due.localeCompare(b.due)), review };
}

export function budgetStats(spend, limit, elapsed, days) {
  const remaining = limit - spend;
  return { remaining, daily: elapsed < days ? Math.max(0, remaining) / (days - elapsed) : null,
    projected: elapsed ? Math.round(spend / elapsed * days) : null };
}
