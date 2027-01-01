import {test} from "node:test";
import assert from "node:assert/strict";
import {available, clearExpenseCache, loadExpenses} from "../src/expenses.js";
import {sendBatch} from "../src/batchRequests.js";
import {cardDirectory} from "../src/cardDetails.js";

const urls = {Chirag:"https://one.test",Ghanishtha:"https://two.test"};
const load = (view,forceRefresh=false)=>loadExpenses(undefined,{view,forceRefresh},urls);
const configs = {allowGet:1,allowInsert:1,allowEdit:1,allowDelete:1};
function response(url) {
  const first = url===urls.Chirag;
  return Response.json({configs,
    expenses:[{txn_id:"TXN-20270101-0001",date:"2027-01-01",amount:first?100:200,source:"Bank"}],
    cardDetails:[{name:"Bank",type:"Credit",statementDate:first?5:10}]});
}

test("Combined preserves overlapping IDs and card names and has no write permissions",async t=>{
  t.mock.method(globalThis,"fetch",async url=>response(url));
  const {rows,metadata} = await load("Combined",true);
  assert.equal(rows.length,2);
  assert.equal(new Set(rows.map(row=>row.txnId)).size,2);
  assert.equal(rows.reduce((sum,row)=>sum+row.amount,0),300);
  const cards=cardDirectory(metadata.cardDetails);
  assert.deepEqual(rows.map(row=>cards.get(row.payment.toLowerCase()).day),[5,10]);
  for(const action of ["add","edit","delete"]) {
    assert.deepEqual(await sendBatch(urls.Chirag,metadata.configs,action,[]),{denied:true});
    assert.deepEqual(await sendBatch(undefined,configs,action,[]),{denied:true});
  }
});

test("separate caches are reused, refreshed together and cleared individually",async t=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  t.after(()=>{
    if(previous) Object.defineProperty(globalThis,"localStorage",previous);
    else delete globalThis.localStorage;
  });
  const data=new Map(), calls=[];
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
    setItem:(k,v)=>data.set(k,v), getItem:k=>data.get(k), removeItem:k=>data.delete(k)
  }});
  t.mock.method(globalThis,"fetch",async url=>{ calls.push(url); return response(url); });
  await load("Chirag");
  await load("Combined");
  const result=await load("Ghanishtha");
  assert.equal(result.rows[0].amount,200);
  assert.equal(result.rows[0].txnId,"TXN-20270101-0001");
  assert.deepEqual(calls,Object.values(urls));
  clearExpenseCache("Ghanishtha");
  await load("Combined");
  assert.deepEqual(calls.slice(2),[urls.Ghanishtha]);
  await load("Combined",true);
  assert.deepEqual(calls.slice(3),Object.values(urls));
  clearExpenseCache();
  assert.equal(data.size,0);
});

test("Combined never substitutes sample data or shows partial totals",async t=>{
  assert.equal(available("Combined",{Chirag:urls.Chirag}),false);
  assert.equal(available("Combined",{...urls,Ghanishtha:urls.Chirag}),false);
  t.mock.method(globalThis,"fetch",async url=>url===urls.Chirag?response(url):Response.error());
  await assert.rejects(load("Combined",true),/Could not reach/);
});
