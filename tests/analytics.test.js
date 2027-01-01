import test from "node:test";
import assert from "node:assert/strict";
import { breakdown, monthly, spendingOptions, summarize, percent, transaction } from "../src/analytics.js";

test("Overview dropdowns respect every other selection and retain valid alternatives", () => {
  const first = {date:"2026-01-01", category:"Food", subType:"Dining Out", payment:"Card", merchant:"Cafe"};
  const rows = [first, {...first, merchant:"Bistro"}, {...first,date:"2026-02-01",payment:"Cash"},
    {date:"2026-03-01",category:"Travel",subType:"Metro",payment:"Cash",merchant:""}];
  assert.deepEqual(spendingOptions(rows,{merchant:"Cafe"}), {
    month:["2026-02","2026-01"], category:["Food"], subType:["Dining Out"],
    payment:["Card","Cash"], merchant:["Bistro","Cafe","Unspecified"],
  });
  const selected = {month:"2026-01",category:"Food",subType:"Dining Out",payment:"Card",merchant:"Cafe"};
  assert.deepEqual(spendingOptions(rows,selected).merchant,["Bistro","Cafe"]);
  assert.deepEqual(spendingOptions(rows,{payment:"Cash",subType:"Metro"}).month,["2026-03"]);
  assert.deepEqual(spendingOptions(rows,{merchant:"Unspecified"}).category,["Travel"]);
  assert.deepEqual(spendingOptions(rows,{month:"2026-02"}).payment,["Cash"]);
  assert.deepEqual(spendingOptions(rows,{category:"Food"}).merchant,["Bistro","Cafe"]);
  assert.deepEqual(spendingOptions(rows,{}).month,["2026-03","2026-02","2026-01"]);
  assert.deepEqual(spendingOptions(rows,selected,false).payment,["Card","Cash"]);
});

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

test("transaction money back includes refunds without changing the cashback rate", () => {
  const item = transaction({amount:154, cashback:15.40, refunds:18});
  assert.equal(item.back,3340);
  assert.equal(percent(item.back,item.spend),"21.7%");
  assert.equal(item.cashNet,12060);
  assert.equal(item.rate,0.1);
  assert.equal(transaction({amount:20, refunds:20}).back,2000);
  assert.equal(transaction({amount:20, cashback:1.1}).back,110);
  assert.equal(transaction({amount:20}).back,0);
  assert.equal(transaction({amount:0, refunds:1.23}).back,123);
});

test("round half paise consistently before calculating cashback, refunds and net",()=>{
  const totals=summarize([{amount:10.075,cashback:1.005,refunds:0.005}]);
  assert.deepEqual([totals.spend,totals.cashback,totals.refunds,totals.cashNet],[1008,101,1,906]);
});
test("linked filters accept multiple selections and normalize missing payment labels",()=>{
  const rows=[{date:"2027-01-01",category:"Home",payment:"—"},{date:"2026-12-01",category:"Food",payment:"Visa"}];
  assert.deepEqual(spendingOptions(rows,{category:["Home","Food"]}).payment,["Unspecified","Visa"]);
  assert.deepEqual(spendingOptions(rows,{payment:"Unspecified"}).category,["Home"]);
});
