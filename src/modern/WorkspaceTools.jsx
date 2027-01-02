import {useEffect,useRef,useState} from "react";
import {Sheet} from "./Controls";
import {ArrowDown, RotateCw} from "lucide-react";

const routes=["Overview","Transactions","Cards","Insights","Analytics","Recurring","Calendar","Settings"];
export function Shortcuts({go,close}){
  return <Sheet title="Keyboard shortcuts" close={close}>
    <div className="ux-keys">
      {routes.map((name,i)=><button className="gc-line" key={name} onClick={()=>go(name)}>{name}<kbd>Alt + {i+1}</kbd></button>)}
      {[["Search","⌘ / Ctrl + K"],["Quick actions","Q"],["Hide or show amounts","P"],["Move through transactions","↑ / ↓"],["Expand transaction","Enter"],["Close panel","Esc"],["Shortcuts","?"]].map(([name,key])=>
        <div className="gc-line" key={name}>{name}<kbd>{key}</kbd></div>)}
    </div>
  </Sheet>;
}

export function WorkspaceKeys({go,show,settings}){
  useEffect(()=>{
    function key(e){
      if(e.defaultPrevented||e.isComposing||e.ctrlKey||e.metaKey||document.querySelector("dialog:modal")||
        e.target.closest?.("input,textarea,select,[contenteditable=true]"))return;
      const shortcut=routes[Number(e.key)-1];
      if(e.altKey && shortcut){e.preventDefault();go(shortcut);return}
      if(e.altKey)return;
      if(e.key==="?")show("keys");
      else if(e.key==="q")show("quick");
      else if(e.key==="p"&&!e.repeat)settings.saveHidden(!settings.hidden);
      else if(["ArrowDown","ArrowUp"].includes(e.key)){
        if(!e.target.matches?.("body, .tx-ledger summary"))return;
        const all=[...document.querySelectorAll(".tx-ledger summary")].filter(el=>el.getClientRects().length);
        if(!all.length)return;
        const i=all.indexOf(e.target);
        const next=all[i<0?0:Math.max(0,Math.min(all.length-1,i+(e.key==="ArrowDown"?1:-1)))];
        next.focus({preventScroll:true});next.scrollIntoView({block:"nearest"});
      }else return;
      e.preventDefault();
    }
    window.addEventListener("keydown",key);
    return ()=>window.removeEventListener("keydown",key);
  },[go,settings,show]);
  return null;
}

export function RailHandle(){
  const [width,set]=useState(224);
  const change=n=>set(Math.max(218,Math.min(n,340)));
  return <div className="ux-handle" role="separator" tabIndex={0} aria-label="Sidebar width" aria-orientation="vertical"
    aria-valuemin={218} aria-valuemax={340} aria-valuenow={width} style={{"--size":width+"px"}}
    ref={el=>{if(el)el.parentElement.style.setProperty("--ux-width",width+"px")}}
    onPointerDown={e=>e.currentTarget.setPointerCapture(e.pointerId)}
    onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))change(e.clientX)}}
    onDoubleClick={()=>change(224)}
    onKeyDown={e=>{
      if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();change(width+(e.key==="ArrowLeft"?-12:12))}
    }}/>;
}

export function PullProgress(){
  const ref=useRef(null);
  useEffect(()=>{
    const el=ref.current;
    let y=null;
    function start(e){
      y=e.touches.length===1 && !window.scrollY && !document.querySelector("dialog:modal") && !e.target.closest(".zoom-plot")?e.touches[0].clientY:null;
    }
    function reset(){el.hidden=true;y=null}
    function move(e){
      if(y===null || e.touches.length!==1)return reset();
      const distance=e.touches[0].clientY-y;
      el.hidden=distance<24;
      el.style.setProperty("--pull",Math.min(1,distance/110));
      el.dataset.ready=distance>110;
    }
    const events={touchstart:start,touchmove:move,touchend:reset,touchcancel:reset};
    for(const [type,fn] of Object.entries(events))window.addEventListener(type,fn,{passive:true});
    return ()=>{for(const [type,fn] of Object.entries(events))window.removeEventListener(type,fn)};
  },[]);
  return <div ref={ref} className="ux-pull" hidden><span><ArrowDown/> Pull to refresh</span><span><RotateCw/> Release to refresh</span></div>;
}
