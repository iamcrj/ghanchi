import {test,beforeEach} from "node:test";
import assert from "node:assert/strict";
import {available, clearExpenseCache, loadExpenses, refreshTargets} from "../src/expenses.js";
import {sendBatch} from "../src/batchRequests.js";
import {cardDirectory,remainingLimit} from "../src/cardDetails.js";

const urls = {Chirag:"https://one.test",Ghanishtha:"https://two.test"};
const load = (view,forceRefresh=false)=>loadExpenses(undefined,{view,forceRefresh},urls);
const configs = {allowGet:1,allowInsert:1,allowEdit:1,allowDelete:1};
function configUrl(url) {
  return new URL("?type=configs",url).href;
}
function configuration(first=true) {
  return {success:true,dataConfigs:configs,categories:["Food","New"],subCategories:["Dining Out"],
    paymentSources:["Bank","New card"],cardConfigs:[{name:"Bank",type:"Credit",statementDate:first?5:10,cashbackRate:5}]};
}
function response(url) {
  if (url===configUrl(urls.Chirag) || url===configUrl(urls.Ghanishtha))
    return Response.json(configuration(url===configUrl(urls.Chirag)));
  return Response.json({success:true,expenses:[{txn_id:"TXN-20270101-0001",date:"2027-01-01",
    amount:url===urls.Chirag?100:200,source:"Bank",cashback:12}]});
}

let data;
beforeEach(t=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,"localStorage");
  t.after(()=>{
    if(previous) Object.defineProperty(globalThis,"localStorage",previous);
    else delete globalThis.localStorage;
  });
  data=new Map();
  Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
    setItem:(k,v)=>data.set(k,v), getItem:k=>data.get(k), removeItem:k=>data.delete(k)
  }});
});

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
  const calls=[];
  t.mock.method(globalThis,"fetch",async url=>{ calls.push(url); return response(url); });
  await load("Chirag");
  await load("Combined");
  const result=await load("Ghanishtha");
  assert.equal(result.rows[0].amount,200);
  assert.equal(result.rows[0].txnId,"TXN-20270101-0001");
  assert.deepEqual(calls,[configUrl(urls.Chirag),urls.Chirag,configUrl(urls.Ghanishtha),urls.Ghanishtha]);
  clearExpenseCache("Ghanishtha");
  await load("Combined");
  assert.deepEqual(calls.slice(4),[urls.Ghanishtha]);
  await load("Combined",true);
  assert.deepEqual(calls.slice(5),Object.values(urls));
  clearExpenseCache();
  assert.equal(data.size,2);
  await load("Combined");
  assert.deepEqual(calls.slice(7),Object.values(urls));
});

test("Combined never substitutes sample data or shows partial totals",async t=>{
  assert.equal(available("Combined",{Chirag:urls.Chirag}),false);
  assert.equal(available("Combined",{...urls,Ghanishtha:urls.Chirag}),false);
  t.mock.method(globalThis,"fetch",async url=>url===urls.Ghanishtha?Response.error():response(url));
  await assert.rejects(load("Combined",true),/Could not reach/);
});

test("configuration has no TTL and replaces old embedded permissions and rewards on cached rows", async t=>{
  const calls=[];
  const now=Date.now();
  const clock=t.mock.method(Date,"now",()=>now);
  let config=configuration();
  data.set("ghanchi:expenses:v1",JSON.stringify({url:urls.Chirag,savedAt:now,data:{
    configs:{allowGet:0},cardDetails:[],expenses:[{date:"2027-01-01",amount:100,cashback:12,source:"Bank"}]}}));
  t.mock.method(globalThis,"fetch",async url=>{
    calls.push(url);
    return url===configUrl(urls.Chirag)?Response.json(config):response(url);
  });
  const cached=await load("Chirag");
  assert.deepEqual(calls,[configUrl(urls.Chirag)]);
  assert.equal(cached.rows[0].reward.issuer,500);
  assert.equal(cached.metadata.configs.allowEdit,1);
  assert.deepEqual(cached.metadata.configs.paymentSources,["Bank","New card"]);
  config.cardConfigs[0].cashbackRate=10;
  config.dataConfigs={...configs,allowEdit:0};
  clock.mock.mockImplementation(()=>now+365*86400000);
  const expired=await load("Chirag");
  assert.equal(expired.rows[0].reward.issuer,500);
  assert.deepEqual(calls.slice(1),[urls.Chirag]);
  const fresh=await loadExpenses(undefined,{refreshConfig:true},urls);
  assert.equal(fresh.metadata.configs.allowEdit,0);
  assert.equal(fresh.rows[0].reward.issuer,1000);
  assert.equal(fresh.rows[0].reward.merchant,200);
  assert.deepEqual(calls.slice(2),[configUrl(urls.Chirag),urls.Chirag]);
  await load("Chirag",true);
  assert.deepEqual(calls.slice(4),[urls.Chirag]);
});

test("overlapping requests share one config download and Combined refreshes both configurations",async t=>{
  const calls=[];
  t.mock.method(globalThis,"fetch",async url=>{calls.push(url);return response(url)});
  await Promise.all([load("Chirag"),load("Combined")]);
  assert.equal(calls.filter(url=>url===configUrl(urls.Chirag)).length,1);
  calls.length=0;
  await loadExpenses(undefined,{view:"Combined",refreshConfig:true},urls);
  assert.deepEqual(calls.sort(),Object.values(urls).flatMap(url=>[configUrl(url),url]).sort());
});

test("failed configuration refresh preserves the valid copy and read denial blocks cached expenses",async t=>{
  let config=configuration();
  let reads=0;
  t.mock.method(globalThis,"fetch",async url=>{
    if(url===configUrl(urls.Chirag)) return Response.json(config);
    reads++;
    return response(url);
  });
  await load("Chirag");
  config={success:false};
  await assert.rejects(loadExpenses(undefined,{refreshConfig:true},urls),/configuration/);
  assert.equal((await load("Chirag")).metadata.configs.allowGet,1);
  config={...configuration(),dataConfigs:{...configs,allowGet:0}};
  await assert.rejects(loadExpenses(undefined,{refreshConfig:true},urls),{denied:true});
  await assert.rejects(load("Chirag"),{denied:true});
  assert.equal(reads,1);
  assert.equal(data.has("ghanchi:expenses:v1"),false);
  config=configuration();
  await loadExpenses(undefined,{refreshConfig:true},urls);
  assert.equal(reads,2);
});

test("header and pull refresh share five minutes per source and Settings can always refresh",async t=>{
  const now=Date.now();
  const clock=t.mock.method(Date,"now",()=>now);
  const calls=[];
  t.mock.method(globalThis,"fetch",async url=>{calls.push(url);return response(url)});
  const manual=(view,settings=false)=>loadExpenses(undefined,{view,manualTargets:refreshTargets(view,urls,settings)},urls);
  await load("Combined");
  assert.deepEqual(refreshTargets("Combined",urls),["Chirag","Ghanishtha"]);
  calls.length=0;
  await manual("Chirag");
  assert.deepEqual(refreshTargets("Chirag",urls),[]);
  assert.deepEqual(refreshTargets("Combined",urls),["Ghanishtha"]);
  await manual("Combined");
  assert.deepEqual(calls,Object.values(urls));
  assert.deepEqual(refreshTargets("Combined",urls),[]);
  clock.mock.mockImplementation(()=>now+299999);
  assert.deepEqual(refreshTargets("Combined",urls),[]);
  await manual("Ghanishtha",true);
  await manual("Ghanishtha",true);
  assert.deepEqual(calls.slice(2),[urls.Ghanishtha,urls.Ghanishtha]);
  clock.mock.mockImplementation(()=>now+300000);
  assert.deepEqual(refreshTargets("Combined",urls),["Chirag"]);
  await load("Chirag",true);
  assert.deepEqual(refreshTargets("Chirag",urls),["Chirag"]);
});

test("failed refreshes can be retried immediately",async t=>{
  t.mock.method(globalThis,"fetch",async url=>url===urls.Chirag?Response.error():response(url));
  await assert.rejects(loadExpenses(undefined,{manualTargets:["Chirag"]},urls),/Could not reach/);
  assert.deepEqual(refreshTargets("Chirag",urls),["Chirag"]);
});

test("Combined preserves each issuer's limit usage when both owners have the same card",async t=>{
  t.mock.method(globalThis,"fetch",async url=>{
    if (!url.includes("configs")) return response(url);
    const config=configuration();
    config.cardConfigs[0].cashbackLimit=15;
    return Response.json(config);
  });
  const {rows,metadata}=await load("Combined");
  const cards=cardDirectory(metadata.cardDetails);
  assert.deepEqual(rows.map(row=>row.reward.card.name),rows.map(row=>row.payment));
  assert.deepEqual([...cards.values()].map(card=>remainingLimit(rows,card,"2027-01-02")),[1000,500]);
});

test("Paid Back is cached per profile and Combined keeps both entries outside expenses",async t=>{
  let reads=0;
  t.mock.method(globalThis,"fetch",async url=>{
    if (url.includes("configs")) return response(url);
    reads++;
    const data=await response(url).json();
    return Response.json({...data,moneybacks:[{date:"01-Jan-2027",type:"Groceries",amount:25.50}]});
  });
  const first=await load("Chirag");
  assert.equal(first.paidBack[0].paidBack,2550);
  const combined=await load("Combined");
  assert.equal(combined.rows.length,2);
  assert.deepEqual(combined.paidBack.map(r=>r.owner),["Chirag","Ghanishtha"]);
  assert.deepEqual((await load("Chirag")).paidBack,first.paidBack);
  assert.equal(reads,2);
});

test("Combined submission history keeps validated batch totals in time order by profile",async t=>{
  t.mock.method(globalThis,"fetch",async url=>{
    const payload=await response(url).json();
    if(payload.expenses) payload.submissionHistory=[
      {time:url===urls.Chirag?1:2,action:"edit",count:3,saved:2,notes:"ignored"},
      {time:3,action:"delete",count:1,saved:2},null
    ];
    return Response.json(payload);
  });
  const {submissionHistory}=await load("Combined",true);
  assert.deepEqual(submissionHistory,[
    {profile:"Ghanishtha",time:2,action:"edit",count:3,saved:2},
    {profile:"Chirag",time:1,action:"edit",count:3,saved:2}
  ]);
});
