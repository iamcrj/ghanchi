import test from "node:test";
import assert from "node:assert/strict";
import { cardDirectory } from "../src/cardDetails.js";
import { monthGrid, timeline, intelligence, simulate, cardEstimates } from "../src/modern/discovery.js";

const cards = cardDirectory([
  {name:"One",type:"Credit Card",statementDate:31},
  {name:"Two",type:"Credit Card",statementDate:29},
  {name:"Bank",type:"Bank"},
]);
const row=(date,amount=100,payment="One")=>({date,amount,payment,category:"Food",merchant:"Cafe",cashback:5,refunds:0});

test("heatmap counts covered days only and shows shared closing days in leap years",()=>{
  const grid=monthGrid([row("2024-02-04")],"2024-02","2024-02-02","2024-02-07",cards);
  assert.equal(grid.days.length,29);
  assert.equal(grid.offset,3);
  assert.equal(grid.streak.longest,3);
  assert.equal(grid.streak.quiet,5);
  assert.equal(grid.days[3].cashNet,9500);
  assert.deepEqual(grid.days.at(-1).cards,["One","Two"]);
  assert.equal(grid.days.at(-1).covered,false);
});

test("timeline keeps first appearances, spending thresholds and the highest day",()=>{
  const events=timeline([row("2026-02-03",60000),row("2026-01-03",50000)]);
  assert.equal(events.find(e=>e.kind==="Milestones").value,10000000);
  assert.equal(events.find(e=>e.kind==="Merchants").date,"2026-01-03");
  assert.equal(events.find(e=>e.title==="Highest spending day").date,"2026-02-03");
});

test("recommendations separate small samples, banks, refunds and recent card history",()=>{
  const history=[row("2026-01-01"),row("2026-08-01"),row("2026-12-01"),row("2026-12-01",20,"Two"),
    row("2026-12-01",10,"Bank"),{...row("2026-12-01"),refunds:50}];
  const list=cardEstimates(history,cards,100000,"2026-12-29","2026-12-29");
  assert.equal(list.length,2);
  assert.equal(list[0].recent.count,1);
  assert.equal(list[0].days,2);
  assert.equal(list[0].extra,5000);
  assert.equal(list[0].name,"One");
});

test("monthly savings never apply cashback to removed spending",()=>{
  const total={cashNet:18000}, selected={cashNet:9000,cashback:1000,spend:10000};
  assert.deepEqual(simulate(total,selected,1,20,0,.2),{saving:2600,rewards:800,reduced:1800,after:15400,annual:31200});
  assert.equal(simulate(total,selected,1,0,20000,.2).rewards,0);
  assert.equal(simulate(total,selected,1,0,0,.05).saving,0);
});

test("forecasts and rising costs use actual dates and require history",()=>{
  const rows=["01","02","03","04"].map((m,i)=>row("2026-"+m+"-01",(i+1)*100));
  const result=intelligence(rows,"2026-04","2026-04-10");
  assert.equal(result.forecast,120000);
  assert.equal(result.growth.name,"Food");
  assert.equal(result.limit,10);
  assert.equal(intelligence(rows,"2026-04","2026-04-04").forecast,null);
});

test("missing history does not imply zero-spend streaks, forecasts or card recommendations",()=>{
  const data=[row("2026-01-14")];
  const future=monthGrid(data,"2026-02","2026-01-14","2026-01-14",cards);
  assert.equal(future.streak,null);
  assert.equal(future.days.at(-1).cards.length,2);
  assert.equal(intelligence(data,"2026-01","2026-01-14").forecast,null);
  assert.deepEqual(cardEstimates(data,new Map(),10000,"2026-01-14","2026-01-14"),[]);
});
test("anomalies require five prior purchases and use the median of both middle amounts",()=>{
  const data=[1,2,3,5,6,7].map((v,i)=>row("2026-01-0"+(i+1),v));
  const latest=row("2026-01-08",12);
  const result=intelligence([...data,latest],"2026-01",latest.date);
  assert.equal(result.outlier.row,latest);
  assert.equal(result.outlier.ratio,3);
});
