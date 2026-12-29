import test from "node:test";
import assert from "node:assert/strict";
import { comparePeriods, contributors, initialRanges } from "../src/modern/periodComparison.js";

test("calendar presets respect leap days, December and inclusive fortnights", () => {
  assert.deepEqual(initialRanges("2024-03","month")[1],["2024-02-01","2024-02-29"]);
  assert.deepEqual(initialRanges("2026-01","half")[1],["2025-12-01","2025-12-15"]);
  assert.deepEqual(initialRanges("2026-05","year")[1],["2025-01-01","2025-12-31"]);
});

const rows = [
  {date:"2026-03-01",category:"Travel",merchant:"Rail",amount:120.25,cashback:10},
  {date:"2026-03-15",category:"Food",amount:15,refunds:5},
  {date:"2026-03-16",category:"Travel",amount:500},
  {date:"2026-02-14",category:"Home",amount:140},
];
test("changes account for added and dropped groups, missing labels and refunds",()=>{
  const periods = comparePeriods(rows,initialRanges("2026-03","half"));
  assert.deepEqual(periods.map(p=>p.cashNet),[12025,14000]);
  const result = contributors(periods,"category","cashNet");
  assert.deepEqual(result.map(g=>g.change),[-14000,11025,1000]);
  assert.equal(contributors(periods,"merchant","spend")[0].name,"Unspecified");
  for (const field of ["category","payment","merchant","subType"]) {
    for (const metric of ["cashNet","cashback","refunds","count","spend"]) {
      assert.equal(contributors(periods,field,metric).reduce((sum,g)=>sum+g.change,0),
        periods[0][metric]-periods[1][metric]);
    }
  }
});
test("overlapping custom periods count a shared purchase once in each, empty ranges stay empty",()=>{
  const dates = [["2026-02-14","2026-03-01"],["2026-03-01","2026-03-01"],["2025-01-01","2025-12-31"]];
  assert.deepEqual(comparePeriods(rows,dates).map(p=>p.count),[2,1,0]);
});
