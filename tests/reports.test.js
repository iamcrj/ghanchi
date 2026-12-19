import test from "node:test";
import assert from "node:assert/strict";
import { budgetStats, calendar, compareRange, comparison, csv, recurring } from "../src/reports.js";
import { transaction } from "../src/analytics.js";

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

test("budgets estimate and avoid negative daily allowances", () => {
  assert.deepEqual(budgetStats(100,500,10,30),{ remaining:400, daily:20, projected:300 });
  assert.equal(budgetStats(800,500,10,30).daily,0);
  assert.equal(budgetStats(800,500,30,30).daily,null);
});

test("CSV quotes formulas, quotes, commas and preserves net amount", () => {
  const item = transaction({...row("2026-12-01"),description:'=A1,"x"',cashback:5});
  const output = csv([item]);
  assert.ok(output.includes(`"'=A1,""x"""`));
  assert.ok(output.endsWith('"5.00","95"'));
});

test("custom range compares the previous equal number of calendar days", () => {
  const result = compareRange([row("2026-01-02"),row("2025-12-30",120)],["2026-01-01","2026-01-02"]);
  assert.deepEqual(result.previous,["2025-12-30","2025-12-31"]);
  assert.equal(result.prior.spend,12000);
});
