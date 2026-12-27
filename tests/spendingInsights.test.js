import test from "node:test";
import assert from "node:assert/strict";
import { comparison, habits, merchantProfile, split, classKey, tripKey } from "../src/spendingInsights.js";

const item = (date,amount,extra={}) => ({date,amount,category:"Food",subType:"Food Delivery",payment:"Card",description:"Dinner",merchant:"Cafe",...extra});

test("comparison aligns partial months, crosses years and fully explains net change",()=>{
  const rows = [
    item("2026-01-10",110,{cashback:2}),item("2026-01-03",55,{merchant:"Bakery",description:"Cake",refunds:10}),
    item("2025-12-25",1000),item("2025-12-10",90,{cashback:4}),item("2025-11-10",85),
  ];
  const result = comparison(rows,"2026-01",rows[0]);
  assert.equal(result.days,10);
  assert.equal(result.then.count,1);
  assert.equal(result.now.cashNet,15300);
  assert.deepEqual(result.effects,{frequency:9000,average:-1500,cashback:200,refunds:-1000});
  assert.equal(Object.values(result.effects).reduce((a,b)=>a+b),result.now.cashNet-result.then.cashNet);
  assert.equal(result.newcomers[0].name,"Bakery");
  assert.equal(result.singles[0].description,"Cake");
  assert.deepEqual(result.recurring,[]);
});

test("higher recurring expenses require three consecutive months",()=>{
  const rows = [item("2026-03-05",125),item("2026-02-04",100),item("2026-01-05",90)];
  assert.deepEqual(comparison(rows,"2026-03",rows[0]).recurring,[["Dinner",2500]]);
  assert.deepEqual(comparison(rows.slice(0,2),"2026-03",rows[0]).recurring,[]);
});

test("habits count distinct days, small purchases and weekend averages including quiet days",()=>{
  const rows = [item("2026-01-01",100),item("2026-01-01",250),item("2026-01-02",200),item("2026-01-04",120),item("2026-01-07",0)];
  const result = habits(rows,"2026-01",8);
  assert.equal(result.longestOn,2);
  assert.equal(result.longestOff,4);
  assert.equal(result.quiet,5);
  assert.equal(result.small.spend,22000);
  assert.equal(result.weekends,6000);
  assert.equal(result.weeks[0].amount,67000);
});

test("merchant profile includes skipped months and excludes refunds from rate ranking",()=>{
  const rows = [item("2025-12-31",100,{cashback:5}),item("2026-02-01",150,{payment:"Other",refunds:150,cashback:15})];
  const profile = merchantProfile(rows,"Cafe");
  assert.equal(profile.months,3);
  assert.equal(profile.gap,32);
  assert.equal(profile.best.name,"Card");
  assert.equal(profile.cashNet,8000);
  assert.equal(profile.monthly[0].name,"2026-02");
});

test("classification changes and trip tags leave source records intact",()=>{
  const row = Object.freeze(item("2026-01-04",100,{txnId:"abc"}));
  assert.equal(split([row],{})[0].name,"Discretionary");
  assert.equal(split([row],{[classKey(row)]:"Essential"})[0].name,"Essential");
  assert.equal(tripKey(row),"abc");
  assert.equal(tripKey({...row,txnId:"legacy-1"}),tripKey({...row,txnId:"legacy-23"}));
});
