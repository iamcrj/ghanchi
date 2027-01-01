const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
export const format = paise => currency.format(paise / 100);
export const percent = (part, total) => total ? (100 * part / total).toFixed(1) + "%" : "—";
export const monthOf = row => row.date.slice(0, 7);
export const dayOf = row => Number(row.date.slice(8));

const spendingFields = ["month", "category", "subType", "payment", "merchant"];
const spendingValue = (row, key) => key === "month" ? monthOf(row) : !row[key] || row[key] === "—" ? "Unspecified" : row[key];

export function spendingOptions(rows, selected, linked = true) {
  return Object.fromEntries(spendingFields.map(field => {
    // Ignore the dropdown's own selection so it still offers valid alternatives.
    const otherFilters = linked
      ? spendingFields.filter(key => key !== field && selected[key])
      : field === "subType" && selected.category ? ["category"] : [];
    const values = new Set();
    for (const row of rows) {
      if (otherFilters.every(key => {
        const value = selected[key];
        const label = spendingValue(row, key);
        return Array.isArray(value) ? !value.length || value.includes(label) : label === value;
      }))
        values.add(spendingValue(row, field));
    }
    const options = [...values].sort();
    if (field === "month") options.reverse();
    return [field, options];
  }));
}

// Shift decimal digits before rounding. Binary multiplication can turn
// a half-paise value such as 1.005 into 100.49999999999999.
export function toPaise(value) {
  const amount = Number(value);
  const scaled = amount * 100;
  if (Number.isInteger(scaled) || !Number.isFinite(scaled)) return scaled;
  const [digits, exponent = 0] = String(amount).split("e");
  return Math.round(Number(digits + "e" + (Number(exponent) + 2)));
}

export function transaction(row) {
  const spend = row.paidBack == null ? toPaise(row.amount) : 0;
  const cashback = toPaise(row.cashback ?? 0);
  const refunds = toPaise(row.refunds ?? 0);
  const back = cashback + refunds;
  return {
    row,
    spend,
    cashback,
    refunds,
    back,
    net: spend - cashback,
    cashNet: spend - back - (row.paidBack ?? 0),
    rate: spend ? cashback / spend : null,
  };
}

// Only combine these streams for reports. A repayment has no purchase,
// payment source, merchant, cashback eligibility or transaction ID.
export function reportRows(rows, credits = []) {
  return credits.length ? [...rows,...credits].sort((a,b)=>b.date.localeCompare(a.date)) : rows;
}

export function summarize(rows, credits = []) {
  let paidBack = credits.reduce((sum,r)=>sum+r.paidBack,0);
  let count = 0;
  let spend = 0;
  let cashback = 0;
  let refunds = 0;
  let issuer = 0, merchantBonus = 0, attributed = false;
  for (const row of rows) {
    if (row.paidBack != null) {
      paidBack += row.paidBack;
      continue;
    }
    count++;
    const amounts = transaction(row);
    spend += amounts.spend;
    cashback += amounts.cashback;
    refunds += amounts.refunds;
    if (row.reward) {
      attributed = true;
      issuer += row.reward.issuer;
      merchantBonus += row.reward.merchant;
    }
  }
  const split = attributed ? {issuer, merchantBonus, unsplit:cashback - issuer - merchantBonus} : {};
  return { ...split, ...(paidBack ? {paidBack} : {}), spend, cashback, refunds, net: spend - cashback, cashNet: spend - cashback - refunds - paidBack, count };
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
