import { useState } from "react";
import { CalendarDays, ChartColumn, ChevronDown, ChevronRight, Gift, Store, CreditCard, Landmark, Wallet, CircleHelp, PanelsTopLeft, ChartPie } from "lucide-react";
import { sourceTypes, statements, cycleDates } from "../cardDetails";
import { useMoney } from "../preferences";
import { Choice, Swipe } from "./Controls";
import "./CardReports.css";
import { RewardLink } from "../RewardViews";
import { limitProgress } from "../rewards";

const icons = { "Credit card": CreditCard, "Debit card": CreditCard, Bank: Landmark, Wallet };
const dateLabel = new Intl.DateTimeFormat("en-IN", { day:"numeric", month:"short", year:"numeric", timeZone:"UTC" });
const date = value => dateLabel.format(new Date(value));

export function CardViews({ view, change, hasCycles }) {
  return <div className="card-views" role="group" aria-label="Cards view">
    {[
      ["Wallet", PanelsTopLeft, "Cards Overview"], ["Statements", CalendarDays], ["By type", ChartPie],
    ].map(([id, Icon, label = id]) => (id !== "Statements" || hasCycles) &&
      <button key={id} aria-pressed={view === id} onClick={() => change(id)}>
        <Icon aria-hidden="true" />{label}
      </button>)}
  </div>;
}

function Metrics({ item, rows }) {
  const {format, percent} = useMoney();
  const rate = percent(item.cashback, item.spend);
  return <div className="cr-metrics">
    <span>Gross spend<b>{format(item.spend)}</b></span>
    <RewardLink title="Total cashback" rows={rows} initial="earned"><span>Cashback · {item.cashback > 0 && rate === "0.0%" ? "<0.1%" : rate}<b>{format(item.cashback)}</b></span></RewardLink>
    <span>Net spend<b>{format(item.cashNet)}</b></span>
  </div>;
}

function ReportCard({ item, go, today, month, total, rows }) {
  const { hidden, percent } = useMoney();
  const Icon = icons[item.type] || CircleHelp;
  const cycle = !!item.end;
  const closing = item.daysLeft < 0 ? "Closed" : item.daysLeft === 0 ? "Closes today"
    : item.daysLeft === 1 ? "Closes tomorrow" : "Closes in " + item.daysLeft + " days";
  function open() {
    const payment = item.sources.map(name => name === "—" ? "Unspecified" : name);
    go("Transactions", cycle
      ? {payment, start:item.start, end:item.end > today ? today : item.end, period:""}
      : {payment, period:month});
  }
  return <article className="cc-panel cr-item">
    <div className="cr-title">
      <Icon aria-hidden="true"/>
      <div><strong>{item.name || item.type}</strong>
        <div>{cycle ? date(item.start) + " – " + date(item.end)
          : item.sources.length + (item.sources.length === 1 ? " source" : " sources")}</div>
      </div>
    </div>
    {cycle ? <span className="cr-badge">{closing}</span> : !hidden && total > 0 &&
      <div className="cr-share">
        <span><i style={{width: item.spend / total * 100 + "%"}} /></span>
        {percent(item.spend, total)} of spend
      </div>}
    {cycle && item.terms?.limit != null && <StatementLimit item={item} rows={rows}/>}
    {item.count ? <>
      <Metrics item={item} rows={rows}/>
      {cycle && item.terms && <StatementSplit key={item.end} item={item} rows={rows}/>}
      <button onClick={open} aria-label={"View transactions for " + (item.name || item.type)}>
        View {item.count} {item.count === 1 ? "transaction" : "transactions"} <ChevronRight/>
      </button>
    </> : <span>No recorded transactions</span>}
  </article>;
}

export function Statements({ rows, cards, go, today, offset, setOffset }) {
  const items = statements(rows, cards, today, Number(offset));
  const {format} = useMoney();
  const move = delta => setOffset(String(Math.max(-11,Math.min(0,Number(offset)+delta))));
  return <Swipe className="cc cr-swipe" left={()=>move(1)} right={()=>move(-1)}>
    <section className="cc-panel cr-intro">
      <Choice label="Statement cycle" value={offset} change={setOffset}
        options={Array.from({length:12}, (_,i) => [String(-i), i === 0 ? "Current cycle" : i === 1 ? "Last cycle" : i + " cycles ago"])} />
      <div>
        Gross spend across {items.length} credit cards
        <strong>{format(items.reduce((sum,item) => sum + item.spend,0))}</strong>
      </div>
      <div className="rw-tabs">
        <button disabled={offset==="-11"} onClick={()=>move(-1)}>← Previous cycle</button>
        <button disabled={offset==="0"} onClick={()=>move(1)}>Next cycle →</button>
      </div>
      <p>Each cycle includes its closing day. Totals use recorded purchase dates and may differ from bank statements. Payment due dates and balances are unavailable.</p>
    </section>
    <div className="cr-grid">
      {items.map(item => <ReportCard key={item.name} item={item} go={go} today={today} rows={rows.filter(r=>item.sources.includes(r.payment)&&r.date>=item.start&&r.date<=item.end&&r.date<=today)}/>)}
    </div>
    <LimitHistory {...{cards,rows,today,offset}}/>
  </Swipe>;
}

export function PaymentTypes({ entries, cards, month, change, periods, go }) {
  const groups = sourceTypes(entries, cards);
  const total = groups.reduce((sum,item) => sum + item.spend,0);
  return <>
    <Choice label="Period" value={month} change={change} options={Object.entries(periods)}/>
    <div className="cr-grid">
      {groups.map(item => <ReportCard key={item.type} item={item} go={go} month={month} rows={entries.filter(r=>item.sources.includes(r.payment))} total={total}/>)}
    </div>
  </>;
}

const month = new Intl.DateTimeFormat("en-IN",{month:"short",timeZone:"UTC"});

function LimitHistory({cards,rows,today,offset}) {
  const {format,percent,hidden}=useMoney();
  const [expanded,toggle]=useState(false);
  const [selectedMonths,selectMonth]=useState({});
  const limited=[...cards.values()].filter(c=>c.terms?.limit!=null);
  if (!limited.length) return null;
  const first = !expanded && -Number(offset)>=6 ? 6 : 0;
  const count = expanded ? 12 : 6;
  const usage = new Map();
  for (const row of rows) {
    if (!row.reward?.cycle || row.date>today) continue;
    const key = row.reward.card.name+"|"+row.reward.cycle;
    usage.set(key,(usage.get(key) ?? 0)+row.reward.issuer);
  }
  return <section className="cc-panel cr-history">
    <header>
      <h2><ChartColumn/>Cashback limit history</h2>
      <button aria-expanded={expanded} onClick={()=>toggle(!expanded)}>
        {expanded?"Show 6 cycles":"Show 12 cycles"} <ChevronDown/>
      </button>
    </header>
    <p>Select a closing month to see the card cashback earned that cycle. Merchant bonuses are excluded.</p>
    <div className="cr-history-grid">{limited.map(card=>{
      const cap=card.terms.limit;
      const cycles=Array.from({length:count},(_,i)=>{
        const index=first+count-1-i;
        const {start,end}=cycleDates(card.day,today,-index);
        const used=usage.get(card.name+"|"+end);
        return {index,start,end,used};
      });
      const active=cycles.find(c=>c.end===selectedMonths[card.name]) ?? cycles.find(c=>c.index===-Number(offset));
      return <article key={card.name}>
        <div className="cr-history-title"><CreditCard/><strong>{card.name}</strong><span>{format(cap)} limit</span></div>
        <div className="cr-bars" role="group" aria-label={card.name+" limit usage"}>
          {cycles.map(({start,end,used})=>{
            const label=date(start)+" – "+date(end)+" · "+(used==null?"No recorded purchases":format(used)+" cashback");
            return <button key={end} aria-pressed={end===active.end} aria-label={label} title={label}
              onClick={()=>selectMonth(prev=>({...prev,[card.name]:end}))}>
              <span>{used==null?"—":percent(used,cap).replace(".0%","%")}</span>
              <i><i style={{height:!hidden && cap && used?Math.min(100,100*used/cap)+"%":"0%"}}/></i>
              <b>{month.format(new Date(end))}</b>
            </button>;
          })}
        </div>
        <div className="cr-history-footer" aria-live="polite">
          <span>{date(active.start)} – {date(active.end)}</span>
          <strong>{active.used==null?"No recorded purchases":format(active.used)+" cashback"}</strong>
        </div>
      </article>;
    })}</div>
  </section>;
}

function StatementLimit({item,rows}) {
  const {format,hidden}=useMoney();
  const {used,left,ratio,eligibleSpend}=limitProgress(item);
  const closed=item.daysLeft<0;
  return <div className="cr-rewards cr-allowance">
    <RewardLink title="Limit usage" rows={rows} metric="issuer" className="rw-limit">
      {!hidden && <LimitRing ratio={ratio}/>}
      <span><strong>{format(left)} {closed?"unused":"left"}</strong>
        <small>{format(used)} of {format(item.terms.limit)} used</small></span>
    </RewardLink>
    {!closed && <small>{left?format(eligibleSpend)+" more eligible spend at "+item.terms.rate+"% to reach the limit":"Limit reached"}</small>}
  </div>;
}

function LimitRing({ratio}) {
  return <span className="rw-ring">
    <svg viewBox="0 0 42 42" aria-hidden="true"><circle cx="21" cy="21" r="18"/>
      {ratio>0 && <circle key={ratio} cx="21" cy="21" r="18" pathLength="100" strokeDasharray={ratio*100+" 100"}/>}
    </svg>{Math.round(ratio*100)}%
  </span>;
}

function StatementSplit({item,rows}) {
  const [open,setOpen]=useState(false);
  const {format,percent,hidden}=useMoney();
  const {base,rate}=item.terms;
  return <div className="cr-split">
    <button aria-expanded={open} onClick={()=>setOpen(!open)}>
      <Gift/>Cashback split<ChevronDown/>
    </button>
    {open && <div className="cr-split-body">
      {!hidden && item.cashback>0 && <div className="cr-split-track" aria-hidden="true">
        <i style={{width:100*item.issuer/item.cashback+"%"}}/>
      </div>}
      {[["issuer","Card cashback",CreditCard],["merchantBonus","Merchant bonus",Store]].map(([metric,title,Icon])=>
        <RewardLink key={metric} title={title} metric={metric} rows={rows} initial="earned">
          <Icon/><span>{title}{item.spend>0 && <small>{percent(item[metric]??0,item.spend)} of spend</small>}</span>
          <b>{format(item[metric]??0)}</b>
        </RewardLink>)}
      <small>Estimated at up to {rate}% card cashback{base>0 && " on purchases above "+format(base)}. Merchant bonuses don’t use the card limit.</small>
    </div>}
  </div>;
}

export function CardRewards({ item, card, cycle, rows, history, today }) {
  const {format, percent, hidden} = useMoney();
  if (!card?.terms) return null;
  const {rate,base} = card.terms;
  const progress=cycle && limitProgress(cycle);
  const closed=cycle?.daysLeft<0;
  const cycleRows=progress && history.filter(r=>r.date<=today && r.reward?.card.name===card.name && r.reward.cycle===cycle.end);
  return <div className="cr-rewards">
    <div><strong>Cashback split</strong><span>Up to {rate}%{base>0 && " above "+format(base)}</span></div>
    {["issuer","merchantBonus"].map((metric,i)=><RewardLink key={metric} title={i?"Merchant bonus":"Card cashback"} rows={rows} metric={metric} initial="earned">
      <span>{i?"Merchant bonus":"Card cashback"}{item.spend>0 && " · "+percent(item[metric] ?? 0,item.spend)}</span><b>{format(item[metric] ?? 0)}</b>
    </RewardLink>)}
    {progress && <>
      <div className="cr-limit"><strong>{closed?"Closed cycle":"Current cycle"}</strong><span>{date(cycle.start)} – {date(cycle.end)}</span></div>
      <RewardLink title="Limit usage" rows={cycleRows} metric="issuer" className="rw-limit">
        {!hidden && <LimitRing ratio={progress.ratio}/>}
        <span><strong>{format(progress.left)} {closed?"unused":"left"}</strong><small>{format(progress.used)} of {format(card.terms.limit)} used</small></span>
      </RewardLink>
      {!closed && <small>{cycle.daysLeft===0?"Closes today":cycle.daysLeft+" days to close"} · {progress.left?format(progress.eligibleSpend)+" more eligible spend at "+rate+"% to reach the limit":"Limit reached"}</small>}
    </>}
    <small>Estimated from recorded cashback. {progress && "Only card cashback counts towards the limit."}</small>
  </div>;
}
