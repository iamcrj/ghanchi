import test from "node:test";
import assert from "node:assert/strict";
import { digest, nextDue } from "../src/reminders.js";

const rule = { frequency:"daily", time:"08:05" };
const at = (month, day, minute=5) => new Date(2026, month-1, day, 8, minute);

test("local reminders fire once per slot and advance through year boundaries", () => {
  assert.equal(nextDue(rule, at(12,31,4)), +at(12,31));
  assert.equal(nextDue(rule, at(12,31)), +at(13,1));
  assert.equal(nextDue({...rule,frequency:"weekly",weekday:at(12,31).getDay()},at(12,31)), +at(13,7));
});

test("month-end reminders use February’s last day and return to the 31st", () => {
  const monthly = {...rule,frequency:"monthly",day:31};
  assert.equal(nextDue(monthly,at(1,31)), +at(2,28));
  assert.equal(nextDue(monthly,at(2,28)), +at(3,31));
});

const rows = ["Food","Fuel","Bills","Other","Food","Food"].map((category,i) => ({
  date:["2026-12-01","2026-12-02","2026-12-03","2026-12-04","2026-11-30","2026-12-06"][i],
  amount:10-i, cashback:1, refunds:0.5, category,
}));
test("monthly digests include the three largest categories through today", () => {
  const text = digest(rows,{topic:"month"},at(12,5));
  assert.match(text,/₹34.00 gross · ₹28.00 net/);
  assert.deepEqual(text.split("\n").slice(1),["Food ₹10.00","Fuel ₹9.00","Bills ₹8.00"]);
  assert.match(digest(rows,{topic:"category",category:"Food"},at(12,5)),/₹10.00 gross/);
  assert.match(digest(rows,{topic:"today"},at(12,5)),/No recorded/);
  assert.match(digest(rows,{topic:"cashback"},at(12,5)),/₹4.00 cashback/);
  assert.match(digest(rows,{topic:"total"},at(12,5)),/₹45.00 gross/);
  assert.doesNotMatch(digest(rows,{topic:"category",category:"Food"},at(12,5),true),/Food|₹/);
});
