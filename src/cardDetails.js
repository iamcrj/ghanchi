import { summarize } from "./analytics.js";
import { daysIn, pad, shiftMonth } from "./reports.js";

const types = new Map([
  ["credit card", "Credit card"], ["credit", "Credit card"],
  ["debit card", "Debit card"], ["debit", "Debit card"],
  ["bank", "Bank"], ["wallet", "Wallet"],
]);

const key = name => String(name ?? "").trim().toLowerCase();

export function cardDirectory(details) {
  const cards = new Map();
  if (!Array.isArray(details)) return cards;
  for (const item of details) {
    const name = String(item?.name ?? "").trim();
    const type = types.get(key(item?.type));
    if (!name || !type) continue;
    const day = Number(item.statementDate);
    const valid = type === "Credit card" && Number.isInteger(day) && day >= 1 && day <= 31;
    cards.set(key(name), { name, type, day: valid ? day : null });
  }
  return cards;
}

export function sourceTypes(rows, cards) {
  const groups = new Map();
  for (const row of rows) {
    const type = cards.get(key(row.payment))?.type || "Unclassified";
    if (!groups.has(type)) groups.set(type, []);
    groups.get(type).push(row);
  }
  return Array.from(groups, ([type, entries]) => ({
    type, sources: [...new Set(entries.map(r => r.payment))], ...summarize(entries),
  })).sort((a,b) => b.spend - a.spend);
}

const close = (month, day) => month + "-" + pad(Math.min(daysIn(month), day));

export function cycleDates(day, today, offset = 0) {
  const month = today.slice(0, 7);
  const ending = shiftMonth(month, offset + (today > close(month, day) ? 1 : 0));
  const end = close(ending, day);
  const previous = close(shiftMonth(ending, -1), day);
  const start = new Date(Date.parse(previous) + 86400000).toISOString().slice(0, 10);
  return { start, end, daysLeft: (Date.parse(end) - Date.parse(today)) / 86400000 };
}

export function statements(rows, cards, today, offset = 0) {
  const byCard = new Map();
  for (const row of rows) {
    const name = key(row.payment);
    if (!byCard.has(name)) byCard.set(name, []);
    byCard.get(name).push(row);
  }
  return Array.from(cards).filter(([,card]) => card.day).map(([name, card]) => {
    const dates = cycleDates(card.day, today, offset);
    const entries = (byCard.get(name) || []).filter(r =>
      r.date >= dates.start && r.date <= dates.end && r.date <= today);
    return { ...card, ...dates, ...summarize(entries), sources: [...new Set(entries.map(r => r.payment))] };
  }).sort((a,b) => a.end.localeCompare(b.end) || b.spend - a.spend);
}
