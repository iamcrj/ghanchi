import { dimensions, initial, labelOf, matchingTransactions, parseQuery } from "./explorer.js";
import { matchingCredits, periodRows } from "./modern/data.js";
import { quickPeriod } from "./periods.js";

export const fields = Object.keys(dimensions);
export const statuses = {all:"All transactions",earned:"With cashback",none:"No cashback",refunds:"Refunded",
  issuer:"Card cashback",bonus:"Merchant bonus",unsplit:"Unsplit cashback"};

export function dateSelection(f, key, latest, period="") {
  const range = key==="pick" ? {period,start:"",end:""} : quickPeriod(key,latest);
  return {...f,...range,quick:key,explicit:true,query:f.query.replace(/\b(last|this|current) month\b/gi,"").trim()};
}

export function statusSelection(f,status) {
  return {...f,status,query:f.query.replace(/\b(?:with )?(no cashback|zero cashback|cashback only|with cashback|refunds?|refunded)\b/gi,"").trim()};
}

export function filterError(f) {
  if (f.start && f.end && f.start>f.end) return "Choose an end date on or after the start date.";
  if (f.quick==="custom" && !f.start && !f.end) return "Choose a start or end date.";
  if ([f.min,f.max].some(v=>v!=="" && !/^\d+(\.\d{1,2})?$/.test(String(v)))) return "Enter an amount with up to two decimal places.";
  if (f.max!=="" && Number(f.min)>Number(f.max)) return "Maximum amount must be at least the minimum.";
  return "";
}

export function activityResults(rows, f, {automatic=true, subscriptions=false, defaultMonth=""}={}) {
  const active = subscriptions ? {...f,period:"",start:"",end:"",quick:"",
    query:f.query.replace(/\b(last|this|current) month\b/gi,"").trim()} : f;
  const latest = rows[0]?.date;
  const rules = parseQuery(active.query,latest);
  const period = rules.period ?? active.period ?? defaultMonth;
  const limited = automatic && !active.explicit && !period && !active.start && !active.end &&
    !active.query.trim() && !active.priority && !active.gapIds && !active.purchaseHistory && active.min==="" && active.max==="" &&
    active.status==="all" && fields.every(k=>!active[k].length);
  const error = filterError(active);
  const matching = limited && latest ? {...active,...quickPeriod("30",latest)}
    : rules.period ? {...active,start:"",end:""} : active;
  return { limited, error, period, status:rules.status || active.status,
    entries:error ? [] : matchingTransactions(rows,matching,defaultMonth) };
}

// Repayments have no purchase-specific attributes. Exclude them when
// narrowing the ledger by amount, cashback, merchant, card or search text.
export function activityCredits(credits, filters, result, latest) {
  if (!credits?.length || result.error || result.status!=="all" || filters.min!=="" ||
      filters.max!=="" || filters.priority || filters.purchaseHistory || filters.gapIds ||
      filters.query.replace(/\b(last|this|current) month\b/gi,"").trim()) return [];
  const {start,end}=result.limited && latest ? quickPeriod("30",latest) :
    result.period ? {} : filters;
  return periodRows(matchingCredits(credits,filters),{month:result.period})
    .filter(r=>(!start || r.date>=start) && (!end || r.date<=end));
}

// Each list respects the other fields. Keep selected options removable even at zero matches.
export function dimensionOptions(rows,f,key,context) {
  const counts = new Map(f[key].map(name=>[name,0]));
  const {entries} = activityResults(rows,{...f,[key]:[]},{...context,automatic:false});
  for (const row of entries) {
    const name=labelOf(row,key);
    counts.set(name,(counts.get(name)||0)+1);
  }
  return [...counts].sort(([a],[b])=>a.localeCompare(b,"en",{numeric:true}));
}

export function clearCriteria(f) {
  return {...f,...Object.fromEntries(fields.map(k=>[k,[]])),min:"",max:"",priority:"",gapIds:null,purchaseHistory:false,status:initial.status};
}
