import {useState} from "react";
import {ArrowUpRight,ArrowDownLeft,Undo2,Gift,HandCoins} from "lucide-react";
import {activityCredits,activityResults,statuses} from "../activityQuery";
import {initial} from "../explorer";
import {breakdown,summarize,transaction} from "../analytics";
import {periodLabel} from "../periods";
import {useMoney} from "../preferences";
import {CashbackSummary,TransactionDetail} from "../TransactionReturns";
import TransactionIcon from "../TransactionIcon";
import {Sheet} from "./Controls";

// Local typographic marks avoid sending any purchase history to image hosts.
const marks=[
  [/^amazon\b/i,"a","#273446"],[/instamart|swiggy/i,"S","#bb4805"],
  [/^zomato/i,"z","#c52a41"],[/^uber/i,"Uber","#111"],
  [/^flipkart/i,"F","#2055ca"],[/^myntra/i,"M","#aa2563"],
  [/^netflix/i,"N","#8c1124"],[/^blinkit/i,"bl","#32691f"],
  [/^zepto/i,"Z","#6238a1"],[/^ola\b/i,"OLA","#29312c"]
];
export function MerchantMark({row}){
  const mark=marks.find(([match])=>match.test(row.merchant||""));
  if(!mark)return <TransactionIcon row={row}/>;
  return <span aria-hidden="true" className="ux-mark" style={{background:mark[2],fontSize:mark[1].length>1?11:20}}>{mark[1]}</span>;
}

export function Credits({item}){
  const {format}=useMoney();
  if(!item.back)return null;
  return <span className="ux-returns">
    {!!item.cashback && <span title="Cashback"><Gift size={13}/>{format(item.cashback)} cashback</span>}
    {!!item.refunds && <span title="Refund"><Undo2 size={13}/>{format(item.refunds)} refunded</span>}
  </span>;
}

export default function Inspect({rows,paidBack,params,close,open,go,origin}){
  const {format}=useMoney();
  const [limit,more]=useState(8);
  const f={...initial,period:"",...params};
  const result=activityResults(rows,f);
  const entries=result.entries;
  const credits=activityCredits(paidBack,f,result,rows[0]?.date);
  const total=summarize(entries,credits);
  const title=[f.priority,...f.merchant,...f.subType,...f.category,...f.payment].filter(Boolean).join(" · ")||
    (result.status!=="all"?statuses[result.status]:"Transactions");
  const period=result.limited?"Latest 30 days":result.period?periodLabel(result.period):[f.start,f.end].filter(Boolean).join(" – ")||"All time";
  const field=f.category.length?"subType":"category";
  return <Sheet title={title.length>68?"Selected purchases":title} close={close} origin={origin}>
    <div className="ux-inspect">
      <div className="ux-balance">
        <small>{period} · {entries.length} {entries.length===1?"purchase":"purchases"}</small>
        <strong>{format(total.cashNet)}</strong><span>Net spend</span>
        <div>Gross {format(total.spend)}</div>
        <Credits item={{...total,back:total.cashback+total.refunds}}/>
        {!!total.paidBack && <span className="ux-paid"><HandCoins size={15}/> {format(total.paidBack)} Paid Back</span>}
      </div>
      <CashbackSummary total={total}/>
      {breakdown(entries,field).slice(0,3).map(g=><div className="gc-line" key={g.name}><span>{g.name}</span><b>{format(g.spend)}</b></div>)}
      <h3>Purchases</h3>
      {!entries.length && <p>{result.error || "No purchases in this selection."}</p>}
      {entries.slice(0,limit).map((row,i)=>{
        const t=transaction(row);
        return <details key={row.txnId||i}>
          <summary><MerchantMark row={row}/><span>{row.merchant||row.description||row.category}<small>{row.date} · {row.payment}</small></span><b>{format(t.spend)}</b></summary>
          <TransactionDetail item={t}/>
        </details>;
      })}
      {limit<entries.length && <button className="ds-action" onClick={()=>more(limit+12)}>Show more</button>}
      <div className="ux-inspect-foot">
        {!entries.length && result.status==="earned" && <button className="ds-action" onClick={()=>go("Card assistant")}>Explore card rewards</button>}
        {!!credits.length && <button className="ds-action" onClick={()=>go("Paid Back")}><ArrowDownLeft/>Paid Back</button>}
        <button className="gc-primary" onClick={open}>View all transactions <ArrowUpRight size={16}/></button>
      </div>
    </div>
  </Sheet>;
}
