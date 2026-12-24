import test from "node:test";
import assert from "node:assert/strict";
import { annualComparison, annualStats } from "../src/annual.js";

const row = (date,amount=100) => ({date,amount,category:"Food"});
test("recap counts recorded months and subtracts cashback and refunds", () => {
  const stats = annualStats([{...row("2024-03-01"),cashback:3.5,refunds:10},row("2024-01-31")]);
  assert.equal(stats.totals.cashNet,18650);
  assert.equal(stats.months.length,2);
  assert.equal(stats.days.longest,29);
  assert.equal(stats.reward.cashback,350);
});

test("annual comparison respects partial ranges and missing months", () => {
  const result = annualComparison([
    row("2026-04-10"),row("2026-02-10"),row("2026-01-15"),
    row("2025-04-20"),row("2025-04-09"),row("2025-01-15"),row("2025-01-01")
  ],"2026");
  assert.deepEqual(result.months,["01","04"]);
  assert.equal(result.current.count,2);
  assert.equal(result.prior.count,2);
  assert.equal(annualComparison([row("2026-01-01"),row("2025-12-01")],"2026"),null);
  assert.equal(annualComparison([row("2026-01-01")],"2026"),null);
});
