import { toPaise } from "../analytics.js";
import { BatchActions } from "../ExpenseBatch";
import { useState } from "react";
import { ListChecks, X } from "lucide-react";
import { Sheet } from "./Controls";
import { rewardStats } from "../rewards";
import { useMoney } from "../preferences";
import PreviewList from "../PreviewList";

export default function Selection({rows,toggle,clear,manager}) {
  const {format}=useMoney();
  const [review,show]=useState(false);
  const stats=rewardStats(rows);
  return <div className="gx-selection">
    <button disabled={!rows.length} onClick={()=>show(true)}>
      <ListChecks size={20}/><span>{rows.length?rows.length+" selected":"Select transactions"}
        {rows.length>0 && <small>Net {format(stats.cashNet)} · View breakdown</small>}
      </span>
    </button>
    <button aria-label="Exit selection" onClick={clear}><X size={20}/></button>
    <BatchActions manager={manager} rows={rows}/>
    {review && <Sheet title={rows.length+" selected"} close={()=>show(false)}>
      <div className="gx-totals">
        {[["Gross spend",stats.spend],["Net spend",stats.cashNet],["Total cashback",stats.cashback],
          ["Refunds",stats.refunds],["Card cashback",stats.issuer],["Merchant bonus",stats.merchantBonus],
          ...(stats.unsplit?[["Unsplit cashback",stats.unsplit]]:[])].map(([name,n])=>
          <div key={name}><small>{name}</small><b>{format(n)}</b></div>)}
      </div>
      <p>Includes selected purchases across filters.</p>
      <PreviewList items={rows}>{row=><button key={row.txnId} className="gx-remove" onClick={()=>{
        if (rows.length===1) show(false);
        toggle(row);
      }}>
        <span>{row.merchant||row.description}<small>{row.date} · {row.payment}</small></span>
        <b>{format(toPaise(row.amount))}</b><X size={16} aria-label="Remove"/>
      </button>}</PreviewList>
    </Sheet>}
  </div>;
}
