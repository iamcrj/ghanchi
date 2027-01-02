import test from "node:test";
import assert from "node:assert/strict";
import {quickPeriod} from "../src/periods.js";
import {initial} from "../src/explorer.js";
import {activityCredits,activityResults} from "../src/activityQuery.js";
import {summarize} from "../src/analytics.js";
import {empty,ledgerFilters,periodRows,subset,matchingCredits} from "../src/modern/data.js";

test("calendar shortcuts span years and stop at the latest recorded day",()=>{
  const end="2027-01-02";
  for(const [key,start] of [["3m","2026-11-01"],["6m","2026-08-01"],["ytd","2027-01-01"]]){
    assert.deepEqual(quickPeriod(key,end),{period:"",start,end});
  }
});

test("a dashboard range opens the same net spend in Activity including Paid Back",()=>{
  const rows=[
    {date:"2027-01-02",category:"Food",amount:120,cashback:10},
    {date:"2026-12-01",category:"Travel",amount:400},
    {date:"2026-11-01",category:"Home",amount:200,refunds:30},
    {date:"2026-10-31",category:"Food",amount:300}
  ];
  const credits=[{date:"2026-12-01",category:"Food",paidBack:5000}];
  const scope={...empty,year:"2027",category:["Home","Food"],window:{...quickPeriod("3m",rows[0].date),label:"3M"}};
  const filters={...initial,...ledgerFilters(scope)};
  const result=activityResults(rows,filters);
  const totals=summarize(result.entries,activityCredits(credits,filters,result,rows[0].date));
  assert.equal(totals.cashNet,23000);
  assert.deepEqual(totals,summarize(subset(periodRows(rows,scope),scope),matchingCredits(periodRows(credits,scope),scope)));
  const earned={...filters,status:"earned"};
  const cashback=activityResults(rows,earned);
  assert.deepEqual(cashback.entries,[rows[0]]);
  assert.deepEqual(activityCredits(credits,earned,cashback,rows[0].date),[]);
});
