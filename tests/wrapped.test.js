import test from "node:test";
import assert from "node:assert/strict";
import {wrappedStats} from "../src/modern/wrappedStats.js";

const row=(date,amount,merchant="Shop")=>({date,amount,merchant,category:"Shopping",payment:"Bank"});
test("Wrapped separates merchant promotions, bank rewards, refunds and Paid Back",()=>{
  const rows=[
    {...row("2027-01-07",1505),cashback:350.5,refunds:15,reward:{issuer:15050,merchant:20000}},
    {...row("2027-01-04",2000),cashback:200,payment:"Card",reward:{issuer:20000,merchant:0}},
    {...row("2027-01-01",3000,"Store"),cashback:300},
  ];
  const result=wrappedStats(rows,[{date:"2027-01-02",paidBack:5000},{date:"2026-01-01",paidBack:5000}],"2027");
  assert.equal(result.total.cashNet,558950);
  assert.equal(result.total.merchantBonus,20000);
  assert.equal(result.total.unsplit,30000);
  assert.equal(result.card.name,"Card");
  assert.equal(result.merchant.name,"Shop");
  assert.equal(result.peak.date,"2027-01-01");
  assert.equal(result.longest,2);
  assert.equal(result.quiet,4);
});
test("month comparisons use equivalent dates across New Year",()=>{
  const result=wrappedStats([row("2027-01-02",100),row("2026-12-30",1000),row("2026-12-01",500)],[],"2027-01");
  assert.deepEqual(result.improvement,{name:"Shopping",drop:40000,from:"2026-12-01",to:"2026-12-02"});
  assert.equal(result.card,undefined);
});
test("Wrapped omits comparisons without baseline history and handles empty data",()=>{
  assert.equal(wrappedStats([],[],"2027"),null);
  const result=wrappedStats([row("2026-04-12",20,"")],[],"2026");
  assert.equal(result.improvement,undefined);
  assert.equal(result.merchant,undefined);
  assert.equal(result.longest,0);
});
