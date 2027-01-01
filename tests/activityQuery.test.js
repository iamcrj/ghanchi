import assert from "node:assert/strict";
import test from "node:test";
import {initial} from "../src/explorer.js";
import {activityResults, clearCriteria, dateSelection, dimensionOptions, statusSelection} from "../src/activityQuery.js";

const rows=[
  {date:"2027-01-01",category:"Home",subType:"Rent",payment:"Bank",amount:900},
  {date:"2026-12-03",category:"Food",subType:"Dining Out",merchant:"Cafe",payment:"Visa",amount:200,cashback:5},
  {date:"2026-12-02",category:"Food",subType:"Food Delivery",merchant:"Cafe",payment:"Bank",amount:100,refunds:10},
  {date:"2025-11-02",category:"Travel",subType:"Cabs",merchant:"Cab",payment:"Visa",amount:300}
];
const matches=f=>activityResults(rows,f).entries;
test("Activity defaults to 30 inclusive days but searches and filters span history",()=>{
  assert.deepEqual(matches(initial),rows.slice(0,2));
  assert.deepEqual(matches({...initial,sort:"low"}),[rows[1],rows[0]]);
  assert.deepEqual(matches({...initial,query:"Cafe"}),rows.slice(1,3));
  assert.deepEqual(matches({...initial,status:"refunds"}),[rows[2]]);
  assert.deepEqual(matches({...initial,category:["Travel"]}),[rows[3]]);
  assert.deepEqual(matches(dateSelection(initial,"all",rows[0].date)),rows);
  const range=dateSelection(initial,"30",rows[0].date);
  assert.deepEqual(matches({...range,query:"Cafe"}),[rows[1]]);
});
test("linked options count other filters and preserve multiple choices within a field",()=>{
  assert.deepEqual(dimensionOptions(rows,initial,"payment"),[["Bank",2],["Visa",2]]);
  const f={...initial,category:["Food"],payment:["Visa"]};
  assert.deepEqual(dimensionOptions(rows,f,"payment"),[["Bank",1],["Visa",1]]);
  assert.deepEqual(dimensionOptions(rows,f,"subType"),[["Dining Out",1]]);
  assert.deepEqual(matches({...f,payment:["Bank","Visa"]}),rows.slice(1,3));
  assert.deepEqual(dimensionOptions(rows,{...f,subType:["Cabs"]},"subType"),[["Cabs",0],["Dining Out",1]]);
});
test("dates and status can override smart search without losing the merchant",()=>{
  const f={...initial,query:"Cafe last month with cashback"};
  assert.deepEqual(matches(f),[rows[1]]);
  const refunds=statusSelection(f,"refunds");
  assert.deepEqual(matches(refunds),[rows[2]]);
  const year=dateSelection(refunds,"pick",rows[0].date,"2027");
  assert.equal(year.query,"Cafe");
  assert.deepEqual(matches(year),[]);
  assert.deepEqual(matches(clearCriteria({...year,query:""})),[rows[0]]);
});
test("custom date ranges and amount limits accept inclusive bounds and flag invalid input",()=>{
  const f={...initial,start:"2026-12-02",end:"2026-12-03",min:"100",max:"200"};
  assert.deepEqual(matches(f),rows.slice(1,3));
  for(const patch of [{min:"300"},{max:"-1"},{start:"2027-01-01"},{min:"1.234"},{quick:"custom",start:"",end:""}])
    assert.ok(activityResults(rows,{...f,...patch}).error);
  assert.deepEqual(activityResults([],initial).entries,[]);
});

test("Activity matches unformatted rupees and preserves year searches",()=>{
  assert.deepEqual(matches({...initial,query:"100.00"}),[rows[2]]);
  assert.deepEqual(matches({...initial,query:"2026"}),rows.slice(1,3));
});
test("subscription history ignores month keywords as well as date controls",()=>{
  const f={...initial,query:"Cafe this month",period:"2027"};
  assert.deepEqual(activityResults(rows,f,{subscriptions:true}).entries,rows.slice(1,3));
});

test("card drill-downs show only the purchases behind the estimate until cleared",()=>{
  const purchases=rows.map((r,i)=>({...r,txnId:"test-"+i}));
  const history={...initial,purchaseHistory:true};
  assert.deepEqual(activityResults(purchases,history).entries,[purchases[0],purchases[1],purchases[3]]);
  const gap={...initial,gapIds:["test-3"],category:["Travel"]};
  assert.deepEqual(activityResults(purchases,gap).entries,[purchases[3]]);
  assert.deepEqual(activityResults(purchases,clearCriteria(gap)).entries,purchases.slice(0,2));
});
