import {test} from "node:test";
import assert from "node:assert/strict";
import {defaultPeriod, quickPeriod, asFilters, yearWindow, comparableRows} from "../src/periods.js";
import {matchingTransactions} from "../src/explorer.js";
import {reportPeriod} from "../src/insightStats.js";
import {periodRows,ledgerFilters} from "../src/modern/data.js";
import {behaviour} from "../src/exploration.js";

const dates=["2027-01-10","2027-01-01","2026-12-31","2026-01-11","2026-01-10","2026-01-01","2025-12-31"];
const rows=dates.map(date=>({date,amount:100,category:"Food",merchant:"Store",description:"Dinner"}));
const months=[...new Set(dates.map(d=>d.slice(0,7)))];

test("viewer preferences follow recorded dates, including January rollover",()=>{
  assert.deepEqual(["year","month","previous","all"].map(p=>defaultPeriod(months,p)),["2027","2027-01","2026-12",""]);
  assert.equal(defaultPeriod([]),"");
  assert.equal(defaultPeriod(["2027-01","2026-10"],"previous"),"2026-12");
});
test("quick periods and annual transaction links match their source totals",()=>{
  for(const key of ["year","prior","month","previous","all"]){
    const range=quickPeriod(key,dates[0]);
    const filters=asFilters(range.period);
    const expected=periodRows(rows,filters);
    assert.deepEqual(matchingTransactions(rows,range),expected);
    assert.deepEqual(matchingTransactions(rows,ledgerFilters(filters)),expected);
  }
  assert.deepEqual(quickPeriod("30",dates[0]),{period:"",start:"2026-12-12",end:"2027-01-10"});
});
test("yearly analytics use the available range and day-matched prior year",()=>{
  assert.deepEqual(reportPeriod("2027",dates.at(-1),dates[0]),["2027-01-01","2027-01-10"]);
  assert.deepEqual(reportPeriod("2026",dates.at(-1),dates[0]),["2026-01-01","2026-12-31"]);
  for(const p of ["2027","2027-01"]) {
    const w=yearWindow(p,dates.at(-1),dates[0]);
    assert.deepEqual(comparableRows(rows,w.previousStart,w.previousEnd),rows.slice(4,6));
    assert.deepEqual(comparableRows(rows,w.start,w.end),rows.slice(0,2));
  }
  assert.equal(yearWindow("2026","2026-01-01","2027-01-01"),null);
  assert.equal(yearWindow("",dates.at(-1),dates[0]),null);
});
test("February comparisons stop on the last shared day and longer ranges retain actual spend",()=>{
  const leap=[{date:"2024-02-29"},{date:"2024-02-28"}];
  assert.equal(yearWindow("2024-02","2023-01-01","2024-03-01").end,"2024-02-28");
  assert.deepEqual(comparableRows(leap,"2024-01-01","2024-03-31"),leap);
  assert.equal(periodRows(leap,asFilters("2024")).length,2);
});
test("yearly habits include January through December",()=>{
  const stats=behaviour(rows.slice(2,6),"2026-12","2026");
  assert.equal(stats.frequency[0].count,4);
  assert.equal(stats.small[1].count,4);
});
