import { performanceRow } from "./cardDetails.js";
import { breakdown } from "./analytics.js";

export const rateOf = group => group.spend ? group.cashback / group.spend : -1;

export function mostUsedCard(sources, cards) {
  const ranked = sources.filter(g => g.name !== "—" && g.spend > 0)
    .sort((a,b) => b.count - a.count || b.spend - a.spend || a.name.localeCompare(b.name));
  return ranked.find(g => {
    const type = cards.get(g.name.trim().toLowerCase())?.type;
    return type === "Credit card" || type === "Debit card";
  }) ?? ranked[0];
}

export function cardSuggestions(rows, minimum = 3) {
  const purchases = rows.filter(row => row.amount > 0 && row.subType &&
    !/^others?$/i.test(row.subType) && row.payment !== "Pay Balance");
  return categoryRates(purchases, "subType", minimum)
    .filter(({ sources }) => sources.length > 1 && sources[0].cashback > 0)
    .map(({ name, sources }) => ({
      name,
      leaders: sources.filter(source => rateOf(source) === rateOf(sources[0])),
      compared: sources.length,
    }));
}

export function rankSources(rows, order = "spend") {
  const value = order === "rate" ? rateOf : group => group[order];
  return breakdown(rows, "payment").sort((a, b) => value(b) - value(a) || b.spend - a.spend);
}

export function categoryRates(rows, field, minimum) {
  const buckets = new Map();
  for (const row of rows) {
    const label = row[field];
    if (!label || label === "—" || !row.payment || row.payment === "—") continue;
    if (!buckets.has(label)) buckets.set(label, []);
    buckets.get(label).push(row);
  }
  return Array.from(buckets, ([name, entries]) => {
    const sources = rankSources(entries.map(performanceRow), "rate").filter(g => g.spend > 0 && g.count >= minimum);
    return { name, sources, spend: sources.reduce((sum, g) => sum + g.spend, 0) };
  }).filter(group => group.sources.length).sort((a,b) => b.spend - a.spend);
}
