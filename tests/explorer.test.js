import assert from "node:assert/strict";
import test from "node:test";
import { amountInPaise, matchingTransactions, grouped, opportunities, unusual, lifestyle, timeline } from "../src/explorer.js";

const row = (date,amount,extra={})=>({date,amount,category:"Food",subType:"Food Delivery",merchant:"Swiggy",payment:"A",...extra});
const rows = [row("2027-01-20",600,{payment:"B"}),row("2026-12-22",510,{cashback:5,refunds:10}),row("2026-12-02",500),row("2026-11-30",700)];

test("smart search handles year boundaries, strict amounts and transaction privacy",()=>{
  assert.deepEqual(matchingTransactions(rows,{query:"Show Swiggy expenses above ₹500 last month"},"2027-01"),[rows[1]]);
  assert.equal(matchingTransactions(rows,{query:"swiggy under ₹1,000 with no cashback"}).length,3);
  assert.equal(matchingTransactions([{...rows[0],txnId:"SECRET"}],{query:"SECRET"}).length,0);
});
test("filters intersect across fields, include endpoints, and sort before grouping",()=>{
  const result=matchingTransactions(rows,{category:["Food","Travel"],payment:["A","B"],start:"2026-12-02",end:"2027-01-20",min:500,max:600,sort:"low"});
  assert.deepEqual(result,[rows[2],rows[1],rows[0]]);
  assert.equal(grouped(result,"month")[0].cashNet,99500);
  assert.deepEqual(matchingTransactions(rows,{status:"refunds"}),[rows[1]]);
});
test("optimizer requires a competing source and ignores refunded payments",()=>{
  const history = ["A","B"].flatMap(payment=>Array.from({length:3},()=>row("2026-12-22",100,{payment,cashback:payment==="A"?5:2})));
  assert.equal(opportunities(history,history)[0].extra,900);
  assert.equal(opportunities([rows[1]],history).length,0);
  assert.equal(opportunities(history,history.slice(1)).length,0);
});
test("alerts, lifestyle and timeline handle low volume and missing months",()=>{
  const high=row("2027-03-02",4000);
  assert.deepEqual(unusual([high],rows),[]);
  assert.deepEqual(unusual([high],[...rows,high]),[high]);
  assert.equal(timeline([high,...rows],high.date)[0].previous,undefined);
  assert.equal(lifestyle(high),"Discretionary");
  assert.equal(lifestyle({...high,subType:"Offline Groceries"}),"Essentials");
});

test("priority drill-down matches the selected month and keeps categories scoped",()=>{
  const food = row("2026-11-01",100);
  const rent = row("2026-11-03",500,{category:"Home",subType:"Rent"});
  const misc = row("2026-11-04",40,{subType:""});
  const shopping = row("2026-11-02",70,{category:"Shopping",subType:"Online Shopping"});
  const entries = [row("2026-12-01",50),food,rent,misc,shopping];
  const select = (priority,category=[])=>matchingTransactions(entries,{priority,period:"2026-11",category},"2026-12");
  assert.deepEqual(select("Essential"),[rent]);
  assert.deepEqual(select("Discretionary"),[shopping,food]);
  assert.deepEqual(select("Unassigned"),[misc]);
  assert.deepEqual(select("Discretionary",["Food"]),[food]);
});

test("quick search accepts exact rupee amounts, including paise and Indian grouping",()=>{
  for (const text of ["123456.5","₹1,23,456.50","Rs. 123,456.50","INR 123456.50"]) {
    assert.equal(amountInPaise(text),12345650);
  }
  assert.equal(amountInPaise("0"),0);
  assert.equal(amountInPaise("₹0.05"),5);
  for (const text of ["12,34","2026-12-01","500.555","",">100"]) assert.equal(amountInPaise(text),null);
});

test("exact search matches gross amount to the paise, independent of refunds and numeric notes",()=>{
  const purchase = row("2025-01-01",123456.5,{cashback:25,refunds:10});
  const entries = [row("2026-02-11",123456.51,{notes:"123456.50"}),purchase];
  assert.deepEqual(matchingTransactions(entries,{query:"₹1,23,456.50",period:""},"2026-02"),[purchase]);
  assert.deepEqual(matchingTransactions(entries,{query:"Swiggy INR 123456.5"}),[purchase]);
  assert.deepEqual(matchingTransactions(entries,{query:"Swiggy ₹500"}),[]);
  assert.deepEqual(matchingTransactions(rows,{query:"2027"}),[rows[0]]);
});
