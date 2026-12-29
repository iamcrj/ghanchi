import { TrendingUp, ChevronRight } from "lucide-react";
import { useMoney } from "../preferences";
import { intelligence } from "./discovery";
import { pad, shiftMonth } from "../reports";

export default function Pulse({rows,month,last,go,openMerchant}) {
  const {format,hidden,percent}=useMoney();
  if(hidden) return null;
  const {now,before,limit,forecast,growth,merchant,total,outlier}=intelligence(rows,month,last);
  const signals=[];
  const open = extra=>()=>go("Transactions",{period:month,...extra});
  if(forecast!==null) signals.push(["Month-end projection",format(forecast)+" gross at the recorded daily pace through "+last,open({})]);
  if(before.spend && now.count){
    const delta=now.spend-before.spend;
    signals.push(["Spending pace",!delta?"Unchanged from last month":percent(Math.abs(delta),before.spend)+(delta>0?" higher":" lower")+" than last month",()=>go("Compare",{anchor:month,ranges:[month,shiftMonth(month,-1)].map(m=>[m+"-01",m+"-"+pad(limit)])})]);
    if(now.spend) signals.push(["Cashback rate",percent(now.cashback,now.spend)+" vs "+percent(before.cashback,before.spend)+" last month",open({status:"earned",end:month+"-"+pad(limit)})]);
  }
  if(growth) signals.push(["Rising expenses",growth.name+" increased three months in a row",open({category:[growth.name]})]);
  if(merchant?.spend) signals.push(["Top merchant",merchant.name+" accounts for "+percent(merchant.spend,total.spend)+" of gross spending",()=>openMerchant(merchant.name)]);
  if(outlier) signals.push(["Unusual purchase",outlier.row.description+" · "+outlier.ratio.toFixed(1)+"× the earlier median for "+outlier.row.category,open({start:outlier.row.date,end:outlier.row.date,category:[outlier.row.category]})]);
  if(!signals.length) return null;
  return <section className="gc-box discover">
    <h2><TrendingUp/>Spending insights</h2>
    <small>Monthly comparisons use days 1–{limit}. Forecasts assume a steady daily pace and can vary with large purchases.</small>
    <div className="ds-signals">{signals.map(([label,value,action])=>
      <button key={label} className="ds-tile" onClick={action}><small>{label} <ChevronRight size={15}/></small>{value}</button>)}</div>
  </section>;
}
