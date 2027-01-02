import {useEffect,useState} from "react";
import {Sheet} from "./Controls";

const definitions={
  Savings:"Recorded cashback plus refunds. Paid Back reduces net spend separately.",
  "Net spend":"Gross spend minus recorded cashback, refunds and any Paid Back amounts in this view. Paid Back applies to dates and categories, without assigning it to a card or merchant.",
  "Gross spend":"Sum of the purchase amounts before cashback, refunds or Paid Back. Each purchase is rounded to paise.",
  Cashback:"Card cashback, merchant bonuses and unsplit cashback. The effective rate divides total cashback by gross spend. Refunds and Paid Back are separate.",
  Refunds:"Sum of refunds recorded against the purchases in this view. Refunds reduce net spend without increasing cashback.",
  "Paid Back":"Money received against a category and subcategory. It reduces net spend in the month received.",
  "Daily average":"Gross spend divided by the number of calendar days in the period, including days without purchases.",
  "Average purchase":"Gross spend divided by the transaction count.",
  "Card cashback":"Estimated issuer portion of recorded cashback after applying the configured rate, minimum purchase and remaining statement limit.",
  "Merchant bonus":"Recorded cashback above the estimated issuer portion for sources with configured cashback rules.",
  "Cashback rate":"Recorded cashback divided by gross spend, expressed as a percentage."
};

export default function MetricHelp(){
  const [label,show]=useState("");
  useEffect(()=>{
    let press,block;
    const cancel=()=>{clearTimeout(press?.timer);press=null};
    const find=e=>e.target.closest?.("[data-formula]");
    function down(e){
      cancel();
      block=null;
      if(e.target.closest?.("[data-peek]"))return;
      const el=find(e);
      if(!el || !e.isPrimary || e.button!==0)return;
      press={x:e.clientX,y:e.clientY,timer:setTimeout(()=>{
        if(el.isConnected){block=el;show(el.dataset.formula)}
      },520)};
    }
    function move(e){
      if(press && Math.hypot(e.clientX-press.x,e.clientY-press.y)>9)cancel();
    }
    function key(e){
      const el=find(e);
      if(el && (e.key==="?" || (e.key==="Enter" && e.shiftKey))){
        e.preventDefault();show(el.dataset.formula);
      }
    }
    function click(e){
      if((block && block.contains(e.target)) || e.target.closest?.("[data-revealed]")){e.preventDefault();e.stopPropagation()}
      block=null;
    }
    function menu(e){
      const el=find(e);
      if(e.target.closest?.("[data-peek]")){e.preventDefault();return}
      if(el){e.preventDefault();cancel();block=el;show(el.dataset.formula)}
    }
    const events={pointerdown:down,pointermove:move,pointerup:cancel,pointercancel:cancel,keydown:key,click,contextmenu:menu};
    for(const [k,fn] of Object.entries(events)) document.addEventListener(k,fn,true);
    return ()=>{cancel();for(const [k,fn] of Object.entries(events)) document.removeEventListener(k,fn,true)};
  },[]);
  return label && <Sheet title={label} close={()=>show("")}><p>{definitions[label]}</p></Sheet>;
}
