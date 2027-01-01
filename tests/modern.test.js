import { test } from "node:test";
import assert from "node:assert/strict";
import {
  categoryChanges,
  pace,
  monthsBack,
  ledgerFilters,
  recapMonth,
  overviewFilters,
  periodRows,
  changeFilter,
  filterOptions,
  empty,
  recent,
  subset,
  selectedValues,
  withSelections,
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

const history = [{...rows[0], date:"2027-01-01"}, ...rows, {...rows[1], date:"2025-12-31"}];

test("Overview follows the newest recorded year and respects the latest-month preference", () => {
  const filters = overviewFilters(history, empty);
  assert.equal(filters.year, "2027");
  assert.deepEqual(periodRows(history, filters), history.slice(0,1));
  assert.equal(overviewFilters([], empty).year, "");
  assert.equal(overviewFilters(rows, empty).year, "2026");
  assert.equal(overviewFilters(history, {...empty, month:"2027-01"}).month, "2027-01");
});

test("changing Overview year clears the month and links the available filter options", () => {
  const january = overviewFilters(history, {...empty, month:"2027-01"});
  assert.deepEqual(filterOptions(history, january).year, ["2027","2026","2025"]);
  const previous = changeFilter(january, "year", "2026");
  assert.equal(previous.month, "");
  assert.deepEqual(filterOptions(history, previous).month, ["2026-03","2026-02"]);
  assert.deepEqual(filterOptions(history, {...previous, merchant:"Cafe"}).year, ["2026","2025"]);
  const all = changeFilter(january, "year", "");
  assert.deepEqual(periodRows(history, overviewFilters(history, all)), history);
  assert.equal(changeFilter(all, "month", "2025-12").year, "2025");
});

test("Overview totals and Activity drill-downs cover exactly the same year or month", () => {
  const year = {...empty, year:"2026"};
  for (const f of [year, {...year, month:"2026-02"}, {...year, category:"Shopping"}]) {
    const actual = matchingTransactions(history, {...initial,...ledgerFilters(f,{start:""})});
    assert.deepEqual(actual, periodRows(subset(history,f), f));
  }
  const prior = ledgerFilters({...year, year:"2027"}, {period:"2026-03"});
  assert.equal(prior.start, undefined);
  assert.equal(prior.period,"2026-03");
});

test("Overview recaps the previous calendar month and drills across the year boundary", () => {
  const latest = "2027-01-10";
  const period = recapMonth("2027-01", latest);
  assert.equal(period, "2026-12");
  assert.equal(recapMonth("2027-02", "2027-02-01"), "2027-01");
  assert.equal(recapMonth("2026-12", latest), "2026-12");
  assert.equal(recapMonth(undefined, undefined), undefined);
  const filters = ledgerFilters({...empty, year:"2027", merchant:"Cafe"}, {period});
  const december = {...rows[1], date:"2026-12-31"};
  assert.deepEqual(matchingTransactions([{...december,date:latest}, december], filters), [december]);
});

test("Overview multi-select keeps the same rows in totals and Activity",()=>{
  const period={...empty,year:"2026",month:"2026-02"};
  const selected={...selectedValues(period),category:["Food","Shopping"],merchant:["Cafe","Store"]};
  const filters=withSelections(period,selected);
  const expected=rows.slice(2);
  assert.deepEqual(periodRows(subset(rows,filters),filters),expected);
  assert.deepEqual(matchingTransactions(rows,ledgerFilters(filters)),expected);
  const narrowed=withSelections(filters,{...selected,category:["Food"]});
  assert.deepEqual(periodRows(subset(rows,narrowed),narrowed),[rows[4]]);
  assert.deepEqual(withSelections(narrowed,selectedValues(empty)),period);
  assert.deepEqual(matchingTransactions(rows,ledgerFilters(filters,{category:["Food"]})),[rows[4]]);
});

test("Overview includes missing payment sources under Unspecified in Activity",()=>{
  const history=[{...rows[0],payment:"—"}, {...rows[1],payment:"Card"}];
  const filters={...empty,payment:"Unspecified"};
  assert.deepEqual(subset(history,filters),[history[0]]);
  assert.deepEqual(matchingTransactions(history,ledgerFilters(filters)),[history[0]]);
});
