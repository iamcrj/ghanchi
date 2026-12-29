import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { Sheet } from "./Controls";
import { dimensions } from "../explorer";

export default function RowSummary({row,open,children,...props}) {
  const [active,set] = useState(false);
  const press = useRef(null);
  function cancel() {
    clearTimeout(press.current?.timer);
    press.current = null;
  }
  useEffect(()=>cancel,[]);
  if (!open) return <summary {...props}>{children}</summary>;
  function show() {
    cancel();
    set(true);
  }
  return <>
    <summary {...props} data-hold="" title="Hold or right-click for more actions"
      onPointerDown={e=>{
        cancel();
        if (!e.isPrimary || e.button!==0) return;
        press.current={x:e.clientX,y:e.clientY,timer:setTimeout(show,520)};
      }}
      onPointerMove={e=>{
        const p=press.current;
        if(p && Math.hypot(p.x-e.clientX,p.y-e.clientY)>10) cancel();
      }}
      onPointerLeave={cancel} onPointerCancel={cancel} onPointerUp={cancel}
      onContextMenu={e=>{e.preventDefault();show()}}
      onClick={e=>{if(active)e.preventDefault()}}>
      {children}
    </summary>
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
