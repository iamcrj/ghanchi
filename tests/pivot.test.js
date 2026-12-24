import test from "node:test";
import assert from "node:assert/strict";
import { pivot } from "../src/pivot.js";
import { summarize } from "../src/analytics.js";

const rows = [
  { date:"2026-03-10", category:"Food", payment:"Card", amount:10.25, cashback:1 },
  { date:"2026-03-12", category:"Food", payment:"Card", amount:20, refunds:3 },
  { date:"2025-03-10", category:"Food", payment:"Cash", amount:5 },
];

test("pivot groups multiple dimensions and reconciles both axes", () => {
  const result = pivot(rows, ["category", "payment"], ["month"]);
  assert.equal(result.groups.length, 2);
  assert.equal(result.columns.length, 2);
  const group = result.groups[0];
  assert.equal(group.cells.size, 1);
  assert.equal(summarize(group.cells.get(result.columns[1].key)).cashNet, 2625);
  assert.deepEqual(group.total, result.columns[1].total);
  assert.deepEqual(result.total, summarize(rows));
});

test("pivot supports empty axes, missing merchants and no matches", () => {
  assert.equal(pivot(rows, [], []).groups[0].total.count, 3);
  assert.equal(pivot(rows, [], ["merchant"]).columns[0].key, '["Unspecified"]');
  assert.equal(pivot([], ["year"], []).total.count, 0);
});
