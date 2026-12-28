import { test } from "node:test";
import assert from "node:assert/strict";
import {
  categoryChanges,
  pace,
  monthsBack,
  ledgerFilters,
  empty,
  recent,
  subset,
} from "../src/modern/data.js";
import { initial, matchingTransactions } from "../src/explorer.js";

const rows = [
  { date: "2026-03-15", category: "Shopping", merchant: "Store", amount: 10.05, cashback: 1, refunds: 0.05 },
  { date: "2026-03-01", category: "Food", merchant: "Cafe", amount: 20, refunds: 25 },
  { date: "2026-02-20", category: "Shopping", merchant: "Store", amount: 100 },
  { date: "2026-02-14", category: "Shopping", merchant: "Store", amount: 2 },
  { date: "2026-02-13", category: "Food", merchant: "Cafe", amount: 1 },
];
test("latest 30 days include both boundaries, search retains the rest", () => {
  assert.deepEqual(recent(rows, rows[0].date), rows.slice(0, 4));
  assert.equal(matchingTransactions(rows, { ...initial, query: "Cafe" }).length, 2);
});
test("linked dashboard filters drill into the same transactions", () => {
  const filters = { ...empty, category: "Shopping", month: "2026-02" };
  const matched = matchingTransactions(rows, { ...initial, ...ledgerFilters(filters) });
  assert.deepEqual(
    matched,
    subset(rows, filters).filter((r) => r.date.startsWith(filters.month)),
  );
});
test("six calendar months are chronological and include missing months", () => {
  const series = monthsBack(rows, "2026-03");
  assert.deepEqual(
    series.map((m) => m.month),
    ["2025-10", "2025-11", "2025-12", "2026-01", "2026-02", "2026-03"],
  );
  assert.equal(series[2].count, 0);
  assert.equal(series.at(-1).cashNet, 400);
});
test("pace uses matched days, paise, refunds and missing comparison data", () => {
  const p = pace(rows, "2026-03", rows[0].date);
  assert.equal(p.a[1], -500);
  assert.equal(p.limit, 15);
  assert.equal(p.b.at(-1), 300);
  assert.equal(p.change, 100);
  assert.equal(p.ratio, 1 / 3);
  assert.equal(pace(rows, "2026-02", rows[0].date).ratio, null);
  assert.equal(pace(rows, "2026-03", "2026-03-31").limit, 28);
});

test("category changes reconcile to the selected totals through the shared cutoff", () => {
  const history = [...rows, { date: "2026-02-12", category: "Travel", amount: 15 }];
  for (const metric of ["cashNet", "spend", "cashback", "refunds"]) {
    const comparison = pace(history, "2026-03", "2026-03-15", metric);
    const drivers = categoryChanges(history, "2026-03", comparison, metric);
    assert.equal(
      drivers.reduce((sum, d) => sum + d.delta, 0),
      comparison.change,
    );
    if (metric === "cashNet") assert.deepEqual(drivers[0], { name: "Travel", delta: -1500 });
  }
});
