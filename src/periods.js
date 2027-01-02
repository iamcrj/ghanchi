import { daysIn, monthLabel, pad, shiftMonth } from "./reports.js";

export function defaultPeriod(months, preference = "year") {
  const latest = months[0];
  if (!latest || preference === "all") return "";
  if (preference === "month") return latest;
  if (preference === "previous") return shiftMonth(latest, -1);
  return latest.slice(0,4);
}

export function periodLabel(period) {
  return period?.length === 7 ? monthLabel(period) : period || "All time";
}

export function asFilters(period) {
  return {year:period.slice(0,4), month:period.length===7 ? period : ""};
}

export function quickPeriod(key, latest) {
  const month = latest.slice(0,7);
  const year = month.slice(0,4);
  if (key==="3m"||key==="6m") return {period:"",start:shiftMonth(month,1-Number(key[0]))+"-01",end:latest};
  if (key==="ytd") return {period:"",start:year+"-01-01",end:latest};
  if (key==="30") return {period:"", start:new Date(Date.parse(latest)-29*86400000).toISOString().slice(0,10), end:latest};
  const period = {month, previous:shiftMonth(month,-1), year, prior:String(Number(year)-1)}[key] || "";
  return {period,start:"",end:""};
}

// Use identical calendar boundaries and keep intervening leap days in the
// selected range so totals match the transactions opened from Compare.
export function yearWindow(period, first, last) {
  if (!period || !first || !last) return null;
  const year = period.slice(0,4);
  const previous = String(Number(year)-1);
  const month = period.length === 7;
  const start = month ? period+"-01" : year+"-01-01";
  const until = month ? period+"-"+pad(daysIn(period)) : year+"-12-31";
  if (first > previous+start.slice(4) || start > last) return null;
  let end = until < last ? until : last;
  if (end.endsWith("-02-29")) end = year+"-02-28";
  return {start,end,previousStart:previous+start.slice(4),previousEnd:previous+end.slice(4),available:true};
}

export function comparableRows(rows, start, end) {
  return rows.filter(r=>r.date>=start && r.date<=end);
}
