import test from "node:test";
import assert from "node:assert/strict";
import {sankey,groups,tiles,pack,raceFrames,cashbackSeries} from "../src/modern/visualData.js";
import {matchingTransactions} from "../src/explorer.js";
import {summarize} from "../src/analytics.js";
import {ledgerFilters} from "../src/modern/data.js";

const rows=Array.from({length:32},(_,i)=>({
  amount:i+0.01,date:i%2?"2026-12-05":"2027-02-01",cashback:i%3?0:0.07,
  payment:"Card "+i%9,category:"Group "+i%7,merchant:"Shop "+i%15,
  subType:i%5?"Type "+i%10:"",refunds:0.02
}));
const sum=items=>items.reduce((a,b)=>a+b.spend,0);

test("Sankey columns conserve paise and grouped links open exactly their transactions",()=>{
  const {columns,links}=sankey(rows);
  const {spend}=summarize(rows);
  for(const [i,col] of columns.entries()){
    assert.equal(sum(col),spend);
    for(const g of col){
      if(i)assert.equal(sum(links.filter(l=>l.target===g)),g.spend);
      if(i<2)assert.equal(sum(links.filter(l=>l.source===g)),g.spend);
    }
  }
  for(const group of [...links,...columns.flat()]){
    const preset=ledgerFilters({month:""},{...group.filter,explicit:true});
    assert.equal(summarize(matchingTransactions(rows,preset)).spend,group.spend);
  }
});
test("treemap covers the frame, and bubbles have proportional area without overlaps",()=>{
  const parts=groups(rows,"merchant");
  const cells=tiles(parts);
  assert.ok(Math.abs(cells.reduce((n,c)=>n+c.w*c.h,0)-10000)<1e-6);
  for(const cell of cells)assert.ok(Math.abs(cell.w*cell.h/10000-cell.spend/sum(parts))<1e-8);
  const circles=pack(parts);
  for(const c of circles){
    assert.ok(Math.abs((c.r/circles[0].r)**2-c.spend/circles[0].spend)<1e-8);
    assert.ok(Math.min(c.x,c.y,1-c.x,1-c.y)>=c.r-1e-8);
    for(const d of circles)if(d!==c)assert.ok(Math.hypot(c.x-d.x,c.y-d.y)>=c.r+d.r);
  }
});
test("race ranks independent months and preserves gaps across year boundaries",()=>{
  const frames=raceFrames(rows);
  assert.deepEqual(frames.map(f=>f.month),["2026-12","2027-01","2027-02"]);
  assert.deepEqual(frames[1].groups,[]);
  for(const frame of frames){
    assert.equal(sum(frame.groups),frame.spend);
    assert.ok(frame.groups.every((g,i)=>i===0||g.spend<=frame.groups[i-1].spend));
  }
});
test("cashback timeline combines same-day rewards and excludes refunds and Paid Back",()=>{
  const series=cashbackSeries([...rows,{date:"2027-02-01",paidBack:500}]);
  assert.equal(series.length,2);
  assert.equal(series[0].date,"2026-12-05");
  assert.equal(series[0].earned,35);
  assert.equal(series[1].total,77);
  assert.equal(series[1].total,summarize(rows).cashback);
});
