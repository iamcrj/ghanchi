import {summarize, transaction, monthOf} from "../analytics.js";
import {labelOf} from "../explorer.js";
import {shiftMonth} from "../reports.js";

export function groups(rows, field, limit=Infinity) {
  const bins=new Map();
  for(const row of rows) {
    const name=labelOf(row,field);
    if(!bins.has(name))bins.set(name,[]);
    bins.get(name).push(row);
  }
  const parts=Array.from(bins,([name,entries])=>({
    name,entries,filter:{[field]:[name]},...summarize(entries)
  })).filter(g=>g.spend>0).sort((a,b)=>b.spend-a.spend || a.name.localeCompare(b.name));
  if(parts.length>limit) {
    const rest=parts.splice(limit-1);
    const entries=rest.flatMap(g=>g.entries);
    parts.push({name:"Other ("+rest.length+")",entries,filter:{[field]:rest.map(g=>g.name)},...summarize(entries)});
  }
  return parts;
}

// All three columns share one scale. Reserve separate label space even for thin flows.
export function sankey(rows,limit=6) {
  const columns=["payment","category","subType"].map(field=>groups(rows,field,limit));
  const total=summarize(rows).spend;
  const height=210+Math.max(...columns.map(c=>c.length))*44;
  const maps=columns.map((nodes,col)=>{
    const map=new Map();
    let y=0;
    nodes.forEach((node,i)=>{
      node.id=col+"-"+i;
      node.col=col;
      node.index=i;
      node.h=node.spend*210/total;
      node.y=y+(height-210)/nodes.length/2;
      node.entries.forEach(r=>map.set(r,node));
      y+=node.h+(height-210)/nodes.length;
    });
    return map;
  });
  const links=[];
  for(const col of [0,1]){
    const incoming=new Map();
    for(const source of columns[col]){
      let y=source.y;
      for(const target of columns[col+1]){
        const entries=source.entries.filter(r=>maps[col+1].get(r)===target);
        const amounts=summarize(entries);
        if(!amounts.spend)continue;
        const h=amounts.spend*210/total;
        const to=incoming.get(target)??target.y;
        links.push({id:source.id+"-"+target.id,name:source.name+" → "+target.name,
          filter:{...source.filter,...target.filter},entries,...amounts,
          source,target,y,to,h,colorIndex:(col===0?target:source).index});
        incoming.set(target,to+h);
        y+=h;
      }
    }
  }
  return {height,columns,links};
}

// Bisect along the longest side, keeping the area of every leaf proportional to spend.
export function tiles(items,w=100,h=100,x=0,y=0) {
  if(!items.length)return [];
  if(items.length===1)return [{...items[0],x,y,w,h}];
  const total=items.reduce((a,g)=>a+g.spend,0);
  let left=items[0].spend,i=1;
  while(i<items.length-1 && Math.abs(left+items[i].spend-total/2)<Math.abs(left-total/2))
    left+=items[i++].spend;
  const dx=w>=h?w*left/total:0,dy=w<h?h*left/total:0;
  return [...tiles(items.slice(0,i),dx||w,dy||h,x,y),...tiles(items.slice(i),w-dx,h-dy,x+dx,y+dy)];
}

// Test candidate positions tangent to earlier circles. Radius is proportional to sqrt(spend).
export function pack(items) {
  const circles=[];
  for(const item of items) {
    const r=Math.sqrt(item.spend/items[0].spend)*100;
    let best;
    for(const other of circles) {
      for(let i=0;i<72;i++) {
        const t=i*Math.PI/36, distance=r+other.r+3;
        const x=other.x+Math.cos(t)*distance,y=other.y+Math.sin(t)*distance;
        const cost=x*x+y*y*1.12;
        if(best && cost>=best.cost)continue;
        if(circles.some(c=>Math.hypot(x-c.x,y-c.y)<r+c.r+2.99))continue;
        best={x,y,cost};
      }
    }
    circles.push({...item,r,x:best?.x??0,y:best?.y??0});
  }
  const minX=Math.min(...circles.map(c=>c.x-c.r)),minY=Math.min(...circles.map(c=>c.y-c.r));
  const w=Math.max(...circles.map(c=>c.x+c.r))-minX,h=Math.max(...circles.map(c=>c.y+c.r))-minY;
  const size=Math.max(w,h);
  return circles.map(c=>({...c,x:(c.x-minX+(size-w)/2)/size,y:(c.y-minY+(size-h)/2)/size,r:c.r/size}));
}

export function raceFrames(rows) {
  if(!rows.length)return [];
  const months=new Map();
  for(const row of rows){
    const m=monthOf(row);
    if(!months.has(m))months.set(m,[]);
    months.get(m).push(row);
  }
  const keys=[...months.keys()].sort();
  const frames=[];
  for(let m=keys[0];m<=keys.at(-1);m=shiftMonth(m,1)){
    const entries=months.get(m)||[];
    frames.push({month:m,groups:groups(entries,"category"),...summarize(entries)});
  }
  return frames;
}

export function cashbackSeries(rows) {
  const dates=new Map();
  for(const row of rows){
    if(!dates.has(row.date))dates.set(row.date,[]);
    dates.get(row.date).push(row);
  }
  let total=0;
  return [...dates.keys()].sort().map(date=>{
    const entries=dates.get(date);
    const earned=entries.reduce((n,row)=>n+transaction(row).cashback,0);
    total+=earned;
    return {date,earned,total};
  });
}
