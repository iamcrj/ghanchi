import test from "node:test";
import { mostUsedCard } from "../src/cardStats.js";
import assert from "node:assert/strict";
import { cardDirectory, cycleDates, sourceTypes, statements } from "../src/cardDetails.js";

const cards = cardDirectory([
  {name:"One",type:"Credit Card",statementDate:21},
  {name:"Two",type:"Debit Card",statementDate:10},
  {name:"Three",type:"Bank"},
  {name:"Four",type:"Wallet"},
  {name:"Other",type:"Credit Card",statementDate:32},
]);
const row = (date, payment = "One") => ({date,payment,amount:100,cashback:5,refunds:3});

test("statement day belongs to the ending cycle, including at year end", () => {
  assert.deepEqual(cycleDates(21,"2026-12-21"),{start:"2026-11-22",end:"2026-12-21",daysLeft:0});
  assert.deepEqual(cycleDates(21,"2026-12-22"),{start:"2026-12-22",end:"2027-01-21",daysLeft:30});
  assert.equal(cycleDates(1,"2027-01-01",-1).start,"2026-11-02");
});

test("statement days beyond month end clamp without shifting subsequent cycles", () => {
  assert.equal(cycleDates(31,"2028-02-07").end,"2028-02-29");
  assert.deepEqual(cycleDates(31,"2027-03-01"),{start:"2027-03-01",end:"2027-03-31",daysLeft:30});
});

test("only configured credit cycles count, excluding future purchases", () => {
  const rows = [row("2026-12-21"),row("2026-12-22"," ONE "),row("2026-12-23"),row("2026-12-22","Two")];
  const result = statements(rows,cards,"2026-12-22");
  assert.equal(result.length,1);
  assert.equal(result[0].count,1);
  assert.equal(result[0].cashNet,9200);
  assert.deepEqual(result[0].sources,[" ONE "]);
  assert.equal(statements(rows,cards,"2026-12-22",-1)[0].count,1);
});

test("type breakdown preserves unknown sources and all recorded spending", () => {
  const groups = sourceTypes(["One","Two","Three","Four","—","Unknown"].map(s=>row("2026-12-22",s)),cards);
  assert.equal(groups.length,5);
  assert.equal(groups.find(g=>g.type==="Unclassified").count,2);
  assert.equal(groups.reduce((sum,g)=>sum+g.spend,0),60000);
  assert.equal(cardDirectory(undefined).size,0);
});

test("the most-used card takes priority over higher spend, bank activity and unspecified sources", () => {
  const bank = {name:"Three", count:30, spend:30000};
  const debit = {name:"Two", count:6, spend:1000};
  const credit = {name:"One", count:5, spend:9000};
  const unknown = {name:"—", count:50, spend:90000};
  assert.equal(mostUsedCard([bank, credit, debit, unknown],cards),debit);
  assert.equal(mostUsedCard([{...debit,count:5}, credit],cards),credit);
  assert.equal(mostUsedCard([bank,unknown],cards),bank);
  assert.equal(mostUsedCard([],cards),undefined);
});
