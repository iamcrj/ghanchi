import test from "node:test";
import assert from "node:assert/strict";
import { breakdown, monthly, summarize, percent, transaction } from "../src/analytics.js";

test("rounds each expense to paise and accounts for cashback separately", () => {
  const rows = [{ amount: 1.23, cashback: 0.31, payment: "Card" }, { amount: 0, payment: "Cash" }];
  assert.deepEqual(summarize(rows), { spend: 123, cashback: 31, refunds: 0, net: 92, cashNet: 92, count: 2 });
  assert.equal(breakdown(rows, "payment")[0].name, "Card");
  assert.equal(percent(0, 0), "—");
});

test("compares matching days across the year boundary and skips missing months", () => {
  const data = monthly([
    { date: "2026-01-07", amount: 23 },
    { date: "2025-12-31", amount: 55 },
    { date: "2025-12-07", amount: 10 },
    { date: "2025-10-07", amount: 12 },
  ]);
  assert.equal(data[0].baseline.spend, 1000);
  assert.equal(data[1].spend, 6500);
  assert.equal(data[1].baseline, null);
});

test("expense details show cashback rate and net spend in paise", () => {
  const item = transaction({ amount: 647, cashback: 114.7 });
  assert.equal(item.net, 53230);
  assert.equal(percent(item.cashback, item.spend), "17.7%");
  assert.equal(item.rate, 11470 / 64700);
  assert.equal(transaction({ amount: 99 }).rate, 0);
  const credit = transaction({ amount: 0, cashback: 10 });
  assert.equal(credit.rate, null);
  assert.equal(credit.net, -1000);
  assert.equal(percent(credit.cashback, credit.spend), "—");
});
