import { monthOf } from "./analytics.js";

export const allowed = {
  Groceries: ["Online Groceries", "Offline Groceries"],
  Shopping: ["Online Shopping", "Offline Shopping"],
  Home: ["Rent", "Electricity", "Gas", "Maintenance"],
  Entertainment: ["Movies", "Shows", "Others"],
  Misc: ["Personal Care", "Others"],
  Subscriptions: ["OTT", "Recharges", "Others"],
  Medical: ["Hospital", "Medicines", "Medical Tests"],
  Vehicle: ["Petrol", "Vehicle Service"],
  Food: ["Dining Out", "Food Delivery"],
  Travel: ["Cabs", "Auto", "Metro", "Trains", "Flights", "Parking", "Others"],
};
export const categories = Object.keys(allowed);
export const subcategories = [...new Set(Object.values(allowed).flat())];
const choices = new Intl.ListFormat("en", { type:"disjunction" });
export const checks = {
  category: "Invalid category",
  subcategory: "Invalid subcategory",
  ...Object.fromEntries(categories.map(category => [category.toLowerCase(), category + " mismatch"])),
  merchant: "Missing merchant name",
  parking: "Parking in notes",
  source: "Missing payment source",
  duplicate: "Possible duplicate",
  credit: "Credits exceed spend",
  future: "Future date",
  empty: "Zero-value entry",
  placeholder: "Merchant placeholder",
  merchantName: "Merchant name variation",
  sourceName: "Payment source variation",
};
const normalize = value => (value ?? "").trim().replace(/\s+/g," ").toLowerCase();
const missing = value => ["","-","—","–","n/a","na","null","undefined"].includes(normalize(value));
const canonical = (values, label) => values.find(value => value.toLowerCase() === label.trim().toLowerCase());
const signature = row => JSON.stringify([row.date,row.amount,row.category,row.subType,row.merchant,row.payment,row.notes,row.cashback,row.refunds]
  .map(value => typeof value === "string" ? normalize(value) : value));

// Suggest a spelling only when one version occurs more often than all others combined.
function preferredNames(rows, field) {
  const groups = new Map();
  for (const row of rows) {
    const name = row[field];
    if (missing(name)) continue;
    const key = normalize(name);
    if (!groups.has(key)) groups.set(key, { total:0, counts:new Map() });
    const group = groups.get(key);
    group.total++;
    group.counts.set(name, (group.counts.get(name) || 0) + 1);
  }
  const preferred = new Map();
  for (const [key, {total, counts}] of groups) {
    if (counts.size < 2) continue;
    for (const [name, count] of counts) if (count > total/2) preferred.set(key,name);
  }
  return preferred;
}

// Validate across history first so name variations remain visible in a single month.
export function validationPeriods(rows, now = new Date()) {
  const entries = validateExpenses(rows, now);
  const periods = new Map();
  for (const row of rows) {
    const month = monthOf(row);
    if (!periods.has(month)) periods.set(month, { total:0, fixes:0, entries:[] });
    periods.get(month).total++;
  }
  let fixes = 0;
  for (const entry of entries) {
    const period = periods.get(monthOf(entry.row));
    period.entries.push(entry);
    if (entry.needsFix) {
      period.fixes++;
      fixes++;
    }
  }
  return { all:{ total:rows.length, fixes, entries }, periods, months:[...periods.keys()].sort().reverse() };
}

export function validateExpenses(rows, now = new Date()) {
  const today = [now.getFullYear(),now.getMonth()+1,now.getDate()].map(n => String(n).padStart(2,"0")).join("-");
  const merchants = preferredNames(rows, "merchant");
  const sources = preferredNames(rows, "payment");
  const counts = new Map();
  const keys = rows.map(signature);
  for (const key of keys) counts.set(key, (counts.get(key) || 0) + 1);
  return rows.map((row, index) => {
    const issues = [];
    const add = (key, message, warning = false) => issues.push({ key, message, warning });
    const category = canonical(categories, row.category);
    const sub = canonical(subcategories, row.subType);
    if (!category || category !== row.category)
      add("category", category ? "Use “" + category + "”." : "Choose an approved category.");
    const parking = normalize(row.notes).includes("parking");
    const suggestion = parking ? "Use Travel / Parking." :
      category ? "For " + category + ", choose " + choices.format(allowed[category]) + "." : "Choose an approved subcategory.";
    const mismatch = category && sub && !allowed[category].includes(sub);
    if (!sub || sub !== row.subType)
      add("subcategory", !sub ? suggestion : mismatch ? "Check the subcategory spelling and category." : "Use “" + sub + "”.");
    if (mismatch) add(category.toLowerCase(), suggestion);
    if (parking && (category !== "Travel" || sub !== "Parking"))
      add("parking", "The notes mention parking. Set the category to Travel and the subcategory to Parking.");
    const cab = category === "Travel" && sub === "Cabs";
    const delivery = category === "Food" && sub === "Food Delivery";
    if ((cab || delivery || sub === "Online Groceries" || sub === "Online Shopping") && missing(row.merchant))
      add("merchant", cab ? "Add the cab operator’s name." : "Add the merchant name for this purchase.");
    else if (row.merchant.trim() && missing(row.merchant))
      add("placeholder", "Check whether a merchant name is available.", true);
    if (missing(row.payment))
      add("source", "Check which payment source was used.", true);
    if (counts.get(keys[index]) > 1)
      add("duplicate", "Another entry has the same date, amounts and purchase details. Check for a repeated entry.", true);
    if (Math.round(row.cashback*100) + Math.round(row.refunds*100) > Math.round(row.amount*100))
      add("credit", "Check whether the cashback or refund belongs to another purchase.", true);
    if (row.date > today) add("future", "Confirm the purchase date or check for a planned expense.", true);
    if (row.amount === 0 && !row.cashback && !row.refunds)
      add("empty", "There is no spend, cashback or refund. Check the amount.", true);
    const merchant = merchants.get(normalize(row.merchant));
    const payment = sources.get(normalize(row.payment));
    if (merchant && merchant !== row.merchant)
      add("merchantName", "Use “" + merchant + "” if this is the same merchant.", true);
    if (payment && payment !== row.payment)
      add("sourceName", "Use “" + payment + "” if this is the same payment source.", true);
    return { row, index, issues, needsFix:issues.some(issue => !issue.warning) };
  }).filter(entry => entry.issues.length);
}
