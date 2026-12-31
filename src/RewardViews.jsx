import MerchantLink from "./modern/MerchantLink";
import { createPortal } from "react-dom";
import { useContext, useState } from "react";
import { ChevronDown, ChevronRight, CreditCard, Gift, Layers, TrendingUp, Trophy, Store, CalendarDays, Info } from "lucide-react";
import { useMoney } from "./preferences";
import { transaction, summarize } from "./analytics";
import { rewardGroups, rewardLabels, rewardStats, rewardValue } from "./rewards";
import { monthLabel } from "./reports";
import { Modern } from "./modern/context";
import { Choice as ModernChoice, Sheet } from "./modern/Controls";
import TransactionIcon from "./TransactionIcon";
import { BackAmount, ReturnBreakdown } from "./TransactionReturns";
import "./Rewards.css";

function Choice(props) {
  const modern = useContext(Modern);
  if (modern) return <ModernChoice {...props}/>;
  return <label className="cc-picker">{props.label}
    <select value={props.value} onChange={e=>props.change(e.target.value)}>
      {props.options.map(([value,name])=><option key={value} value={value}>{name}</option>)}
    </select>
  </label>;
}

function PageList({items,render,size=5}) {
  const [limit,more]=useState(size);
  return <>{items.slice(0,limit).map(render)}
    {items.length>size && <button className="rw-more" onClick={()=>more(limit>=items.length?size:limit+10)}>
      {limit>=items.length?"Show less":"Show more · "+(items.length-limit)+" left"}</button>}</>;
}

function Purchase({row,metric}) {
  const [open,set]=useState(false);
  const {format}=useMoney();
  const item=transaction(row);
  const value=rewardValue(row,metric);
  return <div className="rw-purchase">
    <button className="rw-line" aria-expanded={open} onClick={()=>set(!open)}>
      <span><strong>{row.merchant || row.description || row.category}</strong><small>{row.date} · {row.payment}</small></span>
      <span><b>{format(item.spend)}</b><small className={value?"rw-gain":""}>{value ? "+"+format(value) : "No earnings"}</small></span>
      <ChevronDown/>
    </button>
    {open && <div className="rw-expanded">
      <div>{row.category} · {row.subType || "Unspecified"}</div>
      {row.notes && row.notes!==row.merchant && <small>{row.notes}</small>}
      <strong><BackAmount item={item}/> · Net {format(item.cashNet)}</strong>
      <ReturnBreakdown item={item}/>
      <MerchantLink row={row}/>
      {!row.reward && item.cashback>0 && <small>Unsplit cashback · No card rate supplied</small>}
    </div>}
  </div>;
}

export function RewardLedger({rows,metric="cashback",initial="all"}) {
  const [filter,select]=useState(initial);
  const {format}=useMoney();
  const stats=rewardStats(rows,metric);
  const list=filter==="all"?rows:stats[filter];
  return <div className="rw rw-ledger">
    <div className="rw-caption">{rewardLabels[metric]}</div>
    <div className="rw-tabs" role="group" aria-label="Cashback status">
      {[["all","All",rows],["earned","Earned",stats.earned],["missed","None",stats.missed]].map(([key,label,items])=>
        <button key={key} aria-pressed={filter===key} onClick={()=>select(key)}>{label} {items.length}</button>)}
    </div>
    {list.length ? <>
      <small>{format(summarize(list).spend)} spent · {format(statsFor(list,metric))} earned</small>
      {metric==="cashback" && list.some(row=>row.reward) &&
        <small>Card {format(statsFor(list,"issuer"))} · Merchant {format(statsFor(list,"merchantBonus"))}{stats.unsplit>0 && " · Unsplit "+format(statsFor(list,"unsplit"))}</small>}
      <PageList key={filter} items={list} render={row=><Purchase key={row.txnId} row={row} metric={metric}/>}/>
    </> : <small>No matching transactions.</small>}
  </div>;
}

function statsFor(rows,metric) {
  return rows.reduce((sum,r)=>sum+rewardValue(r,metric),0);
}

export function RewardLink({rows,metric="cashback",title,children,initial="all",className=""}) {
  const [open,set]=useState(false);
  return <>
    <button className={"rw-link "+className} aria-haspopup="dialog" title={title+" · View transactions"} onClick={()=>set(true)}>{children}<ChevronRight size={15}/></button>
    {open && createPortal(
      <Sheet title={title} close={()=>set(false)}><RewardLedger rows={rows} metric={metric} initial={initial}/></Sheet>,
      document.querySelector(".redesign-shell") ?? document.body
    )}
  </>;
}

function Group({group,metric,field,maximum,contribution=false}) {
  const [open,set]=useState(false);
  const {format,percent,hidden}=useMoney();
  const {entries,name,spend,earned}=group;
  const amount=group[metric];
  const Icon=field==="month"?CalendarDays:field==="merchant"?Store:CreditCard;
  const nested=field==="category" && entries.some(r=>r.subType);
  return <div className="rw-group">
    <button className="rw-line" aria-expanded={open} onClick={()=>set(!open)}>
      {["category","subType"].includes(field)?<TransactionIcon row={field==="category"?{category:name}:entries[0]}/>:<i><Icon/></i>}
      <span><strong>{field==="month"?monthLabel(name):name}</strong>
        <small>{earned.length}/{entries.length} earned · {format(spend)} spent</small></span>
      <span><b>{format(amount)}</b><small className="rw-gain">{contribution?percent(amount,maximum)+" share":percent(amount,spend)+" rate"}</small></span>
      <ChevronDown/>
      {!hidden && <span className="rw-bar"><i style={{width:(maximum?100*amount/maximum:0)+"%"}}/></span>}
    </button>
    {open && <div className="rw-expanded">
      {nested && <div className="rw-nested">
        {rewardGroups(entries,"subType",metric).map(child=><Group key={child.name} group={child} metric={metric} field="subType" maximum={amount}/>)}
      </div>}
      {nested ? <RewardLink title={name+" transactions"} rows={entries} metric={metric}>All {entries.length} transactions</RewardLink>
        : <RewardLedger rows={entries} metric={metric}/>}
    </div>}
  </div>;
}

export function ComparisonRow({source,rows}) {
  const [open,set]=useState(false);
  const {format,percent}=useMoney();
  const metric=rows.some(r=>r.reward)?"issuer":"cashback";
  return <div className="rw-group">
    <button className="rw-line" aria-expanded={open} onClick={()=>set(!open)}>
      <span><strong>{source.name}</strong><small>{source.count} {source.count===1?"purchase":"purchases"} · {format(source.spend)} spent</small></span>
      <span><b className="rw-gain">{percent(source.cashback,source.spend)}</b><small>{format(source.cashback)} {metric==="issuer"?"card":"unsplit"}</small></span>
      <ChevronDown/>
    </button>
    {open && <RewardLedger rows={rows} metric={metric}/>}
  </div>;
}

function AmountTile({title,value,rows,metric,initial,note}) {
  return <RewardLink {...{title,rows,metric,initial}} className="rw-tile"><span><small>{title}</small><strong>{value}</strong>{note && <small>{note}</small>}</span></RewardLink>;
}

export function Performance({rows,card}) {
  const {format,percent}=useMoney();
  const [field,group]=useState("category");
  const [choice,choose]=useState("cashback");
  const [sort,order]=useState("reward");
  const metric=card?.terms?choice:"cashback";
  const stats=rewardStats(rows,metric);
  const groups=rewardGroups(rows,field,metric,sort==="reward"?metric:sort);
  const maximum=Math.max(0,...groups.map(g=>g[metric]));
  return <section className="cc-panel rw">
    <h2><Layers/>Card performance</h2>
    {!rows.length?<p>No purchases in this period.</p>:<>
      {card?.terms && <Choice label="Reward type" value={metric} change={choose} options={Object.entries(rewardLabels).slice(0,3)}/>}
      <div className="rw-grid">
        <AmountTile title={rewardLabels[metric]} rows={rows} metric={metric} value={format(stats[metric])} note={percent(stats[metric],stats.spend)+" effective rate"}/>
        <AmountTile title="Earned" rows={rows} initial="earned" metric={metric} value={stats.earned.length+" of "+rows.length} note={format(stats.rewardedSpend)+" spent"}/>
        <AmountTile title="No earnings" rows={rows} initial="missed" metric={metric} value={format(stats.missedSpend)} note={stats.missed.length+" transactions"}/>
        <AmountTile title="Rewarded spend" rows={rows} metric={metric} initial="earned" value={percent(stats.rewardedSpend,stats.spend)} note="Share of gross spend"/>
      </div>
      <small className="rw-note"><Info/>{card?.terms?"Rates include all purchases. Card cashback is estimated at up to "+card.terms.rate+"%. Excess rewards are attributed to merchants.":"No card rate available. Cashback is shown unsplit."}</small>
      <div className="rw-selects">
        <Choice label="Group by" value={field} change={group} options={[["category","Category"],["subType","Subcategory"],["merchant","Merchant"],["month","Month"]]}/>
        {field!=="month" && <Choice label="Sort by" value={sort} change={order} options={[["reward","Cashback"],["count","Count"],["spend","Spend"]]}/>}
      </div>
      <PageList key={field+metric+sort} items={groups} render={g=><Group key={g.name} group={g} field={field} metric={metric} maximum={maximum}/>}/>
    </>}
  </section>;
}

function Contributions({rows,field,metric}) {
  const {format}=useMoney();
  const groups=rewardGroups(rows,field,metric).filter(g=>g[metric]>0);
  const total=statsFor(rows,metric);
  return <section className="an-panel rw">
    <h3>{field==="merchant"?<Store/>:<CreditCard/>}{field==="merchant"?"By merchant":"By payment source"}</h3>
    <small>{format(total)} · Share of {rewardLabels[metric].toLowerCase()}</small>
    <PageList items={groups} render={g=><Group key={g.name} group={g} metric={metric} field={field} maximum={total} contribution/>}/>
    {!groups.length && <p>No rewards for this measure.</p>}
  </section>;
}

function RewardTrend({rows}) {
  const {hidden,format,percent}=useMoney();
  const [chart,change]=useState("mix");
  const months=rewardGroups(rows,"month");
  const maxRate=Math.max(0,...months.map(m=>m.spend?m.cashback/m.spend:0));
  const maximum=Math.max(1,...months.map(m=>m.cashback));
  const parts=["issuer","merchantBonus","unsplit"];
  return <section className="an-panel rw">
    <h3><TrendingUp/>Monthly rewards</h3>
    <div className="rw-tabs" role="group" aria-label="Monthly reward chart">
      <button aria-pressed={chart==="mix"} onClick={()=>change("mix")}>Cashback split</button>
      <button aria-pressed={chart==="rate"} onClick={()=>change("rate")}>Effective rate</button>
    </div>
    {chart==="mix" && <div className="rw-key">{parts.map(k=><small key={k}><i className={"rw-"+k}/>{rewardLabels[k]}</small>)}</div>}
    <PageList items={months} size={6} render={m=>
      <RewardLink key={m.name} rows={m.entries} title={monthLabel(m.name)} className="rw-month">
        <span>{monthLabel(m.name)}</span>
        <span className="rw-stack">{!hidden && (chart==="rate"?<i className="rw-issuer" style={{width:(maxRate && m.spend ? 100*m.cashback/m.spend/maxRate : 0)+"%"}}/>:parts.map(k=><i className={"rw-"+k} key={k} style={{width:100*m[k]/maximum+"%"}}/>))}</span>
        <span><b>{format(m.cashback)}</b><small>{percent(m.cashback,m.spend)} rate</small></span>
      </RewardLink>}/>
    <small>Rates use gross spend. {chart==="mix"?"Bars show estimated sources. Unsplit rewards have no configured card rate.":"The longest bar marks the highest effective rate."}</small>
  </section>;
}

export function RewardsAnalytics({rows,history,end}) {
  const {format,percent}=useMoney();
  const [metric,set]=useState("cashback");
  const stats=rewardStats(rows);
  const year=history.filter(r=>r.date.slice(0,4)===end.slice(0,4) && r.date<=end);
  const best=k=>rows.reduce((a,b)=>rewardValue(a,k)>=rewardValue(b,k)?a:b);
  return <>
    <section className="an-panel rw">
      <h3><Gift/>Reward coverage</h3>
      <div className="rw-grid rw-wide">
        <AmountTile title="Spend earning cashback" value={percent(stats.rewardedSpend,stats.spend)} note={format(stats.rewardedSpend)+" of "+format(stats.spend)} rows={rows} initial="earned"/>
        <AmountTile title="Spend without cashback" value={format(stats.missedSpend)} note={stats.missed.length+" transactions"} rows={rows} initial="missed"/>
        <AmountTile title="Effective rate" value={percent(stats.cashback,stats.spend)} note={format(stats.cashback)+" earned"} rows={rows}/>
        <AmountTile title="Year to date" value={format(summarize(year).cashback)} rows={year} note={"Through "+end}/>
      </div>
      <div className="rw-grid rw-wide">{Object.keys(rewardLabels).map(k=>
        <AmountTile key={k} title={rewardLabels[k]} metric={k} value={format(stats[k])} rows={rows} initial="earned"/>)}</div>
    </section>
    <RewardTrend rows={rows}/>
    <div className="rw rw-selects"><Choice label="Contribution by" value={metric} change={set} options={Object.entries(rewardLabels)}/></div>
    <div className="rw-columns" key={metric}>
      <Contributions rows={rows} metric={metric} field="payment"/>
      <Contributions rows={rows} metric={metric} field="merchant"/>
    </div>
    <section className="an-panel rw">
      <h3><Trophy/>Highest rewards</h3>
      <div className="rw-grid">{["cashback","merchantBonus"].map(k=>{
        const row=best(k);
        return stats[k]>0?<AmountTile key={k} title={rewardLabels[k]} rows={[row]} metric={k} value={format(rewardValue(row,k))} note={(row.merchant || row.description)+" · "+row.date}/>:<small key={k}>No {rewardLabels[k].toLowerCase()} recorded.</small>;
      })}</div>
    </section>
  </>;
}
