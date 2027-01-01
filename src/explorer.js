import { estimateSwitch } from "./cardDetails.js";
import { classification } from "./spendingInsights.js";
import { monthOf, summarize, transaction } from "./analytics.js";
import { daysIn, shiftMonth } from "./reports.js";
import { cardSuggestions } from "./cardStats.js";

export const dimensions = {category:"Category", subType:"Subcategory", payment:"Payment source", merchant:"Merchant"};
export const initial = {priority:"",query:"",start:"",end:"",min:"",max:"",status:"all",sort:"new",group:"none",
  category:[],subType:[],payment:[],merchant:[]};
export const labelOf = (row,key) => !row[key] || row[key] === "—" ? "Unspecified" : row[key];

export function amountInPaise(text) {
  const match = text.trim().match(/^(?:₹|rs\.?|inr)?\s*(\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})+,\d{3})(?:\.(\d{1,2}))?$/i);
  if (!match) return null;
  const value = Number(match[1].replaceAll(",", "") + (match[2] || "").padEnd(2,"0"));
  return Number.isSafeInteger(value) ? value : null;
}

export function parseQuery(query, latest) {
  // A bare number in Activity should match the same amount as Quick search.
  // Keep four-digit calendar years searchable as dates.
  const amount = amountInPaise(query);
  if (amount !== null && !/^(19|20)\d{2}$/.test(query.trim())) return {exact:amount,words:[]};
  const rules = {};
  const words = query.toLowerCase()
    .replace(/\b(last|this|current) month\b/g, (_,when) => {
      if (latest) rules.period = shiftMonth(latest.slice(0,7),when === "last" ? -1 : 0);
      return " ";
    })
    .replace(/\b(?:with )?(no cashback|zero cashback|cashback only|with cashback|refunds?|refunded)\b/g,(_,term)=>{
      rules.status = term.startsWith("refund") ? "refunds" : /zero|no /.test(term) ? "none" : "earned";
      return " ";
    })
    .replace(/(above|over|more than|below|under|less than|at least|at most|>=|<=|>|<)\s*(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d+)?)/g,(_,op,amount)=>{
      const value = Math.round(Number(amount.replaceAll(",",""))*100);
      if (["above","over","more than",">","at least",">="].includes(op))
        rules.min = value + Number(!["at least",">="].includes(op));
      else rules.max = value - Number(!["at most","<="].includes(op));
      return " ";
    })
    .replace(/(^|\s)(?:₹|rs\.?|inr)\s*\d[\d,]*(?:\.\d{1,2})?(?=\s|$|[?!])/g, token=>{
      const value = amountInPaise(token);
      if (value === null) return token;
      rules.exact = value;
      return " ";
    })
    .replace(/\b(show|find|me|my|expenses?|transactions?|for|from|and|in|on)\b/g," ")
    .replace(/[?!]/g," ").trim().split(/\s+/).filter(Boolean);
  return {...rules,words};
}

export function matchingTransactions(rows, filters, defaultMonth = "") {
  const f = {...initial,...filters};
  const rules = parseQuery(f.query,rows[0]?.date);
  const period = rules.period ?? f.period ?? defaultMonth;
  const min = Math.max(rules.min ?? 0, Math.round(Number(f.min)*100));
  const max = Math.min(rules.max ?? Infinity, f.max === "" ? Infinity : Math.round(Number(f.max)*100));
  const status = rules.status || f.status;
  const gapIds = f.gapIds && new Set(f.gapIds);
  const matched = rows.filter(r => {
    if (gapIds && !gapIds.has(r.txnId)) return false;
    if (f.purchaseHistory && (!r.amount || r.refunds)) return false;
    if (period && !r.date.startsWith(period)) return false;
    if (f.priority && classification(r) !== f.priority) return false;
    if ((f.start && r.date < f.start) || (f.end && r.date > f.end)) return false;
    if (Object.keys(dimensions).some(k => f[k].length && !f[k].includes(labelOf(r,k)))) return false;
    const {spend,cashback,refunds} = transaction(r);
    if (rules.exact !== undefined && spend !== rules.exact) return false;
    if (spend < min || spend > max || (status === "earned" && !cashback) ||
      (status === "issuer" && !r.reward?.issuer) || (status === "bonus" && !r.reward?.merchant) ||
      (status === "unsplit" && (!cashback || r.reward)) ||
      (status === "none" && cashback) || (status === "refunds" && !refunds)) return false;
    const text = [r.date,r.description,r.notes,r.merchant,r.category,r.subType,r.payment].join(" ").toLowerCase();
    return rules.words.every(word => text.includes(word));
  });
  const sorts = {
    new:(a,b)=>b.date.localeCompare(a.date), old:(a,b)=>a.date.localeCompare(b.date),
    spend:(a,b)=>b.amount-a.amount, low:(a,b)=>a.amount-b.amount,
    cashback:(a,b)=>(b.cashback || 0)-(a.cashback || 0),
    rate:(a,b)=>(transaction(b).rate ?? -1)-(transaction(a).rate ?? -1),
    net:(a,b)=>transaction(b).cashNet-transaction(a).cashNet,
  };
  return matched.sort(sorts[f.sort]);
}

export function grouped(rows,field) {
  const map = new Map();
  for (const row of rows) {
    const key = field === "month" ? monthOf(row) : field === "none" ? "" : labelOf(row,field);
    if (!map.has(key)) map.set(key,[]);
    map.get(key).push(row);
  }
  return [...map].map(([name,entries])=>({name,entries,...summarize(entries)}));
}

export function unusual(entries,history) {
  const baselines = new Map();
  for (const g of grouped(history,"category")) {
    const values = g.entries.map(r=>r.amount).filter(n=>n>0).sort((a,b)=>a-b);
    if (values.length < 5) continue;
    const mid = Math.floor(values.length/2);
    baselines.set(g.name,(values[mid]+values[Math.floor((values.length-1)/2)])/2);
  }
  return entries.filter(r=>r.amount >= 3*baselines.get(labelOf(r,"category"))).sort((a,b)=>b.amount-a.amount);
}

export function opportunities(entries,history) {
  const choices = cardSuggestions(history.filter(r=>!r.refunds));
  const balances = new Map();
  return choices.flatMap(({name,leaders}) => {
    const matching = entries.filter(r=>r.subType===name && r.amount>0 && !r.refunds &&
      r.payment && r.payment!=="—" && !leaders.some(g=>g.name===r.payment));
    const best = leaders.map(leader => {
      const next = new Map(balances);
      return {leader, next, ...estimateSwitch(matching,history,leader,next)};
    }).sort((a,b)=>b.extra-a.extra)[0];
    if (!best.extra) return [];
    for (const [key,value] of best.next) balances.set(key,value);
    return [{name,leaders:[best.leader],extra:best.extra,entries:best.entries}];
  }).sort((a,b)=>b.extra-a.extra);
}

export function lifestyle(row) {
  if (/rent|grocer|medical|health|electricity|petrol|fuel|gas|insurance|medicine|hospital/i.test(row.subType || row.category)) return "Essentials";
  if (/shopping|entertainment|dining|delivery|movie|ott|comedy|shows/i.test(row.subType || row.category)) return "Discretionary";
  return "Other";
}

export function timeline(entries,latest) {
  const months = grouped(entries,"month").sort((a,b)=>b.name.localeCompare(a.name));
  return months.map(g=>{
    const previous = months.find(p=>p.name===shiftMonth(g.name,-1));
    const partial = g.name === latest?.slice(0,7) && Number(latest.slice(8)) < daysIn(g.name);
    return {...g,previous,partial};
  });
}
