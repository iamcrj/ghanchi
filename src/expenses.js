import { allocateRewards, cardDirectory } from "./cardDetails.js";
function expenseUrl(value) {
  const url = value?.trim();
  return url?.endsWith("/exec") ? url + "?type=allExpenses" : url;
}

export const endpoints = {
  Chirag: expenseUrl(import.meta.env?.VITE_API_URL),
  Ghanishtha: expenseUrl(import.meta.env?.VITE_GHANISHTHA_API_URL),
};
export const views = [...Object.keys(endpoints), "Combined"];
export function available(view, urls = endpoints) {
  if (view === "Chirag") return true;
  if (!urls.Ghanishtha || urls.Ghanishtha === urls.Chirag) return false;
  return view === "Ghanishtha" || (view === "Combined" && !!urls.Chirag);
}

const sample = [
  ["2026-12-18", "Weekly groceries", "Groceries", 2450, "UPI"],
  ["2026-12-17", "Dinner at Olive", "Dining", 1850, "Card"],
  ["2026-12-16", "Cab to airport", "Transport", 760, "UPI"],
  ["2026-12-15", "Electricity bill", "Bills", 3200, "UPI"],
  ["2026-12-14", "Running shoes", "Shopping", 3499, "Card"],
  ["2026-12-12", "Fresh vegetables", "Groceries", 680, "Cash"],
  ["2026-12-10", "Petrol", "Transport", 2100, "Card"],
  ["2026-12-08", "Coffee and snacks", "Dining", 480, "Cash"],
  ["2026-12-04", "Internet plan", "Bills", 999, "UPI"],
  ["2026-11-29", "Supermarket", "Groceries", 3800, "Card"],
  ["2026-11-26", "Mobile recharge", "Bills", 899, "UPI"],
  ["2026-11-22", "Lunch with friends", "Dining", 1290, "UPI"],
].map(([date, description, category, amount, payment]) => ({
  date,
  description,
  category,
  amount,
  payment,
}));

// Preserve the calendar day written by Sheets regardless of the viewer's time zone.
const months = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");
function sheetDate(value) {
  if (typeof value !== "string") return "";
  const sheetParts = value.match(/^(\d{1,2})-(\w{3})-(\d{4})$/);
  const legacyParts = value.match(/^\w{3} (\w{3}) (\d{1,2}) (\d{4}) /);
  if (sheetParts) {
    const [, day, month, year] = sheetParts;
    return `${year}-${String(months.indexOf(month) + 1).padStart(2, "0")}-${day.padStart(2, "0")}`;
  }
  if (legacyParts) {
    const [, month, day, year] = legacyParts;
    return `${year}-${String(months.indexOf(month) + 1).padStart(2, "0")}-${day.padStart(2, "0")}`;
  }
  return value;
}

const cacheKeyFor = person => "ghanchi:expenses:v1" + (person === "Chirag" ? "" : ":" + person);
const cacheTtl = 24 * 60 * 60 * 1000;
const people = view => view === "Combined" ? Object.keys(endpoints) : [view];

export function cacheStatus(view) {
  try {
    const times = people(view).map(person => {
      const entry = JSON.parse(localStorage.getItem(cacheKeyFor(person)));
      return entry && entry.url === endpoints[person] ? entry.savedAt : undefined;
    });
    return times.every(Number.isFinite) ? { expires: Math.min(...times) + cacheTtl } : null;
  } catch {
    return null;
  }
}

export function clearExpenseCache(view = "Combined") {
  for (const person of people(view)) localStorage.removeItem(cacheKeyFor(person));
}

function readCache(cacheKey, apiUrl) {
  try {
    const entry = JSON.parse(localStorage.getItem(cacheKey));
    if (entry?.url !== apiUrl || !Number.isFinite(entry.savedAt)) return null;
    const age = Date.now() - entry.savedAt;
    if (age >= 0 && age < cacheTtl && entry.hasPermissionsSchema)
      return { rows: parseExpenses(entry.data), savedAt: entry.savedAt, metadata: metadataFrom(entry.data) };
    localStorage.removeItem(cacheKey);
  } catch {
    // Storage may be blocked or the saved data may be malformed.
  }
  return null;
}

export async function loadExpenses(signal, { view = "Chirag", forceRefresh = false } = {}, urls = endpoints) {
  if (!available(view, urls)) throw new Error("This expense view needs a separate API URL.");
  const sources = people(view);
  const results = await Promise.allSettled(sources.map(person =>
    loadPerson(person, urls[person], signal, forceRefresh)));
  signal?.throwIfAborted();
  // Never show a partial household total, even if one source was cached.
  const failure = results.find(r => r.reason?.denied) || results.find(r => r.status === "rejected");
  if (failure) throw failure.reason;
  if (view !== "Combined") return results[0].value;
  const rows = [], cardDetails = [];
  results.forEach(({value}, i) => {
    const owner = sources[i];
    const label = name => String(name).trim() + " · " + owner;
    // Rewards are already allocated within each person's statement cycles.
    for (const row of value.rows) rows.push({...row, owner, payment:label(row.payment), txnId:row.txnId + ":" + owner});
    const cards = value.metadata?.cardDetails;
    if (Array.isArray(cards)) for (const card of cards) {
      if (card?.name) cardDetails.push({...card, name:label(card.name)});
    }
  });
  rows.sort((a,b) => b.date.localeCompare(a.date));
  return { rows, savedAt:Math.min(...results.map(r => r.value.savedAt)),
    metadata:{count:rows.length, cardDetails, configs:{allowGet:1, allowInsert:0, allowEdit:0, allowDelete:0}} };
}

async function loadPerson(person, apiUrl, signal, forceRefresh) {
  const cacheKey = cacheKeyFor(person);
  if (!apiUrl) return { rows: parseExpenses(sample), savedAt: null, metadata: null };
  if (!forceRefresh) {
    const cached = readCache(cacheKey, apiUrl);
    if (cached) return cached;
  }
  const response = await fetch(apiUrl, { signal, cache: "no-store" });
  if (!response.ok) throw new Error("Could not reach the expense sheet.");
  const data = await response.json();
  signal?.throwIfAborted();
  let expenses;
  try { expenses = parseExpenses(data); }
  catch (error) {
    if (error.denied) {
      try { clearExpenseCache(person); } catch { /* Storage unavailable */ }
    }
    throw error;
  }
  const savedAt = Date.now();
  try {
    localStorage.setItem(
      cacheKey,
      JSON.stringify({ url: apiUrl, savedAt, data, hasPermissionsSchema:true }),
    );
  } catch {
    // Keep the dashboard usable when storage is blocked or full.
  }
  return { rows: expenses, savedAt, metadata: metadataFrom(data) };
}

function metadataFrom(data) {
  return Array.isArray(data) ? null : {
    success: data?.success,
    count: data?.count,
    updatedAt: data?.updatedAt,
    configs: data?.configs,
    cardDetails: data?.cardDetails,
  };
}

function parseExpenses(data) {
  if (data?.code==="OPERATION_NOT_PERMITTED" || data?.configs?.allowGet===0) {
    throw Object.assign(new Error("Viewing expenses is not permitted."), {denied:true});
  }
  if (data?.success === false)
    throw new Error("Apps Script could not load expenses.");
  const rows = Array.isArray(data) ? data : data?.expenses;
  if (!Array.isArray(rows)) throw new Error("Check the Apps Script response.");
  const parsed = rows
    .map((row, index) => {
      const date = sheetDate(row?.date);
      const category = String(row?.type || row?.category || "Other").trim();
      const subType = String(row?.subType || row?.subcategory || "").trim();
      const merchant = String(row?.merchant || "").trim();
      const notes = String(row?.notes || row?.description || "").trim();
      const description = notes || merchant || subType || category;
      const payment = String(row?.source || row?.payment || "—");
      const { amount } = row ?? {};
      const cashback = Number(row?.cashback ?? 0);
      const refunds = Number(row?.refunds ?? row?.refund ?? 0);
      const txnId = String(row?.txn_id || row?.txnId || `legacy-${index + 1}`).trim();
      if (
        !/^\d{4}-\d\d-\d\d$/.test(date) ||
        !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date ||
        !Number.isFinite(cashback) || cashback < 0 ||
        !Number.isFinite(refunds) || refunds < 0 ||
        !Number.isFinite(amount) ||
        amount < 0 || !txnId
      ) {
        throw new Error(
          `Invalid date, cashback or amount in expense ${index + 1}.`,
        );
      }
      return { date, description, notes, merchant, subType, amount, category, payment, cashback, refunds, txnId };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
  return allocateRewards(parsed, cardDirectory(data?.cardDetails));
}
