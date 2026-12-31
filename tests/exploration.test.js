import test from "node:test";
import assert from "node:assert/strict";
import { behaviour, milestones, refreshChanges } from "../src/exploration.js";

const purchase=(txnId,date,amount,extra={})=>({txnId,date,amount,category:"Groceries",subType:"Online Groceries",
  merchant:"Shop",description:"Shop",payment:"A",cashback:0,refunds:0,...extra});

test("refresh differences ignore order, track retrospective credits and reconcile net in paise",()=>{
  const a=purchase("a","2026-01-01",150), b=purchase("b","2026-01-02",100), c=purchase("c","2026-01-02",50);
  assert.equal(refreshChanges([a,b],[b,a]).count,0);
  const d=refreshChanges([a,b],[c,{...a,notes:"paid",cashback:15.4,refunds:18}]);
  assert.deepEqual(d.added,[c]);
  assert.deepEqual(d.removed,[b]);
  assert.deepEqual(d.edited[0].changes,["notes","cashback","refunds"]);
  assert.deepEqual(d.delta,{spend:-5000,cashback:1540,refunds:1800,cashNet:-8340});
});

test("ambiguous and generated IDs do not produce misleading edits",()=>{
  const a=purchase("a","2026-01-01",20);
  const d=refreshChanges([a,a],[a,{...a,txnId:"legacy-1"}]);
  assert.equal(d.unreliable,true);
  assert.equal(d.count,0);
});

test("behaviour includes exact thresholds, excludes zero spend and compares through the same day",()=>{
  const rows=[purchase("1","2026-03-05",100),purchase("2","2026-03-05",50),
    purchase("3","2026-03-05",25),purchase("4","2026-03-05",0),
    purchase("5","2026-02-07",950),purchase("6","2026-02-05",100),purchase("7","2026-01-05",50)];
  const stats=behaviour(rows,"2026-03");
  assert.equal(stats.cutoff,5);
  assert.equal(stats.small[0].spend,7500);
  assert.equal(stats.small[1].count,3);
  assert.equal(stats.clusters[0].count,3);
  assert.equal(stats.frequency[0].days,1);
  assert.equal(stats.categories[0].rising,true);
  assert.deepEqual(stats.categories[0].totals,[5000,10000,17500]);
  assert.equal(behaviour(rows.filter(r=>r.date!=="2026-02-05"),"2026-03").categories[0].rising,false);
});

test("recurring increases use only history up to the chosen month",()=>{
  const rows=[4,3,2,1].map(m=>purchase(String(m),"2026-0"+m+"-12",m>=3?120:100));
  assert.equal(behaviour(rows,"2026-03").bills[0].change,2000);
  assert.equal(behaviour(rows,"2026-04").bills.length,0);
});

test("annual milestones include total cashback but card award excludes merchant bonuses",()=>{
  const card={type:"Credit card"};
  const rows=[purchase("a","2026-02-01",50000,{cashback:9500,reward:{issuer:5000,merchant:945000,card}}),
    purchase("b","2026-01-01",50000,{payment:"B",cashback:500,refunds:1000,reward:{issuer:50000,merchant:0,card}})];
  const result=milestones(rows);
  assert.deepEqual(result.reached.map(m=>m.date),["2026-02-01","2026-02-01"]);
  assert.equal(result.favourite.count,2);
  assert.equal(result.best.name,"B");
  assert.equal(milestones(rows.slice(0,1)).reached.length,0);
});
