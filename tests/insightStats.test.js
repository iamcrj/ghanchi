import test from "node:test";
import assert from "node:assert/strict";
import { comparisonWindows, dailyStats, merchantGroups, reportPeriod, spendingChanges } from "../src/insightStats.js";

test("rolling windows cross years and compare equal days", () => {
  const range = reportPeriod("30","2025-01-01","2026-01-05");
  assert.deepEqual(range,["2025-12-07","2026-01-05"]);
  const prior = comparisonWindows("30",...range,"2025-01-01");
  assert.equal(prior.previousStart,"2025-11-07");
  assert.equal(prior.previousEnd,"2025-12-06");
});

test("partial months compare matching dates and require previous history", () => {
  const window = comparisonWindows("","2024-01-02","2024-03-30","2024-01-02");
  assert.equal(window.end,"2024-03-29");
  assert.equal(window.previousEnd,"2024-02-29");
  assert.equal(comparisonWindows("custom","2025-01-01","2025-01-12","2025-01-01").available,false);
});

test("changes include categories that disappeared", () => {
  const changes = spendingChanges([{category:"Home",amount:30}],[{category:"Food",amount:100}],"category");
  assert.deepEqual(changes.map(g => g.change),[-10000,3000]);
});

test("weekday averages include zero days and merchants use names before notes", () => {
  const rows = [{date:"2026-01-05",merchant:"Shop",notes:"Milk",amount:50},{date:"2026-01-04",merchant:"Shop",notes:"Tea",amount:30,refunds:5}];
  const days = dailyStats(rows,"2026-01-03","2026-01-06");
  assert.equal(days.weekend,1500);
  assert.equal(days.weekday,2500);
  assert.equal(days.quiet,2);
  assert.equal(merchantGroups(rows)[0].cashNet,7500);
});
