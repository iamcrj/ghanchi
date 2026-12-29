import { rewardStats, rewardGroups, limitProgress } from "../src/rewards.js";
import test from "node:test";
import assert from "node:assert/strict";
import { allocateRewards, cardDirectory, statements } from "../src/cardDetails.js";
import { summarize, transaction } from "../src/analytics.js";
import { cardSuggestions } from "../src/cardStats.js";
import { matchingTransactions, opportunities } from "../src/explorer.js";
import { cardEstimates } from "../src/modern/discovery.js";

const cards = cardDirectory([
  {name:"HSBC Liv+", type:"Credit Card", statementDate:27, cashbackRate:10, cashbackLimit:1200},
  {name:"HDFC Swiggy", type:"Credit Card", statementDate:13, cashbackRate:"10%", cashbackLimit:1500, baseAmount:249},
  {name:"Other", type:"Credit Card", statementDate:15, cashbackRate:null},
]);
const row = (amount, cashback, extra={}) => ({
  payment:"HSBC Liv+", date:"2026-12-02", subType:"Online Groceries", amount, cashback, ...extra,
});

test("recorded rewards split independently of refunds, with missing rates left unallocated", () => {
  const rows = allocateRewards([row(1505,350.5,{refunds:18}),row(200,3),row(100,12,{payment:"Other"}),row(400,0)],cards);
  assert.deepEqual(rows.map(r=>r.reward?.issuer),[15050,300,undefined,0]);
  assert.equal(rows[0].reward.merchant,20000);
  assert.equal(transaction(rows[0]).back,36850);
  assert.equal(summarize(rows).unsplit,1200);
  assert.equal(summarize(rows).cashback,36550);
  assert.deepEqual(matchingTransactions(rows,{status:"bonus"}),[rows[0]]);
  assert.deepEqual(matchingTransactions(rows,{status:"issuer"}),rows.slice(0,2));
  assert.deepEqual(matchingTransactions(rows,{status:"unsplit"}),[rows[2]]);
});

test("Swiggy requires more than 249 and never creates unrecorded cashback", () => {
  const rows = allocateRewards([248,249,249.1,250].map(amount=>row(amount,30,{payment:"HDFC Swiggy"})),cards);
  assert.deepEqual(rows.map(r=>r.reward.issuer),[0,0,2491,2500]);
  assert.deepEqual(rows.map(r=>r.reward.merchant),[3000,3000,509,500]);
});

test("cap follows chronological purchases across months and resets after closing day", () => {
  const rows = allocateRewards([
    row(1000,150,{date:"2026-12-28"}),
    row(1000,150,{date:"2026-12-27",txnId:"T2"}),
    row(1000,150,{date:"2026-12-27",txnId:"T1"}),
    row(11500,1250,{date:"2026-11-28"}),
  ],cards);
  assert.deepEqual(rows.map(r=>r.reward.issuer),[10000,0,5000,115000]);
  assert.equal(rows[2].reward.merchant,10000);
  assert.equal(summarize(rows.slice(1,3)).issuer,5000);
  assert.equal(statements(rows,cards,"2026-12-27").find(c=>c.name==="HSBC Liv+").issuer,120000);
});

test("bonuses cannot win card recommendations and estimates use full cycle history", () => {
  const group = Array.from({length:3},()=>row(100,50));
  const rows = allocateRewards([...group,...group.map(r=>({...r,payment:"Other",cashback:12}))],cards);
  assert.equal(cardSuggestions(rows)[0].leaders[0].name,"Other");
  const history = allocateRewards([...group,row(11690,1169,{subType:"Dining Out"}),row(100,0,{payment:"Other"}),row(100,0,{payment:"Other"}),row(100,0,{payment:"Other"})],cards);
  assert.equal(cardEstimates(history.slice(0,3),cards,10000,"2026-12-12","2026-12-12",history)[0].extra,100);
  assert.equal(opportunities(history,history)[0].extra,100);
});

test("reward views keep zero earners, refunds, unsplit amounts and merchant-only rewards distinct", () => {
  const rows=allocateRewards([
    row(1505,350.50,{category:"Groceries"}),
    row(200,20,{category:"Food",payment:"HDFC Swiggy"}),
    row(100,0,{category:"Groceries",refunds:100}),
    row(300,9,{category:"Food",payment:"Other"}),
  ],cards);
  const stats=rewardStats(rows);
  assert.equal(stats.cashback,37950);
  assert.equal(stats.issuer,15050);
  assert.equal(stats.merchantBonus,22000);
  assert.equal(stats.unsplit,900);
  assert.equal(stats.rewardedSpend,200500);
  assert.deepEqual(stats.missed,[rows[2]]);
  assert.deepEqual(rewardStats(rows,"issuer").earned,[rows[0]]);
  assert.deepEqual(rewardStats(rows,"merchantBonus").earned,rows.slice(0,2));
  assert.deepEqual(rewardStats(rows,"unsplit").earned,[rows[3]]);
  assert.equal(rewardStats([rows[3]]).unsplit,900);
  const [groceries,food]=rewardGroups(rows,"category","issuer");
  assert.equal(groceries.spend,160500);
  assert.equal(groceries.issuer,15050);
  assert.equal(food.earned.length,0);
  assert.equal(food.missed.length,2);
});

test("reward groups retain all rows and sort months newest first",()=>{
  const rows=[row(42,2,{date:"2026-11-30"}),row(30,0,{date:"2026-12-02"})];
  assert.deepEqual(rewardGroups(rows,"month").map(m=>m.name),["2026-12","2026-11"]);
  for(const field of ["payment","category","subType","merchant"]) {
    const groups=rewardGroups(rows,field);
    assert.equal(groups.length,1);
    assert.deepEqual(groups[0].entries,rows);
    assert.equal(groups[0].cashback,200);
  }
});

test("cycle tracker uses issuer amounts, respects purchase thresholds and handles missing limits",()=>{
  const terms=cards.get("hdfc swiggy").terms;
  assert.deepEqual(limitProgress({terms,issuer:12500,merchantBonus:20000}),
    {used:12500,left:137500,ratio:12500/150000,eligibleSpend:1375000});
  assert.equal(limitProgress({terms,issuer:149999}).eligibleSpend,24901);
  assert.equal(limitProgress({terms,issuer:150000}).eligibleSpend,0);
  assert.equal(limitProgress({terms:{...terms,limit:null}}),null);
});
