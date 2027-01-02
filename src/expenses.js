import { toPaise } from "./analytics.js";
import { loadConfiguration } from "./expenseConfig.js";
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

const refreshInterval = 5 * 60 * 1000;
const refreshFallback = new Map();
const refreshKey = person => "ghanchi:lastRefresh:v1:" + person;

function recordRefresh(person, url, savedAt) {
  const key = refreshKey(person);
  const value = {url, savedAt};
  try {
    localStorage.setItem(key,JSON.stringify(value));
    refreshFallback.delete(key);
  } catch { refreshFallback.set(key,value); }
}

// Only successful user-initiated refreshes count. An initial load or write sync
// must not consume the first refresh, and Combined must respect each source.
export function refreshTargets(view, urls=endpoints, unrestricted=false) {
  if (unrestricted) return people(view);
  const now = Date.now();
  return people(view).filter(person=>{
    const key = refreshKey(person);
    let entry = refreshFallback.get(key);
    try { entry ??= JSON.parse(localStorage.getItem(key)); } catch { /* No saved timestamp */ }
    const age = now - entry?.savedAt;
    return !entry || entry.url !== urls[person] || !(age >= 0 && age < refreshInterval);
  });
}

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

function readCache(cacheKey, apiUrl, configuration) {
  try {
    const entry = JSON.parse(localStorage.getItem(cacheKey));
    if (entry?.url !== apiUrl || !Number.isFinite(entry.savedAt)) return null;
    const age = Date.now() - entry.savedAt;
    if (age >= 0 && age < cacheTtl)
      return prepare(entry.data,entry.savedAt,configuration);
    localStorage.removeItem(cacheKey);
  } catch {
    // Storage may be blocked or the saved data may be malformed.
  }
  return null;
}

export async function loadExpenses(signal, { view = "Chirag", forceRefresh = false, refreshConfig = false, manualTargets } = {}, urls = endpoints) {
  if (!available(view, urls)) throw new Error("This expense view needs a separate API URL.");
  const sources = people(view);
  const results = await Promise.allSettled(sources.map(person =>
    loadPerson(person, urls[person], signal, forceRefresh, refreshConfig, manualTargets?.includes(person))));
  signal?.throwIfAborted();
  // Never show a partial household total, even if one source was cached.
  const failure = results.find(r => r.reason?.denied) || results.find(r => r.status === "rejected");
  if (failure) throw failure.reason;
  if (view !== "Combined") return results[0].value;
  const rows = [], cardDetails = [], paidBack = [];
  results.forEach(({value}, i) => {
    const owner = sources[i];
    for (const entry of value.paidBack) paidBack.push({...entry,owner});
    const label = name => String(name).trim() + " · " + owner;
    // Rewards are already allocated within each person's statement cycles.
    for (const row of value.rows) {
      const combined = {...row, owner, sourceName:row.payment, payment:label(row.payment), txnId:row.txnId + ":" + owner};
      if (row.reward) {
        const {card} = row.reward;
        combined.reward = {...row.reward, card:{...card,name:label(card.name)}};
      }
      rows.push(combined);
    }
    const cards = value.metadata?.cardDetails;
    if (Array.isArray(cards)) for (const card of cards) {
      if (card?.name) cardDetails.push({...card, name:label(card.name)});
    }
  });
  rows.sort((a,b) => b.date.localeCompare(a.date));
  const submissionHistory=results.flatMap((result,i)=>
    (result.value.submissionHistory || []).map(item=>({...item,profile:sources[i]})))
    .sort((a,b)=>b.time-a.time).slice(0,30);
  return { rows, submissionHistory, paidBack:paidBack.sort((a,b)=>b.date.localeCompare(a.date)), savedAt:Math.min(...results.map(r => r.value.savedAt)),
    metadata:{count:rows.length, cardDetails, configSavedAt:Math.min(...results.map(r=>r.value.metadata.configSavedAt)), configs:{allowGet:1, allowInsert:0, allowEdit:0, allowDelete:0}} };
}

async function loadPerson(person, apiUrl, signal, forceRefresh, refreshConfig, manual) {
  const cacheKey = cacheKeyFor(person);
  if (!apiUrl) return { rows: parseExpenses(sample), paidBack:[], savedAt: null, metadata: null };
  try {
    const configuration=await loadConfiguration(person,apiUrl,refreshConfig);
    signal?.throwIfAborted();
    if (configuration.data.dataConfigs.allowGet !== 1) {
      throw Object.assign(new Error("Viewing expenses is not permitted."), {denied:true});
    }
    if (!forceRefresh && !refreshConfig && !manual) {
      const cached = readCache(cacheKey, apiUrl, configuration);
      if (cached) return cached;
    }
    const response = await fetch(apiUrl, { signal, cache: "no-store" });
    if (!response.ok) throw new Error("Could not reach the expense sheet.");
    const data = await response.json();
    signal?.throwIfAborted();
    const savedAt = Date.now();
    const result=prepare(data,savedAt,configuration);
    if (manual) recordRefresh(person,apiUrl,savedAt);
    try {
      localStorage.setItem(cacheKey, JSON.stringify({url:apiUrl,savedAt,data}));
    } catch { /* Storage unavailable */ }
    return result;
  } catch (error) {
    if (error.denied) {
      try { clearExpenseCache(person); } catch { /* Storage unavailable */ }
    }
    throw error;
  }
}

function prepare(data,savedAt,configuration) {
  const {dataConfigs,cardConfigs,categories,subCategories,paymentSources}=configuration.data;
  const rows=parseExpenses(data,cardConfigs);
  const submissionHistory=Array.isArray(data?.submissionHistory) ? data.submissionHistory
    .filter(h=>h && ["add","edit","delete"].includes(h.action) && Number.isSafeInteger(h.time) &&
      h.time>0 && h.time<=8640000000000000 && Number.isInteger(h.count) && h.count>0 && h.count<=200 &&
      Number.isInteger(h.saved) && h.saved>=0 && h.saved<=h.count)
    .map(({action,time,count,saved})=>({action,time,count,saved}))
    .sort((a,b)=>b.time-a.time).slice(0,30) : [];
  return {rows,submissionHistory,paidBack:parsePaidBack(data?.moneybacks),savedAt,metadata:{
    count:rows.length, updatedAt:data?.updatedAt, configSavedAt:configuration.savedAt,
    configs:{...dataConfigs,categories,subCategories,paymentSources}, cardDetails:cardConfigs,
  }};
}

export function parsePaidBack(records = []) {
  if (!Array.isArray(records)) throw new Error("Check the Paid Back response.");
  return records.map((record,index)=>{
    const date=sheetDate(record?.date);
    const paidBack=toPaise(record?.amount);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0,10)!==date || !Number.isSafeInteger(paidBack) ||
        paidBack<0 || !["number","string"].includes(typeof record.amount) || !String(record.amount).trim())
      throw new Error("Invalid date or amount in Paid Back entry "+(index+1)+".");
    return {date,paidBack,category:String(record.type ?? "").trim() || "Other",
      subType:String(record.subType ?? "").trim(), notes:String(record.notes ?? "").trim()};
  }).sort((a,b)=>b.date.localeCompare(a.date));
}

function parseExpenses(data,cardConfigs) {
  if (data?.code==="OPERATION_NOT_PERMITTED") {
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
      const payment = String(row?.source || row?.payment || "").trim() || "—";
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
  return allocateRewards(parsed, cardDirectory(cardConfigs));
}
