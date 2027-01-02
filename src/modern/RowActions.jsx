import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { Sheet } from "./Controls";
import {useMoney} from "../preferences";
import {summarize} from "../analytics";
import { dimensions } from "../explorer";

export default function RowSummary({row,open,onHold,onSelect,children,previewRows,...props}) {
  const [active,set] = useState(false);
  const [preview,peek]=useState(null);
  const hover=useRef(null);
  const {format,hidden}=useMoney();
  function leave(){clearTimeout(hover.current);peek(null)}
  function enter(e){
    if(!previewRows || !row.merchant || hidden || e.pointerType!=="mouse" || !matchMedia("(hover:hover)").matches)return;
    const el=e.currentTarget;
    hover.current=setTimeout(()=>{
      const rect=el.getBoundingClientRect();
      const stats=summarize(previewRows.filter(r=>r.merchant===row.merchant));
      peek({stats,left:Math.min(rect.left+32,innerWidth-266),top:rect.top>156?rect.top-132:rect.bottom+4});
    },520);
  }
  const held = useRef(false);
  const press = useRef(null);
  function cancel() {
    clearTimeout(press.current?.timer);
    press.current = null;
  }
  useEffect(()=>()=>{cancel();clearTimeout(hover.current)},[]);
  useEffect(()=>{
    if(!preview)return;
    window.addEventListener("scroll",leave,true);
    return ()=>window.removeEventListener("scroll",leave,true);
  },[preview]);
  if (!open && !onHold) return <summary {...props}>{children}</summary>;
  function hold() {
    if (!onHold) return show();
    cancel();
    held.current=true;
    onHold();
  }
  function show() {
    cancel();
    set(true);
  }
  return <>
    <summary {...props} data-hold="" title={onHold?"Hold to select":"Hold or right-click for more actions"}
      onPointerEnter={enter} onPointerDown={e=>{
        leave();cancel();
        held.current=false;
        if (e.target.closest("[data-peek]") || onSelect || !e.isPrimary || e.button!==0) return;
        press.current={x:e.clientX,y:e.clientY,timer:setTimeout(hold,520)};
      }}
      onPointerMove={e=>{
        const p=press.current;
        if(p && Math.hypot(p.x-e.clientX,p.y-e.clientY)>10) cancel();
      }}
      onPointerLeave={()=>{cancel();leave()}} onPointerCancel={cancel} onPointerUp={cancel}
      onContextMenu={e=>{
        e.preventDefault();
        if(e.target.closest("[data-peek]"))return;
        if (!held.current && !onSelect) {
          if (open && e.pointerType!=="touch") show();
          else hold();
        }
      }}
      onClick={e=>{
        if (active || held.current || onSelect) e.preventDefault();
        if (!held.current && !active) onSelect?.();
        held.current=false;
      }}>
      {children}
    </summary>
    {preview && !hidden && createPortal(<div role="tooltip" className="ux-preview" style={{top:preview.top,left:preview.left}}>
      <strong>{row.merchant}</strong>
      <span>{preview.stats.count} matching purchases</span>
      <span>Gross {format(preview.stats.spend)}</span><span>Cashback {format(preview.stats.cashback)}</span>
    </div>,document.querySelector(".gc"))}
    {active && createPortal(<Sheet title="Related transactions" close={()=>set(false)}>
      <div className="gc-form row-actions">
        {Object.entries(dimensions).map(([key,label])=>row[key] && row[key]!=="—" &&
          <button key={key} onClick={()=>{set(false);open({period:"",[key]:[row[key]]})}}>
            {label} · {row[key]}
          </button>)}
        <button onClick={()=>{set(false);open({period:"",start:row.date,end:row.date})}}>Same day · {row.date}</button>
      </div>
    </Sheet>, document.querySelector(".gc"))}
  </>;
}
