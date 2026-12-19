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
  const parts = value.match(/^\w{3} (\w{3}) (\d{1,2}) (\d{4}) /);
  if (!parts) return value;
  const [, month, day, year] = parts;
  return `${year}-${String(months.indexOf(month) + 1).padStart(2, "0")}-${day.padStart(2, "0")}`;
}

const cacheKey = "ghanchi:expenses:v1";
const cacheTtl = 24 * 60 * 60 * 1000;

function readCache() {
  try {
    const entry = JSON.parse(localStorage.getItem(cacheKey));
    if (entry?.url !== apiUrl || !Number.isFinite(entry.savedAt)) return null;
    const age = Date.now() - entry.savedAt;
    if (age >= 0 && age < cacheTtl)
      return { rows: parseExpenses(entry.data), savedAt: entry.savedAt };
    localStorage.removeItem(cacheKey);
  } catch {
    // Storage may be blocked or the saved data may be malformed.
  }
  return null;
}

export async function loadExpenses(signal, { forceRefresh = false } = {}) {
  if (!apiUrl) return { rows: sample, savedAt: null };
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
  return { rows: expenses, savedAt };
}

function parseExpenses(data) {
  if (data?.success === false)
    throw new Error("Apps Script could not load expenses.");
  const rows = Array.isArray(data) ? data : data?.expenses;
  if (!Array.isArray(rows)) throw new Error("Check the Apps Script response.");
  return rows
    .map((row, index) => {
      const date = sheetDate(row?.date);
      const category = String(row?.type || row?.category || "Other").trim();
      const description =
        String(row?.notes || row?.description || "").trim() || category;
      const payment = String(row?.source || row?.payment || "—");
      const { amount, cashback = 0 } = row ?? {};
      if (
        !/^\d{4}-\d\d-\d\d$/.test(date) ||
        !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date ||
        !Number.isFinite(cashback) ||
        !Number.isFinite(amount) ||
        amount < 0
      ) {
        throw new Error(
          `Invalid date, cashback or amount in expense ${index + 1}.`,
        );
      }
      return { date, description, amount, category, payment, cashback };
    })
    .sort((a, b) => b.date.localeCompare(a.date));
}
