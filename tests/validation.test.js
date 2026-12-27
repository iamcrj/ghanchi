import test from "node:test";
import assert from "node:assert/strict";
import { categories, subcategories, validateExpenses, validationPeriods } from "../src/validation.js";

const row = { date:"2026-12-15", category:"Groceries", subType:"Online Groceries",
  merchant:"Example store", payment:"Card", amount:100, cashback:2, refunds:0 };
const validate = rows => validateExpenses(rows, new Date(2026,11,15));
const issues = patch => validate([{...row,...patch}])[0]?.issues.map(issue => issue.key) || [];

test("parking in notes requires both Travel and Parking regardless of note casing", () => {
  const parking = { category:"Travel", subType:"Parking", notes:"Mall PARKING fee" };
  assert.deepEqual(issues(parking),[]);
  for (const patch of [{category:"Vehicle"}, {subType:"Metro"}, {category:"Vehicle",subType:"Petrol"}]) {
    const [entry] = validate([{...row,...parking,...patch}]);
    assert.ok(entry.issues.some(issue => issue.key === "parking" && !issue.warning));
    assert.equal(entry.needsFix,true);
  }
  assert.deepEqual(issues({merchant:"Parking",notes:"Weekly groceries"}),[]);
});

test("monthly fixes count transactions once and keep clean and review-only months", () => {
  const rows = [
    {...row,date:"2025-12-10"},
    {...row,date:"2026-01-02",merchant:"EXAMPLE STORE"},
    {...row,date:"2026-12-01",category:"Travel",merchant:""},
    {...row,date:"2026-12-02"},
  ];
  const { all, periods, months } = validationPeriods(rows,new Date(2026,11,15));
  assert.deepEqual(months,["2026-12","2026-01","2025-12"]);
  assert.deepEqual([all.total,all.fixes,all.entries.length],[4,1,2]);
  assert.equal(periods.get("2026-12").entries[0].issues.length,2);
  assert.equal(periods.get("2026-12").fixes,1);
  assert.equal(periods.get("2026-01").fixes,0);
  assert.equal(periods.get("2026-01").entries[0].issues[0].key,"merchantName");
  assert.deepEqual(periods.get("2025-12"),{total:1,fixes:0,entries:[]});
});

test("the approved lists and both shopping and grocery pairs pass", () => {
  assert.equal(new Set(categories).size,10);
  assert.equal(new Set(subcategories).size,27);
  for (const category of ["Shopping","Groceries"]) {
    assert.deepEqual(issues({ category, subType:"Online " + category }),[]);
    assert.deepEqual(issues({ category, subType:"Offline " + category, merchant:"" }),[]);
    assert.deepEqual(issues({ category, subType:"Online " + category, merchant:"  " }),["merchant"]);
  }
  for (const subType of subcategories) assert.ok(!issues({category:"Misc",subType}).includes("subcategory"));
});

test("Food Delivery requires a merchant while Dining Out allows a blank merchant", () => {
  const delivery = {...row, category:"Food", subType:"Food Delivery"};
  for (const merchant of ["", "  ", "N/A", "—"]) {
    const [entry] = validate([{...delivery, merchant}]);
    assert.equal(entry.needsFix,true);
    assert.deepEqual(entry.issues.map(issue => issue.key),["merchant"]);
  }
  assert.deepEqual(issues(delivery),[]);
  assert.deepEqual(issues({category:"Food",subType:"Dining Out",merchant:""}),[]);
});

test("only Cabs requires a merchant within Travel", () => {
  const cab = { category:"Travel", subType:"Cabs" };
  for (const merchant of ["", "  ", "N/A", "—"]) {
    const [entry] = validate([{...row,...cab,merchant}]);
    assert.equal(entry.needsFix,true);
    assert.deepEqual(entry.issues.map(issue => issue.key),["merchant"]);
  }
  assert.deepEqual(issues({...cab, merchant:"City Taxi"}),[]);
  for (const subType of ["Auto","Metro","Trains","Flights","Parking","Others"])
    assert.deepEqual(issues({category:"Travel",subType,merchant:""}),[]);
});

test("all applicable label, pairing and merchant issues stay on one row", () => {
  assert.deepEqual(issues({category:"Travel",subType:"Online Shopping",merchant:""}),["travel","merchant"]);
  assert.deepEqual(issues({category:"groceries", subType:"online shopping",merchant:""}),["category","subcategory","groceries","merchant"]);
  assert.deepEqual(issues({category:"Shopping", subType:"Others"}),["shopping"]);
  assert.deepEqual(issues({category:"Other",subType:""}),["category","subcategory"]);
});

test("warnings are separate from required fixes and duplicate checks cover both entries", () => {
  const rows = [row,{...row,txnId:"second"},{...row,payment:"—",refunds:100}];
  const flagged = validate(rows);
  assert.deepEqual(flagged.map(entry => entry.issues.map(issue => issue.key)),[["duplicate"],["duplicate"],["source","credit"]]);
  assert.ok(flagged.every(entry => !entry.needsFix));
});

test("review flags use local dates, preserve refund entries and tolerate rounding noise", () => {
  assert.deepEqual(issues({date:"2026-12-16"}),["future"]);
  assert.deepEqual(issues({amount:0,cashback:0}),["empty"]);
  assert.deepEqual(issues({amount:0,cashback:0,refunds:10}),["credit"]);
  assert.deepEqual(issues({amount:19.99}),[]);
  assert.deepEqual(issues({amount:100.125,cashback:1.005,refunds:2.345}),[]);
  assert.deepEqual(issues({merchant:" N/A ",payment:"-"}),["merchant","source"]);
});

test("all 270 category combinations enforce the required mappings", () => {
  const valid = {
    Groceries:["Online Groceries","Offline Groceries"],
    Shopping:["Online Shopping","Offline Shopping"],
    Home:["Rent","Electricity","Gas","Maintenance"],
    Entertainment:["Movies","Shows","Others"],
    Misc:["Personal Care","Others"],
    Subscriptions:["OTT","Recharges","Others"],
    Medical:["Hospital","Medicines","Medical Tests"],
    Vehicle:["Petrol","Vehicle Service"],
    Food:["Dining Out","Food Delivery"],
    Travel:["Cabs","Auto","Metro","Trains","Flights","Parking","Others"],
  };
  for (const category of categories) {
    for (const subType of subcategories) {
      const flagged = validate([{...row, category, subType}]);
      if (valid[category].includes(subType)) assert.deepEqual(flagged, []);
      else {
        assert.equal(flagged[0].needsFix, true);
        assert.deepEqual(flagged[0].issues.map(i => i.key), [category.toLowerCase()]);
      }
    }
  }
});

test("variations require a majority spelling and duplicate matching ignores case and spacing", () => {
  const variant = {...row,merchant:"EXAMPLE  Store",payment:"card"};
  assert.deepEqual(validate([row,variant]).map(e => e.issues.map(i => i.key)),[["duplicate"],["duplicate"]]);
  const [entry] = validate([variant,{...row,amount:90},{...row,amount:80}]);
  assert.deepEqual(entry.issues.map(i => i.key),["merchantName","sourceName"]);
});
