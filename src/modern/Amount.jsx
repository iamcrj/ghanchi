import {format as currency} from "../analytics";
import { useEffect, useRef } from "react";
import { animate, useReducedMotion } from "motion/react";
import { useMoney } from "../preferences";
export default function Amount({ value }) {
  const { format, hidden } = useMoney(),
    el = useRef(null),
    last = useRef(value),
    reduce = useReducedMotion();
  useEffect(() => {
    const start = last.current;
    last.current = hidden ? null : value;
    if (hidden || reduce || start === null || start === value) return;
    const node = el.current;
    const control = animate(start, value, {
      duration: 0.38,
      onUpdate: (n) => (node.textContent = format(Math.round(n))),
    });
    return () => control.stop();
  }, [value, format, hidden, reduce]);
  useEffect(()=>{
    if(!hidden)return;
    const node=el.current;
    let timer,pressed=false;
    const stop=()=>{
      clearTimeout(timer);
      if(pressed)node.textContent=format(value);
      pressed=false;
    };
    const down=e=>{
      if(e.button!==0 || !e.isPrimary)return;
      stop();
      timer=setTimeout(()=>{
        pressed=true;
        node.textContent=currency(value);
        node.closest("button,summary")?.setAttribute("data-revealed","true");
      },380);
    };
    const reset=()=>node.closest("[data-revealed]")?.removeAttribute("data-revealed");
    node.addEventListener("pointerdown",down);
    node.addEventListener("pointerleave",stop);
    const events=["pointerup","pointercancel","blur","visibilitychange"];
    events.forEach(k=>window.addEventListener(k,stop,true));
    window.addEventListener("pointerdown",reset,true);
    return ()=>{
      stop();reset();
      node.removeEventListener("pointerdown",down);
      node.removeEventListener("pointerleave",stop);
      events.forEach(k=>window.removeEventListener(k,stop,true));
      window.removeEventListener("pointerdown",reset,true);
    };
  },[hidden,value,format]);
  return (
    <strong data-peek={hidden||undefined} key={hidden ? "masked" : "visible"} ref={el}>
      {format(value)}
    </strong>
  );
}
