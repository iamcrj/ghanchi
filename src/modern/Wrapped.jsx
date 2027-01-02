import {useState} from "react";
import {ArrowLeft,ArrowRight,ArrowUpRight,Download,Share2,RotateCcw,Sparkles,EyeOff} from "lucide-react";
import {useMoney} from "../preferences";
import {monthLabel} from "../reports";
import {Choice,Sheet,Swipe} from "./Controls";
import {wrappedStats} from "./wrappedStats.js";
import "./Wrapped.css";

const colors=["#d3fd87","#ffbc91","#9ee5fd","#ffb8cf","#cabaff"];
const label=p=>p.length===4?p:monthLabel(p);
const date=d=>new Date(d).toLocaleDateString("en-IN",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});

function ShareCard({stats,period,format,close}){
  const [amounts,show]=useState(false);
  const [error,setError]=useState("");
  const {total,personality,longest}=stats;
  const lines=[["Purchases",total.count],["Longest no-spend streak",longest+(longest===1?" day":" days")],
    ...(amounts?[["Net spend",format(total.cashNet)],["Cashback",format(total.cashback)]]:[])];
  // Render only the approved summary fields. Never capture the surrounding dashboard.
  function draw(canvas){
    if(!canvas)return;
    const c=canvas.getContext("2d");
    c.fillStyle="#101f24";c.fillRect(0,0,1080,1350);
    c.strokeStyle="#c8ff86";c.lineWidth=6;
    for(let i=0;i<25;i++){
      c.beginPath();c.ellipse(800,260,234,92,i*Math.PI/25,0,Math.PI*2);c.stroke();
    }
    c.fillStyle="#c8ff86";c.font="bold 48px sans-serif";c.fillText("GhanChi",72,110);
    c.font="42px sans-serif";c.fillText(label(period)+"  /  Wrapped",72,554);
    c.fillStyle="white";c.font="bold 94px sans-serif";c.fillText(personality[0],72,690,936);
    lines.forEach(([key,value],i)=>{
      const y=amounts?840+i*124:915+i*160;
      c.fillStyle="#c6d5d6";c.font="38px sans-serif";c.fillText(key,72,y);
      c.fillStyle="white";c.font="bold 46px sans-serif";
      c.textAlign="right";c.fillText(value,1008,y,440);c.textAlign="left";
    });
  }
  function exportImage(e,share){
    const canvas=e.currentTarget.closest(".wrap-preview").querySelector("canvas");
    const name="GhanChi-"+period+".png";
    canvas.toBlob(async blob=>{
      try{
        if(!blob)throw Error();
        const files=[new File([blob],name,{type:"image/png"})];
        if(share && navigator.canShare?.({files}))await navigator.share({files});
        else{
          const a=document.createElement("a");
          a.href=URL.createObjectURL(blob);a.download=name;a.click();
          setTimeout(()=>URL.revokeObjectURL(a.href),30000);
        }
      }catch(err){if(err.name!=="AbortError")setError("Couldn’t share the image. Try Download.")}
    });
  }
  return <Sheet title="Your share card" close={close}>
    <div className="wrap-preview">
      <canvas width="1080" height="1350" ref={draw} aria-label={[label(period),personality[0],...lines.map(l=>l.join(" "))].join(", ")}/>
      <label><input type="checkbox" checked={amounts} onChange={e=>show(e.target.checked)}/> Include net spend and cashback</label>
      <small>Names, merchants and payment sources stay private.</small>
      <div><button onClick={e=>exportImage(e,false)}><Download/> Download</button>
        {navigator.canShare?.({files:[new File([""],"wrapped.png",{type:"image/png"})]}) &&
          <button onClick={e=>exportImage(e,true)}><Share2/> Share</button>}</div>
      {error && <p role="alert">{error}</p>}
    </div>
  </Sheet>;
}

export default function Wrapped({rows,credits,go,state,remember}){
  const {hidden,format,percent}=useMoney();
  const [sharing,setSharing]=useState(false);
  const years=[...new Set(rows.map(r=>r.date.slice(0,4)))];
  const months=[...new Set(rows.map(r=>r.date.slice(0,7)))];
  if(!years.length)return <p>No purchases yet.</p>;
  if(hidden)return <section className="gc-box"><EyeOff/> Show amounts to view Financial Wrapped.</section>;
  const period=[...years,...months].includes(state?.period)?state.period:years[0];
  const annual=period.length===4;
  const stats=wrappedStats(rows,credits,period);
  const {total,peak,longest,quiet,merchant,category,card,improvement,personality,first,end}=stats;
  const slides=[
    ["Net spend",format(total.cashNet),total.count+(total.count===1?" purchase · ":" purchases · ")+format(total.spend)+" gross. After cashback, refunds and Paid Back.",{}],
    ["Biggest day",date(peak.date||first),format(peak.spend)+" in purchases on a single day.",{start:peak.date||first,end:peak.date||first,period:""}],
    ["Top category",category.name,format(category.spend)+" · "+percent(category.spend,total.spend)+" of gross spend.",{category:[category.name]}],
    merchant && ["Most visited",merchant.name,merchant.count+(merchant.count===1?" purchase · ":" purchases · ")+format(merchant.spend)+" spent here.",{merchant:[merchant.name]}],
    card && ["Most rewarding card",card.name,format(card.issuer)+" in estimated card cashback. Excludes merchant bonuses and cards without configured rates.",{payment:[card.name],status:"issuer"}],
    ["Cashback",format(total.cashback),total.issuer!=null?format(total.issuer)+" from cards · "+format(total.merchantBonus)+" merchant bonus"+(total.unsplit?" · "+format(total.unsplit)+" unsplit":""):"No card and merchant split available.",total.cashback?{status:"earned"}:null],
    ["Longest no-spend streak",longest+(longest===1?" day":" days"),quiet+(quiet===1?" spend-free day":" spend-free days")+" in total, based on recorded activity."],
    improvement && ["Biggest drop",improvement.name,format(improvement.drop)+" lower gross spend than "+date(improvement.from)+" – "+date(improvement.to)+".",{category:[improvement.name],period:"",start:improvement.from,end:improvement.to}],
    ["Your spending style",...personality]
  ].filter(Boolean);
  const index=Math.min(state?.index||0,slides.length-1);
  const [title,value,detail,filter]=slides[index];
  const choose=period=>remember({period,index:0});
  const move=i=>remember({period,index:Math.max(0,Math.min(slides.length-1,i))});
  const last=index===slides.length-1;
  return <div className="wrapped">
    <div className="wrap-tools">
      <div className="gc-segments">
        <button aria-pressed={annual} onClick={()=>choose(period.slice(0,4))}>Year</button>
        <button aria-pressed={!annual} onClick={()=>choose(months.find(m=>m.startsWith(period)))}>Month</button>
      </div>
      <Choice compact label="Wrapped period" options={(annual?years:months).map(p=>[p,label(p)])} value={period} change={choose}/>
    </div>
    <div className="wrap-stage" style={{"--glow":colors[index%colors.length]}} tabIndex={0} aria-label="Financial Wrapped. Use left and right arrow keys."
      onKeyDown={e=>{
        if(e.key==="ArrowLeft" || e.key==="ArrowRight"){e.preventDefault();move(index+(e.key==="ArrowLeft"?-1:1))}
      }}>
      <div className="wrap-progress">{slides.map(([name],i)=><button key={name} aria-label={name} aria-current={index===i?"step":undefined} data-lit={i<=index} onClick={()=>move(i)}/>)}</div>
      <div className="wrap-brand"><Sparkles size={19}/> {label(period)} Wrapped <span>{index+1} / {slides.length}</span></div>
      <Swipe className="wrap-swipe" left={()=>move(index+1)} right={()=>move(index-1)}>
        <div className="wrap-frame" key={period+title}>
          <svg viewBox="-150 -150 300 300" aria-hidden="true">
            {Array.from({length:28},(_,i)=><ellipse key={i} rx={100+index%3*8} ry={34+index%4*7} cx={index%2?19:0} transform={`rotate(${i*(index%2?360:180)/28})`} />)}
          </svg>
          <div aria-live="polite" aria-atomic="true">
            <span>{title}</span><strong>{value}</strong><p>{detail}</p>
            {filter && <button onClick={()=>go("Transactions",{period,...filter})}>{title==="Biggest drop"?"Previous purchases":"View purchases"} <ArrowUpRight size={16}/></button>}
          </div>
        </div>
      </Swipe>
      <div className="wrap-nav">
        <button aria-label="Previous slide" disabled={!index} onClick={()=>move(index-1)}><ArrowLeft/></button>
        <button onClick={()=>setSharing(true)}><Share2/> Share card</button>
        <button onClick={()=>move(last?0:index+1)}>{last?"Replay":"Next"} {last?<RotateCcw/>:<ArrowRight/>}</button>
      </div>
    </div>
    <small>Recorded activity · {date(first)} – {date(end)}</small>
    {sharing && <ShareCard {...{stats,period,format}} close={()=>setSharing(false)}/>}
  </div>;
}
