import test from "node:test";
import assert from "node:assert/strict";
import { cardSuggestions, categoryRates, rankSources } from "../src/cardStats.js";

const rows = [
  ["A", 10, 5], ["A", 990, 0], ["B", 200, 10], ["—", 20, 19], ["C", 0, 0]
].map(([payment, amount, cashback]) => ({ payment, amount, cashback, category:"Food", subType:"Dining Out" }));

test("category rankings use aggregate cashback over spend and exclude missing and zero-spend sources", () => {
  const [{ sources }] = categoryRates(rows, "category", 1);
  assert.deepEqual(sources.map(g => g.name), ["B", "A"]);
  assert.equal(categoryRates(rows, "subType", 2)[0].sources[0].name, "A");
  assert.deepEqual(categoryRates(rows, "category", 3), []);
});

test("source ranking keeps unknown payments and subtracts refunds from net", () => {
  const groups = rankSources([...rows, {payment:"A", amount:10, refunds:7}], "cashNet");
  assert.equal(groups[0].cashNet, 99800);
  assert.ok(groups.some(g => g.name === "—"));
});

test("suggestions require competing cards, a positive rate and enough purchases", () => {
  assert.deepEqual(cardSuggestions(rows), []);
  assert.deepEqual(cardSuggestions(rows, 1)[0].leaders.map(g => g.name), ["B"]);
  assert.deepEqual(cardSuggestions(rows.map(r => ({...r, cashback:0})), 1), []);
  const tied = ["A","B","Pay Balance"].flatMap(payment =>
    Array(3).fill({payment, subType:"Online Groceries", amount:100, cashback:5}));
  const [pick] = cardSuggestions(tied);
  assert.equal(pick.compared, 2);
  assert.deepEqual(pick.leaders.map(g => g.name), ["A","B"]);
});
