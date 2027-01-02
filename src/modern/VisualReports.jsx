import {useId,useState,useRef,useLayoutEffect,useEffect,useMemo} from "react";
import {ArrowUpRight,ChartNoAxesGantt,CalendarDays,ChartNetwork,ChartLine,ChartScatter,LayoutDashboard,Maximize2,Play,Pause,RotateCcw,ChevronLeft,ChevronRight} from "lucide-react";
import {useReducedMotion} from "motion/react";
import {useMoney} from "../preferences";
import {summarize} from "../analytics";
import {labelOf} from "../explorer";
import {monthLabel} from "../reports";
import {periodLabel} from "../periods";
import {ledgerFilters} from "./data";

import {MonthMap} from "./Calendar";
import {groups,sankey,tiles,pack,raceFrames,cashbackSeries} from "./visualData";
import "./VisualReports.css";

const views=[
  ["Flow","Spending flow",ChartNetwork],
  ["Treemap","Spending by category",LayoutDashboard],
  ["Race","Monthly category rankings",ChartNoAxesGantt],
  ["Cashback","Cashback earned over time",ChartLine],
  ["Merchants","Merchant spending",ChartScatter],
  ["Calendar","Daily spending",CalendarDays]
];
const colors=["#16735e","#6453ad","#bb582e","#356b9e","#a03769","#767326","#337b85","#8c583b","#795080","#475f4a"];
const ink=i=>colors[i%colors.length];
const short=n=>"₹"+new Intl.NumberFormat("en-IN",{notation:"compact",maximumFractionDigits:1}).format(n/100);
const day=date=>new Date(date).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});

function Detail({group,total,open,children}){
  const {format,percent}=useMoney();
  return <div className="vis-detail">
    <span>{group.name}</span>
    <strong>{format(group.spend)}</strong>
    <small>{percent(group.spend,total)} of gross · {group.count} {group.count===1?"purchase":"purchases"}</small>
    {children}
    <button className="vis-link" onClick={()=>open(group.filter)}>View transactions <ArrowUpRight size={16}/></button>
  </div>;
}

function Flow({rows,total,open}){
  const {format}=useMoney();
  const [id,select]=useState("");
  const {columns,links,height}=useMemo(()=>sankey(rows),[rows]);
  const selected=[...columns.flat(),...links].find(g=>g.id===id);
  const active=new Set(selected?.entries);
  const focus=g=>select(g.id===id?"":g.id);
  const relevant=g=>!selected || g.entries.some(r=>active.has(r));
  const x=[17,50,83];
  const flows=links.map(link=>{
    const spend=selected?summarize(link.entries.filter(r=>active.has(r))).spend:link.spend;
    return {...link,visible:spend};
  });
  return <>
    <div className="vis-chart">
      <div className="vis-headings"><span>Source</span><span>Category</span><span>Subcategory</span></div>
      <div className="vis-flow" style={{height}}>
        <svg width="100%" height="100%" viewBox={"0 0 100 "+height} preserveAspectRatio="none" aria-hidden="true">
          {flows.map(l=>{
            const a=x[l.source.col],b=x[l.target.col],mid=(a+b)/2;
            const path="M"+a+" "+(l.y+l.h/2)+" C"+mid+" "+(l.y+l.h/2)+" "+mid+" "+(l.to+l.h/2)+" "+b+" "+(l.to+l.h/2);
            return <g key={l.id}>
              <path d={path} stroke={ink(l.colorIndex)} opacity={selected?.id===l.id?1:selected?0.08:0.48} strokeWidth={l.h} fill="none"/>
              {selected && <path d={path} stroke={ink(l.colorIndex)} strokeWidth={l.h*l.visible/l.spend} fill="none"/>}
              <path d={path} stroke="transparent" strokeWidth={Math.max(10,l.h)} fill="none" onClick={()=>focus(l)}>
                <title>{l.name+" · "+format(l.spend)}</title>
              </path>
            </g>;
          })}
        </svg>
        {columns.flat().map(g=><button key={g.id} className="vis-node" aria-pressed={g===selected}
          style={{left:x[g.col]+"%",top:g.y+g.h/2,opacity:relevant(g)?1:.46,"--ink":g.col===1?ink(g.index):"var(--r-purple)"}}
          onClick={()=>focus(g)} title={g.name+" · "+format(g.spend)}>{g.name}</button>)}
      </div>
    </div>
    <div className="vis-inspect">
      <Detail group={selected||{...summarize(rows),name:"Gross spend",filter:{}}} total={total} open={open}>
        {selected && <button onClick={()=>select("")}>Clear selection</button>}
      </Detail>
      <h3>{selected?"Connected flows":"Largest flows"}</h3>
      <div className="vis-list">{flows.filter(l=>l.visible).sort((a,b)=>b.visible-a.visible).map(l=>
        <button key={l.id} aria-pressed={selected?.id===l.id}
          onClick={()=>selected && selected.id!==l.id?open({...selected.filter,...l.filter}):focus(l)}>
          <span>{l.name}</span><b>{short(l.visible)}</b>
        </button>)}</div>
      <small>Width represents gross spend. Smaller groups are combined under Other.</small>
    </div>
  </>;
}

function Mosaic({rows,total,open,bubbles}){
  const {format,percent}=useMoney();
  const [category,zoom]=useState("");
  const [index,select]=useState(0);
  const [more,expand]=useState(false);
  const entries=category?rows.filter(r=>labelOf(r,"category")===category):rows;
  const parts=groups(bubbles?entries.filter(r=>r.merchant && r.merchant!=="—"):entries,bubbles?"merchant":category?"subType":"category");
  if(!parts.length)return <p>No named merchants for this period.</p>;
  const active=parts[index]||parts[0];
  const limit=bubbles?15:24;
  const offset=Math.floor(parts.indexOf(active)/limit)*limit;
  const visible=parts.slice(offset,offset+limit);
  const shapes=bubbles?pack(visible):tiles(visible);
  const scope=summarize(entries).spend;
  const change=name=>{zoom(name);select(0);expand(false)};
  return <>
    <div className="vis-chart">
      {category && <button className="vis-link" onClick={()=>change("")}><ChevronLeft size={16}/> All categories · {category}</button>}
      <div className={bubbles?"vis-bubbles":"vis-tiles"}>
        {shapes.map((g,i)=>{
          const style=bubbles?{left:(g.x-g.r)*100+"%",top:(g.y-g.r)*100+"%",width:g.r*200+"%",height:g.r*200+"%"}:
            {left:g.x+"%",top:g.y+"%",width:g.w+"%",height:g.h+"%"};
          return <button key={g.name} aria-label={g.name+" · "+format(g.spend)} aria-pressed={g.name===active.name}
            title={g.name+" · "+format(g.spend)} style={{...style,"--ink":ink(i+offset),"--delay":i*24+"ms"}}
            onClick={()=>select(offset+i)}>
            <span><b>{g.name}</b><em>{bubbles?short(g.spend):percent(g.spend,scope)}</em></span>
          </button>;
        })}
      </div>
      <small>{bubbles?"Circle area shows gross spend at named merchants.":"Tile area shows gross spend."} {parts.length>limit && "Showing "+(offset+1)+"–"+(offset+visible.length)+" of "+parts.length+". Select a name to see its group."}</small>
    </div>
    <div className="vis-inspect">
      <Detail group={active} total={total} open={filter=>open(category?{...filter,category:[category]}:filter)}>
        {!bubbles && !category && <button onClick={()=>change(active.name)}>Explore subcategories <ChevronRight size={16}/></button>}
      </Detail>
      <div className="vis-list">{parts.slice(0,more?undefined:8).map((g,i)=>
        <button key={g.name} aria-pressed={active===g} onClick={()=>select(i)}>
          <i style={{background:ink(i)}}/><span>{g.name}</span><b>{short(g.spend)}</b>
        </button>)}</div>
      {parts.length>8 && <button className="vis-link" onClick={()=>expand(!more)}>{more?"Show less":"Show all ("+parts.length+")"}</button>}
    </div>
  </>;
}

function Player({index,set,size,playing,play,label}){
  return <div className="vis-player">
    <button disabled={size<2} aria-label={playing?"Pause":index===size-1?"Replay":"Play"} onClick={()=>{
      if(index===size-1)set(0);
      play(!playing);
    }}>{playing?<Pause/>:index===size-1?<RotateCcw/>:<Play/>}</button>
    <button aria-label="Previous frame" disabled={!index} onClick={()=>{play(false);set(index-1)}}><ChevronLeft/></button>
    <input aria-label="Timeline" type="range" min="0" max={size-1} value={index} disabled={size<2}
      aria-valuetext={label} onChange={e=>{play(false);set(Number(e.target.value))}}/>
    <button aria-label="Next frame" disabled={index===size-1} onClick={()=>{play(false);set(index+1)}}><ChevronRight/></button>
  </div>;
}

function Timeline({rows,open,race}){
  const {format}=useMoney();
  const reduce=useReducedMotion();
  const frames=useMemo(()=>race?raceFrames(rows):cashbackSeries(rows),[rows,race]);
  const [position,set]=useState(null);
  const [playing,play]=useState(false);
  const size=frames.length;
  const index=Math.min(position??(race?0:size-1),size-1);
  const frame=frames[index];
  const label=race?monthLabel(frame.month):day(frame.date);
  useEffect(()=>{
    if(!playing)return;
    const timer=setTimeout(()=>{
      if(index+1>=size-1)play(false);
      set(Math.min(size-1,index+1));
    },race?1450:reduce?600:Math.max(45,5500/size));
    return ()=>clearTimeout(timer);
  },[playing,index,size,race,reduce]);
  return <div className="vis-timeline">
    <div className="vis-readout"><span>{label}</span><b>{format(race?frame.spend:frame.total)}</b></div>
    {!race && <Curve {...{frames,index,set,play}}/>}
    <Player {...{index,set,size,playing,play,label}}/>
    {race && <Race frames={frames} frame={frame} open={open}/>}
    <div className="vis-caption">
      <small>{size===1?"Choose a wider period for playback.":race?"Each frame ranks categories by gross spend that month.":"Running total of recorded cashback, including merchant bonuses. Excludes refunds and Paid Back."}</small>
      <button className="vis-link" disabled={race?!frame.count:!frame.total} onClick={()=>open(race?{period:frame.month}:{period:"",start:frames[0].date,end:frame.date,status:"earned"})}>
        {race?"Month’s purchases":"Earning purchases"} <ArrowUpRight size={16}/>
      </button>
    </div>
  </div>;
}

function Race({frames,frame,open}){
  const {names,max}=useMemo(()=>({
    names:[...new Set(frames.flatMap(f=>f.groups.map(g=>g.name)))],
    max:Math.max(1,...frames.map(f=>f.groups[0]?.spend||0))
  }),[frames]);
  const {format}=useMoney();
  return <div className="vis-race" style={{height:Math.max(1,...frames.map(f=>f.groups.length))*48}}>
    {!frame.count && <small>No recorded purchases this month.</small>}
    {names.map((name,i)=>{
      const rank=frame.groups.findIndex(g=>g.name===name);
      const g=frame.groups[rank];
      if(!g)return null;
      return <button key={name}
        style={{transform:"translateY("+rank*48+"px)"}}
        onClick={()=>open({period:frame.month,category:[name]})}>
        <span>{rank+1}. {name}</span><i><em style={{background:ink(i),width:g.spend*100/max+"%"}}/></i>
        <b>{format(g.spend)}</b>
      </button>;
    })}
  </div>;
}

function Curve({frames,index,set,play}){
  const id=useId();
  const {format}=useMoney();
  const first=Date.parse(frames[0].date),span=Date.parse(frames.at(-1).date)-first;
  const max=Math.max(100,frames.at(-1).total);
  const x=f=>span?(Date.parse(f.date)-first)*100/span:100;
  const y=f=>96-90*f.total/max;
  const line="M0 96"+frames.map(f=>"H"+x(f)+"V"+y(f)).join("");
  function seek(e){
    const rect=e.currentTarget.getBoundingClientRect();
    const point=100*(e.clientX-rect.left)/rect.width;
    const closest=frames.reduce((a,f,i)=>Math.abs(point-x(f))<Math.abs(point-x(frames[a]))?i:a,0);
    play(false);set(closest);
  }
  return <>
    <div className="vis-curve" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);seek(e)}} onPointerMove={e=>{if(e.buttons)seek(e)}}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id={id} x2="0" y2="1"><stop stopColor="currentColor" stopOpacity=".36"/><stop offset="1" stopColor="currentColor" stopOpacity=".03"/></linearGradient>
          <clipPath id={id+"clip"}><rect width={x(frames[index])} height="100"/></clipPath>
        </defs>
        <path d={line} stroke="currentColor" opacity=".25" fill="none" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
        <g clipPath={"url(#"+id+"clip)"}>
          <path d={line+"V96Z"} fill={"url(#"+id+")"}/>
          <path d={line} fill="none" stroke="currentColor" strokeWidth="3" vectorEffect="non-scaling-stroke"/>
        </g>
      </svg>
      {[0,.25,.5,.75,1].map(part=><small key={part} style={{top:(96-90*part)+"%"}}>{short(max*part)}</small>)}
      <i style={{left:x(frames[index])+"%",top:y(frames[index])+"%"}}/>
    </div>
    <div className="vis-axis"><span>{day(frames[0].date)}</span><span>{day(frames.at(-1).date)}</span></div>
    <small>Earned on {day(frames[index].date)} · {format(frames[index].earned)}</small>
  </>;
}

// Keep the same chart mounted when entering the top layer, including playback and selection.
export default function VisualReports({rows,credits,filters,go,tab="Flow",choose,clear}){
  const {hidden}=useMoney();
  const [full,expand]=useState(false);
  const panel=useRef(null);

  const [,title]=views.find(([name])=>name===tab);
  const period=filters.month||filters.year;
  const total=summarize(rows).spend;
  function open(extra){
    const preset=ledgerFilters(filters,{explicit:true,...extra});
    if(filters.dates){
      const [start,end]=filters.dates;
      preset.start=preset.start && preset.start>start?preset.start:start;
      preset.end=preset.end && preset.end<end?preset.end:end;
    }
    go("Transactions",preset);
  }
  useLayoutEffect(()=>{
    const el=panel.current;
    if(full){
      el.showModal();
      el.scrollTop=0;
    }
    else el.open=true;
    return ()=>{if(full)el.close();else el.open=false};
  },[full]);
  const props={rows,total,open};
  return <dialog ref={panel} className="vis-panel gc-box" aria-label="Visual reports"
    onCancel={e=>{e.preventDefault();expand(false)}}>
    <div className="vis-tabs">
      {views.map(([name,,Icon])=><button key={name} aria-pressed={tab===name} onClick={()=>choose(name)}><Icon size={18}/>{name}</button>)}
    </div>
    <div className="vis-title">
      <div><small>{filters.dates?.join(" – ") || periodLabel(period)} · {rows.length} {rows.length===1?"purchase":"purchases"}</small><h2>{title}</h2></div>
      <button className="gc-chip" onClick={()=>expand(!full)}><Maximize2 size={16}/>{full?"Exit":"Focus"}</button>
    </div>
    {hidden?<p>Show amounts to explore your charts.</p>:!rows.length || !total?
      <div className="vis-empty">No spending for this selection. <button className="vis-link" onClick={clear}>Show all time</button></div>:
      <div className="vis-body" key={tab+JSON.stringify(filters)}>
        {tab==="Flow" && <Flow {...props}/>}
        {["Treemap","Merchants"].includes(tab) && <Mosaic {...props} bubbles={tab==="Merchants"}/>}
        {["Race","Cashback"].includes(tab) && <Timeline {...props} race={tab==="Race"}/>}
        {tab==="Calendar" && <MonthMap bounded rows={rows} paidBack={credits} initial={rows[0].date.slice(0,7)}
          first={rows.at(-1).date} last={rows[0].date} go={(_,params)=>open(params)}/>}
      </div>}
  </dialog>;
}
