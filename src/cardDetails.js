import { summarize, transaction } from "./analytics.js";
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
    const rate = Number(String(item.cashbackRate ?? "").trim().replace(/%$/, ""));
    const paise = value => value != null && String(value).trim() && Number.isFinite(+value) && +value >= 0
      ? Math.round(+value * 100) : null;
    const limit = paise(item.cashbackLimit);
    const card = { name, type, day: valid ? day : null };
    if (rate > 0 && rate <= 100 && (limit === null || valid))
      card.terms = { rate, limit, base: paise(item.baseAmount) ?? 0 };
    cards.set(key(name), card);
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

// Money in paise. Never infer a reward that wasn't actually recorded.
export function rewardCeiling(card, spend, remaining = Infinity) {
  if (!card?.terms) return Infinity;
  const { rate, base, limit } = card.terms;
  if (spend <= base) return 0;
  return Math.min(Math.round(spend * rate / 100), limit ?? Infinity, remaining);
}

// Allocate once, before filtering. For same-day purchases use the sheet's
// transaction sequence, falling back to source order when it isn't supplied.
export function allocateRewards(rows, cards) {
  const usage = new Map();
  const result = rows.slice();
  const order = rows.map((row, i) => ({ row, i })).sort(({row:a},{row:b}) =>
    a.date.localeCompare(b.date) || (a.txnId && b.txnId && !a.txnId.startsWith("legacy-") && !b.txnId.startsWith("legacy-")
      ? a.txnId.localeCompare(b.txnId, "en", {numeric:true}) : 0));
  for (const {row, i} of order) {
    const card = cards.get(key(row.payment));
    if (!card?.terms) continue;
    const { spend, cashback } = transaction(row);
    const { limit, base } = card.terms;
    const cycle = limit === null ? null : cycleDates(card.day, row.date).end;
    const id = card.name + "|" + cycle;
    const used = usage.get(id) ?? 0;
    const available = limit === null ? Infinity : limit - used;
    const ceiling = rewardCeiling(card, spend);
    const issuer = Math.min(cashback, ceiling, available);
    if (cycle) usage.set(id, used + issuer);
    result[i] = {...row, reward: {card, issuer, merchant: cashback - issuer, cycle,
      belowBase: spend <= base && base > 0, capped: available < Math.min(cashback, ceiling)}};
  }
  return result;
}

// For performance comparisons only. Unknown terms retain historical cashback.
export function performanceRow(row) {
  if (!row.reward) return row;
  const {reward, ...purchase} = row;
  return {...purchase, cashback:reward.issuer / 100};
}

export function remainingLimit(rows, card, date) {
  if (card?.terms?.limit == null) return Infinity;
  const {end} = cycleDates(card.day,date);
  const used = rows.reduce((n,r) => r.reward?.cycle === end && r.reward.card.name === card.name
    ? n + r.reward.issuer : n, 0);
  return card.terms.limit - used;
}

// Reserve the existing card's actual earnings before allocating hypothetical
// rewards to other purchases. Share available capacity across categories.
export function estimateSwitch(entries, history, target, balances = new Map(), fraction = 1) {
  const card = history.find(r => r.payment === target.name && r.reward)?.reward.card;
  const rate = target.cashback / target.spend;
  let extra = 0;
  const improved = [];
  for (const row of entries) {
    if (row.refunds || row.payment === target.name) continue;
    const spend = Math.round(transaction(row).spend * fraction);
    const current = Math.round(transaction(performanceRow(row)).cashback * fraction);
    const cycle = card?.terms.limit != null ? cycleDates(card.day,row.date).end : "";
    const id = target.name + "|" + cycle;
    const left = balances.get(id) ?? remainingLimit(history,card,row.date);
    const possible = Math.min(Math.round(spend * rate),rewardCeiling(card,spend,left));
    if (possible <= current) continue;
    balances.set(id,left - possible);
    extra += possible - current;
    improved.push(row);
  }
  return { extra, entries:improved };
}
