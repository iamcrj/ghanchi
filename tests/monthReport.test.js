import test from "node:test";
import assert from "node:assert/strict";
import {monthReport,annualGrid,merchantAlerts} from "../src/modern/monthReport.js";
import {merchantProfile} from "../src/spendingInsights.js";
import {runInNewContext} from "node:vm";
import {readFileSync} from "node:fs";

const row=(date,amount,description="Lunch")=>({date,amount,description,merchant:"Cafe",category:"Food",subType:"Dining Out",payment:"Card"});
const ordered=rows=>rows.sort((a,b)=>b.date.localeCompare(a.date));

test("forecast counts outstanding recurring bills once and excludes settled ones from extrapolation",()=>{
  const previous=["10","11","12"].flatMap(m=>[
    row("2026-"+m+"-01",1000,"Rent"),row("2026-"+m+"-18",200,"Bill"),row("2026-"+m+"-20",100,"Other "+m)]);
  const current=[row("2027-01-01",1000,"Rent")];
  const r=monthReport(ordered([...previous,...current]),[],"2027-01");
  assert.equal(r.due,20000);
  assert.equal(r.forecast,130000);
  assert.equal(r.before.spend,100000);
  assert.equal(r.total.count,1);
  assert.equal(monthReport(current,[],"2027-01").forecast,null);
  assert.equal(monthReport(ordered([...previous,...current]),[],"2026-12").forecast,null);
});
test("report reconciles credits, prior-only categories and lifestyle averages",()=>{
  const rows=ordered(Array.from({length:7},(_,i)=>row("2026-0"+(i+1)+"-01",i<3?100:200)));
  rows.splice(1,0,{...row("2026-06-01",30),category:"Travel",subType:"Cabs"});
  const r=monthReport(rows,[{date:"2026-07-01",paidBack:5000}],"2026-07");
  assert.deepEqual(r.lifestyle,[20000,10000]);
  assert.equal(r.total.cashNet,15000);
  assert.equal(r.before.spend,23000);
  assert.deepEqual(r.changes.at(-1),["Travel",-3000]);
});
test("merchant alerts exclude other owners, other merchants and the purchase day",()=>{
  const earlier=[1,2,3,4,5].map(day=>row("2026-01-0"+day,day*100));
  const current=row("2026-02-01",900);
  const list=ordered([current,...earlier,{...current,owner:"Other"},{...current,merchant:"Other"}]);
  assert.equal(merchantAlerts(list,"2026-02").length,1);
  assert.equal(merchantAlerts(list,"2026-02")[0].typical,30000);
  assert.equal(merchantProfile(list,"Cafe").name,"Cafe");
});
test("heatmap covers leap day, includes zero days in averages and excludes dates outside history",()=>{
  const rows=[row("2024-03-02",100),{...row("2024-02-29",200),cashback:10}];
  const grid=annualGrid(rows,"2024");
  assert.equal(grid.months.flat().length,366);
  assert.equal(grid.months[1][28].cashback,1000);
  assert.equal(grid.months[1][28].weekday,3);
  assert.equal(grid.quiet,1);
  assert.equal(grid.weekdays,10000);
  assert.equal(grid.weekends,10000);
  assert.equal(annualGrid(rows,"2024","Travel").quiet,3);
});
test("Apps Script extension keeps only 30 batch outcomes and no transaction details",()=>{
  const store=new Map();
  const context={PropertiesService:{getScriptProperties:()=>({getProperty:k=>store.get(k),setProperty:(k,v)=>store.set(k,v)})}};
  runInNewContext(readFileSync(new URL("../apps-script/SubmissionHistory.gs",import.meta.url),"utf8"),context);
  for(let i=0;i<35;i++)context.recordSubmissionHistory("editExpense",[{status:"success",notes:"private"},{status:"error"}]);
  const recent=context.recentSubmissionHistory();
  assert.equal(recent.length,30);
  assert.equal(recent[0].saved,1);
  assert.equal(recent[0].count,2);
  assert.equal(JSON.stringify(recent).includes("private"),false);
});

test("merchant frequency includes inactive months and aligns days across a year boundary",()=>{
  const other=date=>({...row(date,20),merchant:"Shop"});
  const rows=[other("2027-01-04"),row("2026-12-08",20),row("2026-12-03",20),other("2026-12-01")];
  assert.deepEqual(merchantProfile(rows,"Cafe").frequency,{
    month:"2027-01",previous:"2026-12",days:4,current:0,before:1
  });
  assert.equal(merchantProfile(rows.slice(0,3),"Cafe").frequency,null);
});
