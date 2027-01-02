import { dayOf, monthOf, spendingOptions, transaction, summarize, breakdown } from "../analytics.js";
import { shiftMonth, daysIn } from "../reports.js";
import { dimensions, labelOf } from "../explorer.js";

export const empty = { month: "", category: "", payment: "", subType: "", merchant: "" };
export const keys = Object.keys(dimensions);
export function subset(rows, filters) {
  const selected = selectedValues(filters);
  return rows.filter(r => keys.every(k => !selected[k].length || selected[k].includes(labelOf(r,k))));
}

export function matchingCredits(credits, filters) {
  const selected = selectedValues(filters);
  if (selected.payment.length || selected.merchant.length) return [];
  return subset(credits, filters);
}

export function selectedValues(filters) {
  return Object.fromEntries(keys.map(k => {
    const value=filters[k];
    return [k, Array.isArray(value) ? value : value ? [value==="—" ? "Unspecified" : value] : []];
  }));
}

// Keep single-value report filters compatible with older links and empty selections falsy.
export function withSelections(filters, selected) {
  return {...filters,...Object.fromEntries(keys.map(k=>[k,selected[k].length>1 ? selected[k] : selected[k][0] || ""]))};
}
export function overviewFilters(rows, filters) {
  return { ...filters, year: filters.month.slice(0, 4) || (filters.year ?? rows[0]?.date.slice(0, 4) ?? "") };
}

// An older selection already represents a completed month.
export function recapMonth(month, latestDate) {
  return month && month === latestDate?.slice(0, 7) ? shiftMonth(month, -1) : month;
}

export function periodRows(rows, filters) {
  if(filters.window)return rows.filter(r=>r.date>=filters.window.start && r.date<=filters.window.end);
  const prefix = filters.month || filters.year;
  return prefix ? rows.filter(row => row.date.startsWith(prefix)) : rows;
}

export function filterOptions(rows, filters) {
  if (filters.year === undefined) return spendingOptions(rows, filters);
  const years = [...new Set(subset(rows, filters).map(row => row.date.slice(0, 4)))];
  const scoped = periodRows(rows, {year: filters.year});
  return {...spendingOptions(scoped, filters), year: years};
}

export function changeFilter(filters, key, value) {
  if (key === "year") return {...filters, year: value, month: ""};
  if (key === "month" && value && filters.year !== undefined)
    return {...filters, year: value.slice(0, 4), month: value};
  return {...filters, [key]: value};
}

export function ledgerFilters(filters, extra = {}) {
  return {
    period: filters.window ? "" : filters.month,
    ...selectedValues(filters),
    ...(filters.window && !extra.period && !extra.start && !extra.end ? {start:filters.window.start,end:filters.window.end,quick:filters.window.label.toLowerCase()} : {}),
    ...extra,
    ...(filters.year && !filters.window && !filters.month && !extra.period
      ? {start: extra.start || filters.year + "-01-01", end: extra.end || filters.year + "-12-31"}
      : {}),
  };
}
export function recent(rows, latest) {
  if (!latest) return [];
  const start = new Date(Date.parse(latest) - 29 * 86400000).toISOString().slice(0, 10);
  return rows.filter((r) => r.date >= start);
}
export function monthsBack(rows, end) {
  if (!end) return [];
  return Array.from({ length: 6 }, (_, i) => shiftMonth(end, i - 5)).map((month) => {
    const items = rows.filter((r) => monthOf(r) === month);
    return { month, ...summarize(items), groups: breakdown(items, "category") };
  });
}
export function pace(rows, month, asOf, metric = "cashNet") {
  if (!month || !asOf) return null;
  const previous = shiftMonth(month, -1);
  const last = month === asOf.slice(0, 7) ? Number(asOf.slice(8)) : daysIn(month);
  const limit = Math.min(last, daysIn(previous));
  function series(key, end) {
    const items = rows.filter((r) => monthOf(r) === key && dayOf(r) <= end);
    const values = Array(end + 1).fill(0);
    for (const row of items) values[dayOf(row)] += transaction(row)[metric];
    for (let i = 1; i < values.length; i++) values[i] += values[i - 1];
    return { values, items };
  }
  const a = series(month, last),
    b = series(previous, limit);
  const before = b.values[limit],
    change = a.values[limit] - before;
  const comparable = !!b.items.length && !!a.items.some((r) => dayOf(r) <= limit);
  return {
    a: a.values,
    b: b.values,
    previous,
    limit,
    change,
    comparable,
    ratio: comparable && before > 0 ? change / before : null,
  };
}

// Use precisely the dates and metric behind the summary comparison, including
// categories which disappeared entirely in the newer period.
export function categoryChanges(rows, month, { previous, limit }, metric) {
  const changes = new Map();
  for (const row of rows) {
    const period = monthOf(row);
    if (dayOf(row) > limit || (period !== previous && period !== month)) continue;
    const name = labelOf(row, "category");
    const amount = transaction(row)[metric];
    changes.set(name, (changes.get(name) || 0) + (period === month ? amount : -amount));
  }
  return Array.from(changes, ([name, delta]) => ({ name, delta })).sort(
    (a, b) => Math.abs(b.delta) - Math.abs(a.delta),
  );
}
