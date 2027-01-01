import assert from "node:assert/strict";
import test from "node:test";
import {parsePaidBack} from "../src/expenses.js";
import {breakdown, monthly, reportRows, summarize, transaction} from "../src/analytics.js";
import {matchingCredits, monthsBack, periodRows} from "../src/modern/data.js";
import {activityCredits, activityResults} from "../src/activityQuery.js";
import {initial} from "../src/explorer.js";
import {comparePeriods, contributors} from "../src/modern/periodComparison.js";
import {refreshChanges} from "../src/exploration.js";
import {annualStats} from "../src/annual.js";
import {comparison} from "../src/spendingInsights.js";
import {pivot} from "../src/pivot.js";

const raw={date:"31-Dec-2026",type:"Groceries",subType:"Online Groceries",amount:8000,notes:"From Ghanishtha"};
const credits=parsePaidBack([raw]);
const purchase={date:"2026-12-18",category:raw.type,subType:raw.subType,payment:"Card",merchant:"Shop",description:"Groceries",amount:10000,cashback:500,refunds:200,txnId:"1"};
const rows=[{...purchase,date:"2027-01-01",txnId:"2"},purchase,{...purchase,subType:"Offline Groceries",txnId:"3"}];
const ledger=reportRows(rows,credits);

test("Paid Back is a dated category adjustment, never a purchase or card reward",()=>{
  assert.deepEqual(parsePaidBack(),[]);
  assert.equal(credits[0].notes,raw.notes);
  assert.equal(credits[0].date,"2026-12-31");
  assert.throws(()=>parsePaidBack([{...raw,date:"31-Feb-2026"}]));
  assert.throws(()=>parsePaidBack([{...raw,amount:-5}]));
  const baseline=summarize(rows);
  assert.deepEqual(summarize(ledger),{...baseline,cashNet:baseline.cashNet-800000,paidBack:800000});
  assert.equal(transaction(purchase).cashNet,930000);
  const december=periodRows(ledger,{month:"2026-12"});
  assert.equal(summarize(december).cashNet,1060000);
  assert.equal(breakdown(december,"category")[0].paidBack,800000);
  assert.deepEqual(breakdown(december,"subType").map(g=>g.cashNet).sort(),[130000,930000]);
  assert.equal(summarize(periodRows(ledger,{year:"2027"})).cashNet,930000);
  assert.equal(summarize([],credits).cashNet,-800000);
});

test("monthly reports, annual totals, comparisons, pivots and refresh deltas reconcile",()=>{
  assert.equal(monthly(ledger)[1].cashNet,1060000);
  assert.equal(monthsBack(ledger,"2027-01").at(-2).cashNet,1060000);
  assert.equal(annualStats(rows.slice(1),credits).totals.cashNet,1060000);
  assert.equal(pivot(ledger,["category"],["month"]).columns[0].total.cashNet,1060000);
  const periods=comparePeriods(rows,[["2027-01-01","2027-01-31"],["2026-12-01","2026-12-31"]],credits);
  assert.equal(contributors(periods,"category","cashNet")[0].change,-130000);
  assert.equal(comparison(rows,"2027-01",rows[0],"",credits).then.paidBack,undefined);
  const changes=refreshChanges(rows,rows,[],credits);
  assert.equal(changes.delta.cashNet,-800000);
  assert.equal(changes.delta.paidBack,800000);
  assert.equal(changes.added.length,0);
});

test("dates, categories and subcategories apply without attributing money to merchants or cards",()=>{
  const select=f=>{
    const filters={...initial,period:"2026-12",...f};
    return activityCredits(credits,filters,activityResults(rows,filters),rows[0].date);
  };
  assert.deepEqual(select({category:["Groceries"],subType:["Online Groceries"]}),credits);
  assert.deepEqual(select({period:"",start:"2026-12-01",end:"2026-12-30"}),[]);
  for (const f of [{payment:["Card"]},{merchant:["Shop"]},{category:["Food"]},{subType:["Offline Groceries"]}]) {
    assert.deepEqual(select(f),[]);
    assert.deepEqual(matchingCredits(credits,f),[]);
  }
  assert.deepEqual(select({status:"earned"}),[]);
  assert.deepEqual(select({query:"Shop"}),[]);
});
