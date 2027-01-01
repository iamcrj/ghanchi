import test from "node:test";
import assert from "node:assert/strict";
import { budgetStats, calendar, compareRange, comparison, recurring, paymentPatterns, subscriptionStatus } from "../src/reports.js";

const row = (date,amount = 100) => ({ date, amount, description: "Service", category: "Bills", payment: "Card" });

test("calendar counts consecutive zero days and leap day", () => {
  const result = calendar([row("2024-02-27"),row("2024-03-01",120)],"2024-02-27","2024-03-01");
  assert.equal(result.longest,2);
  assert.equal(result.quiet,2);
  assert.equal(result.peak.spend,12000);
});

test("compares the same elapsed dates and finds category change", () => {
  const result = comparison([row("2026-01-05",200),row("2025-12-31"),row("2025-12-05")],"2026-01","2026-01-05");
  assert.equal(result.prior.spend,10000);
  assert.equal(result.increase.change,10000);
});

test("monthly estimates clamp the expected day and exclude repeat orders", () => {
  const entries = [row("2026-01-31",120),row("2025-12-31"),row("2025-11-30")];
  const [bill] = recurring(entries,"2026-01-31");
  assert.equal(bill.due,"2026-02-28");
  assert.equal(bill.change,2000);
  assert.equal(bill.fixed,false);
  assert.equal(recurring([...entries,row("2025-11-27")],"2026-01-31").length,0);
  assert.equal(recurring(entries,"2026-04-01").length,0);
});

test("interrupted patterns are separate from estimates and include skipped months", () => {
  const history = ["2026-07-06","2026-08-05","2026-09-05","2026-10-06"].map(d => row(d));
  const {active,review} = paymentPatterns(history,"2026-12-21");
  assert.equal(active.length,0);
  assert.deepEqual(review[0].missingMonths,["2026-11"]);
  assert.equal(review[0].history[0].date,"2026-10-06");
  assert.equal(paymentPatterns([...history,row("2026-12-06")],"2026-12-21").review.length,1);
  assert.equal(paymentPatterns([...history,row("2026-09-02")],"2026-12-21").review.length,0);
});

test("active schedules retain earlier gaps and handle year rollover", () => {
  const history = ["2026-08-01","2026-10-01","2026-11-01","2026-12-01"].map(d => row(d));
  const {active,review} = paymentPatterns(history,"2026-12-21");
  assert.equal(active[0].due,"2027-01-01");
  assert.deepEqual(active[0].missingMonths,["2026-09"]);
  assert.equal(active[0].fixed,true);
  assert.equal(review.length,0);
});

test("budgets estimate and avoid negative daily allowances", () => {
  assert.deepEqual(budgetStats(100,500,10,30),{ remaining:400, daily:20, projected:300 });
  assert.equal(budgetStats(800,500,10,30).daily,0);
  assert.equal(budgetStats(800,500,30,30).daily,null);
});

test("custom range compares the previous equal number of calendar days", () => {
  const result = compareRange([row("2026-01-02"),row("2025-12-30",120)],["2026-01-01","2026-01-02"]);
  assert.deepEqual(result.previous,["2025-12-30","2025-12-31"]);
  assert.equal(result.prior.spend,12000);
});

test("subscription activity changes only after expected payment dates pass",()=>{
  const history = ["2026-10-31","2026-11-30","2026-12-31"].map(d=>row(d));
  assert.equal(subscriptionStatus(history,"2027-01-31").status,"Active");
  assert.equal(subscriptionStatus(history,"2027-02-28").status,"Possible gap");
  const stopped=subscriptionStatus(history,"2027-03-01");
  assert.equal(stopped.status,"Not active");
  assert.deepEqual(stopped.missingMonths,["2027-01","2027-02"]);
});

test("subscription estimates handle sparse, irregular and resumed histories",()=>{
  const charges=["2026-01-04","2026-02-04","2026-03-04"].map(d=>row(d));
  assert.equal(subscriptionStatus([charges[0],row("2026-02-04",0)],"2026-12-01").status,"Limited history");
  assert.equal(subscriptionStatus([charges[0],charges[2],row("2026-05-04")],"2026-06-01").status,"Irregular");
  const resumed=subscriptionStatus([...charges,row("2026-05-04")],"2026-05-20");
  assert.equal(resumed.status,"Active");
  assert.deepEqual(resumed.missingMonths,["2026-04"]);
});

test("Combined keeps identical monthly bills separate by owner",()=>{
  const rows=["Chirag","Ghanishtha"].flatMap(owner=>["10","11","12"].map(m=>({...row("2026-"+m+"-04"),owner})));
  const bills=recurring(rows,"2026-12-30");
  assert.equal(bills.length,2);
  assert.equal(new Set(bills.map(b=>b.name)).size,2);
  assert.ok(bills.every(b=>b.history.length===3 && b.due==="2027-01-04"));
});
