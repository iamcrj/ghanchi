import { allocateRewards, cardDirectory } from "./cardDetails.js";
export const apiUrl = import.meta.env.VITE_API_URL?.trim();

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

const cacheKey = "ghanchi:expenses:v1";
const cacheTtl = 24 * 60 * 60 * 1000;

export function cacheStatus() {
  try {
    const entry = JSON.parse(localStorage.getItem(cacheKey));
    if (!entry || entry.url !== apiUrl || !Number.isFinite(entry.savedAt)) return null;
    return { expires: entry.savedAt + cacheTtl };
  } catch {
    return null;
  }
}

export function clearExpenseCache() {
  localStorage.removeItem(cacheKey);
}

function readCache() {
  try {
    const entry = JSON.parse(localStorage.getItem(cacheKey));
    if (entry?.url !== apiUrl || !Number.isFinite(entry.savedAt)) return null;
    const age = Date.now() - entry.savedAt;
    if (age >= 0 && age < cacheTtl)
      return { rows: parseExpenses(entry.data), savedAt: entry.savedAt, metadata: metadataFrom(entry.data) };
    localStorage.removeItem(cacheKey);
  } catch {
    // Storage may be blocked or the saved data may be malformed.
  }
  return null;
}

export async function loadExpenses(signal, { forceRefresh = false } = {}) {
  if (!apiUrl) return { rows: parseExpenses(sample), savedAt: null, metadata: null };
  if (!forceRefresh) {
    const cached = readCache();
    if (cached) return cached;
  }
  const response = await fetch(apiUrl, { signal, cache: "no-store" });
  if (!response.ok) throw new Error("Could not reach the expense sheet.");
  const data = await response.json();
  signal?.throwIfAborted();
  const expenses = parseExpenses(data);
  const savedAt = Date.now();
  try {
    localStorage.setItem(
      cacheKey,
      JSON.stringify({ url: apiUrl, savedAt, data }),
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
    cardDetails: data?.cardDetails,
  };
}

function parseExpenses(data) {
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
