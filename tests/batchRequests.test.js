import {test} from "node:test";
import assert from "node:assert/strict";
import {allowedAction, batchItems, draft, duplicateDraft, editableIds, payload, problem, sendBatch} from "../src/batchRequests.js";

const url="https://example.org/exec?mode=v1&type=allExpenses";
const configs={allowGet:1,allowEdit:1,allowDelete:1,allowInsert:1};
const original={txnId:"TXN-20270101-0001",date:"2027-01-01",category:"Food",subType:"Dining Out",
  merchant:"Cafe",notes:"Lunch",payment:"Card",amount:150.25,cashback:1.3,refunds:0};
const values=draft(original);

test("writes require explicit flags and unique addressable entries",()=>{
  for(const action of ["add","edit","delete"]){
    assert.equal(allowedAction(null,action),false);
    assert.equal(allowedAction({...configs,allowGet:0},action),false);
    assert.equal(allowedAction(configs,action),true);
  }
  assert.equal(allowedAction({...configs,allowInsert:0},"add"),false);
  assert.equal(editableIds([original,original,{txnId:"legacy-1"}]).size,0);
  assert.ok(editableIds([original]).has(original.txnId));
});

test("batch input requires only date, amount, payment, category and notes",()=>{
  assert.equal(problem(values),undefined);
  const requiredOnly={...values,merchant:"",subType:"",cashback:"",refunds:""};
  assert.equal(problem(requiredOnly),undefined);
  assert.equal(problem({...requiredOnly,subType:"Food Delivery"}),undefined);
  assert.equal(problem({...requiredOnly,category:"Travel",notes:"Parking"}),undefined);
  assert.equal(payload("add",{values:requiredOnly}).notes,"Lunch");
  assert.equal(payload("add",{values:{...requiredOnly,merchant:"  ",notes:" Amazon "}}).notes,"Amazon");
  assert.equal(payload("add",{values:{...requiredOnly,merchant:" Amazon Now ",notes:" Fresh fruit "}}).notes,"Amazon Now|Fresh fruit");
  for(const patch of [{amount:""},{amount:"-1"},{refunds:"invalid"},{date:"2027-02-29"},
      {merchant:"Cafe|other"},{category:""},{payment:" "},{notes:"  "}])
    assert.ok(problem({...values,...patch}));
});

test("edits preserve dates and only touch modified columns, deletions use identity only",()=>{
  assert.deepEqual(payload("delete",{original}),{txn_id:original.txnId});
  assert.deepEqual(payload("edit",{original,values:{...values,cashback:"0"}}),{txn_id:original.txnId,cashback:0});
  assert.deepEqual(payload("edit",{original,values:{...values,merchant:""}}),{txn_id:original.txnId,notes:"Lunch"});
  assert.deepEqual(payload("edit",{original,values:{...values,notes:"Dinner"}}),{txn_id:original.txnId,notes:"Cafe|Dinner"});
});

test("one array POST per operation, indexed partial failures and safe retry",async()=>{
  const posts=[];
  const request=async(endpoint,opts)=>{
    posts.push(JSON.parse(opts.body));
    assert.equal(opts.method,"POST");
    assert.equal(endpoint,"https://example.org/exec?mode=v1&type=addExpense");
    assert.match(opts.headers["Content-Type"],/^text\/plain/);
    return Response.json({results:posts.length===1?[{index:1,status:"error",message:"internal data"},{index:0,status:"success"}]:[{index:0,status:"success"}]});
  };
  const result=await sendBatch(url,configs,"add",[{values},{values:{...values,amount:"7"}}],request);
  assert.equal(posts.length,1);
  assert.equal(posts[0].length,2);
  assert.deepEqual(posts[0][0],{type:"Food",date:original.date,subType:"Dining Out",amount:150.25,source:"Card",notes:"Cafe|Lunch",cashback:1.3,refunds:0});
  assert.equal(result.saved,1);
  assert.equal(result.failures.length,1);
  assert.doesNotMatch(result.failures[0].error,/internal data/);
  await sendBatch(url,configs,"add",result.failures,request);
  assert.deepEqual(posts[1],[posts[0][1]]);
});

test("permission refusals, invalid batch sizes and ambiguous results never trigger retries",async()=>{
  let calls=0;
  const denied=()=>{calls++;return Response.json({code:"OPERATION_NOT_PERMITTED",permission:"allowDelete"})};
  const batch=[{original,values}];
  assert.deepEqual(await sendBatch(url,configs,"delete",batch,denied),{denied:true});
  assert.deepEqual(await sendBatch(url,{...configs,allowEdit:0},"edit",batch,denied),{denied:true});
  for (const n of [0,201]) await assert.rejects(sendBatch(url,configs,"add",Array(n).fill({values}),denied));
  assert.equal(calls,1);
  await assert.rejects(sendBatch(url,configs,"add",[{values},{values}],()=>Response.json({results:[0,0].map(index=>({index,status:"success"}))})));
});

test("adding to a batch keeps the correct edit across filters, removal and reordering",()=>{
  const second={...original,txnId:"TXN-20270102-0002",date:"2027-01-02"};
  const staged=[{original,values:{...values,amount:"203"}}];
  const expanded=batchItems([second,original],staged);
  assert.deepEqual(payload("edit",expanded[1]),{txn_id:original.txnId,amount:203});
  assert.deepEqual(expanded[0].values,draft(second));
  const reduced=batchItems([second],expanded);
  assert.deepEqual(reduced.map(item=>payload("delete",item)),[{txn_id:second.txnId}]);
  assert.deepEqual(batchItems([original],reduced)[0].values,draft(original));
});

test("duplicate creates an independent, editable insert without identity or prior credits",()=>{
  const source={...original,refunds:15};
  const item=duplicateDraft(source,"2027-02-01");
  assert.equal(problem(item.values),undefined);
  assert.deepEqual(payload("add",item),{
    date:"2027-02-01",type:"Food",subType:"Dining Out",source:"Card",notes:"Cafe|Lunch",
    amount:150.25,cashback:0,refunds:0
  });
  item.values.amount="90";
  assert.equal(payload("add",item).amount,90);
  assert.equal(source.amount,150.25);
  assert.equal(source.refunds,15);
  assert.equal(allowedAction({...configs,allowInsert:0},"add"),false);
});

test("configured lists allow new categories and subcategories while retaining legacy edits",()=>{
  const config={categories:["Education"],subCategories:["Tuition"]};
  assert.equal(problem({...values,category:"Education",subType:"Tuition"},config),undefined);
  assert.equal(problem({...values,category:"Education",subType:""},config),undefined);
  assert.equal(problem(values,config,original),undefined);
  assert.ok(problem(values,config));
  assert.ok(problem({...values,category:"Education",subType:"Unknown"},config));
});
