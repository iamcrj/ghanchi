const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
export const format = paise => currency.format(paise / 100);
export const percent = (part, total) => total ? (100 * part / total).toFixed(1) + "%" : "—";
export const monthOf = row => row.date.slice(0, 7);
export const dayOf = row => Number(row.date.slice(8));

export function transaction(row) {
  const spend = Math.round(row.amount * 100);
  const cashback = Math.round((row.cashback ?? 0) * 100);
  const refunds = Math.round((row.refunds ?? 0) * 100);
  return {
    row,
    spend,
    cashback,
    refunds,
    net: spend - cashback,
    cashNet: spend - cashback - refunds,
    rate: spend ? cashback / spend : null,
  };
}

export function summarize(rows) {
  let spend = 0;
  let cashback = 0;
  let refunds = 0;
  for (const row of rows) {
    const amounts = transaction(row);
    spend += amounts.spend;
    cashback += amounts.cashback;
    refunds += amounts.refunds;
  }
  return { spend, cashback, refunds, net: spend - cashback, cashNet: spend - cashback - refunds, count: rows.length };
}

export function breakdown(rows, field) {
  const groups = new Map();
  for (const row of rows) {
    const key = row[field] || "—";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(row);
  }
  return Array.from(groups, ([name, entries]) => ({ name, ...summarize(entries) }))
    .sort((a, b) => b.spend - a.spend);
}

// Input is newest first. Compare the latest month through the last recorded day.
export function monthly(rows) {
  const groups = new Map();
  for (const row of rows) {
    const month = monthOf(row);
    if (!groups.has(month)) groups.set(month, []);
    groups.get(month).push(row);
  }
  return Array.from(groups, ([month, entries]) => {
    const [year, number] = month.split("-").map(Number);
    const previous = new Date(Date.UTC(year, number - 2, 1)).toISOString().slice(0, 7);
    const prior = groups.get(previous);
    const lastDay = new Date(Date.UTC(year, number, 0)).getUTCDate();
    const cutoff = month === monthOf(rows[0]) && dayOf(rows[0]) < lastDay ? dayOf(rows[0]) : null;
    const comparable = cutoff ? prior?.filter(row => dayOf(row) <= cutoff) : prior;
    return { month, ...summarize(entries), cutoff, previous,
      baseline: comparable?.length ? summarize(comparable) : null };
  });
}
