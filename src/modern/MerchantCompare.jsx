import {ArrowUpRight,Columns2} from "lucide-react";
import {merchantProfile} from "../spendingInsights";
import {rewardStats} from "../rewards";
import {useMoney} from "../preferences";
import {Choice} from "./Controls";

export default function MerchantCompare({rows,merchant,merchants,period,go,selected=[],remember,open,toggle}) {
  const {format,percent}=useMoney();
  const options=merchants.filter(m=>m!==merchant.name);
  if(!options.length)return null;
  const peer=merchant.peers.find(p=>p.name!==merchant.name)?.name || options[0];
  const second=options.includes(selected[0])?selected[0]:peer;
  const third=options.includes(selected[1]) && selected[1]!==second?selected[1]:"";
  const names=[merchant.name,second,third].filter(Boolean);
  const profiles=open?names.map(n=>merchantProfile(rows,n)):[];
  const choices=options.slice().sort().map(m=>[m,m]);
  return <section className="gc-box mr-page">
    <button className="ds-action" aria-expanded={open} onClick={()=>toggle(!open)}><Columns2/>{open?"Close comparison":"Compare merchants"}</button>
    {open && <>
      <div className="hm-filters">
        <Choice label="Compare with" value={second} options={choices} change={v=>remember([v,v===third?"":third])}/>
        {options.length>1 && <Choice label="Third merchant" value={third} options={[["","None"],...choices.filter(([v])=>v!==second)]} change={v=>remember([second,v])}/>}
      </div>
      <div className="mc-grid">{profiles.map(g=>{
        const rewards=rewardStats(g.purchases);
        const stats=[["Purchases",g.count],["Gross spend",format(g.spend)],["Net spend",format(g.cashNet)],["Average order",format(Math.round(g.spend/g.count))],
          ["Total cashback",format(g.cashback)],["Cashback rate",percent(g.cashback,g.spend)],["Merchant bonus",format(rewards.merchantBonus)],["Refunds",format(g.refunds)],
          ["Average gap",g.gap===null?"—":g.gap.toFixed(1)+" days"],["Top source",g.source.name],["Best rate",g.best?g.best.name+" · "+percent(g.best.cashback,g.best.spend):"—"]];
        return <article key={g.name}><h3>{g.name}</h3>{stats.map(([label,v])=><div key={label}>{label}<b>{v}</b></div>)}
          <button className="ds-action" onClick={()=>go("Transactions",{period,merchant:[g.name]})}>Activity <ArrowUpRight/></button></article>;
      })}</div>
      <small>Best rates exclude refunded purchases and known merchant bonuses. Sources without configured rates use total cashback.</small>
    </>}
  </section>;
}
