import { cardDirectory, cycleDates } from "./cardDetails.js";
import { CardViews, Statements, PaymentTypes } from "./modern/CardReports";
import {SelectField} from "./modern/Controls"
import {Wallet} from "./modern/Extras"
import {useSetting} from "./preferences"
import { useState } from "react";
import { breakdown, monthly, monthOf, summarize, transaction } from "./analytics.js";
import { cardSuggestions, categoryRates, rankSources, rateOf } from "./cardStats.js";
import { monthLabel } from "./reports.js";
import { useMoney } from "./preferences.js";
import TransactionIcon from "./TransactionIcon.jsx";
import "./Cards.css";

const paths = {
  tap: "M4 10q1 2 0 4m4-7q3 5 0 10m4-12q5 7 0 14m4-16q7 9 0 18",
  chart: "M4 19V9m6 10V4m6 15v-7m5 7H2",
  layers: "m3 7 9-5 9 5-9 5zM3 12l9 5 9-5M3 17l9 5 9-5",
  reward: "M9 3q1 8 8 9-7 1-8 9-1-8-7-9 6-1 7-9ZM19 3v6m-3-3h6",
  cards: "M2 6h20v13H2zM2 10h20M6 15h4",
  month: "M4 5h16v16H4zM4 10h16M8 3v4m8-4v4",
  merchant: "M3 10l2-6h14l2 6M5 13v7h14v-7M3 10q3 5 6 0 3 5 6 0 3 5 6 0M10 20v-5h4v5",
  down: "m6 9 6 6 6-6",
};
function Glyph({ name }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

const sourceName = name => name === "—" ? "Unspecified" : name;
function Count({ value }) {
  return <span className="cc-count">{value} {value === 1 ? "transaction" : "transactions"}</span>;
}
const fields = { category: "Category", subType: "Subcategory" };

function Picker({ label, value, options, change }) {
  return <label className="cc-picker">{label}
    <SelectField aria-label={label} value={value} onChange={e => change(e.target.value)}>
      {Object.entries(options).map(([key,text]) => <option key={key} value={key}>{text}</option>)}
    </SelectField>
  </label>;
}

function Segments({ label, options, value, change }) {
  return <div className="cc-segments" role="group" aria-label={label}>
    {Object.entries(options).map(([key,text]) =>
      <button key={key} aria-pressed={value === key} onClick={() => change(key)}>{text}</button>)}
  </div>;
}

function Panel({ icon, title, children }) {
  return <div className="cc-panel">
    <h2><Glyph name={icon} />{title}</h2>
    {children}
  </div>;
}

function MoreRows({ items, render, size = 5 }) {
  const [expanded, toggle] = useState(false);
  return <>
    {(expanded ? items : items.slice(0, size)).map(render)}
    {items.length > size && <button className="cc-more" aria-expanded={expanded} onClick={() => toggle(!expanded)}>
      {expanded ? "Show less" : "Show all (" + items.length + ")"} <Glyph name="down" />
    </button>}
  </>;
}

function CardFace({ card, detail, today }) {
  const { format, percent } = useMoney();
  return <div className="cc-face">
    <div className="cc-line"><strong>{sourceName(card.name)}</strong><Glyph name="tap" /></div>
    <div className="cc-line">
      <div className="cc-chip" aria-hidden="true" />
      {detail && <span>{detail.type}{detail.day && " · Closes " + new Date(cycleDates(detail.day,today).end).toLocaleDateString("en-IN",{day:"numeric",month:"short",timeZone:"UTC"})}</span>}
    </div>
    <span>Gross spend · <Count value={card.count} /></span>
    <b>{format(card.spend)}</b>
    <div className="cc-line">
      <div>Cashback<strong>{format(card.cashback)}</strong></div>
      <div>Rate<strong>{percent(card.cashback, card.spend)}</strong></div>
      <div>Net spend<strong>{format(card.cashNet)}</strong></div>
    </div>
  </div>;
}

function Activity({ rows }) {
  const { format, percent, hidden } = useMoney();
  const [field, setField] = useState("category");
  const [order, setOrder] = useState("count");
  const groups = field === "month" ? monthly(rows).map(g => ({...g, name:g.month})) : breakdown(rows,field).sort((a,b) => b[order] - a[order]);
  const maximum = Math.max(1, ...groups.map(g => g[order]));
  return <Panel icon="layers" title="Card activity">
    <div className="cc-activity-controls">
      <Picker label="Group by" value={field} change={setField} options={{...fields, merchant:"Merchant", month:"Month"}} />
      <Segments label="Measure" value={order} change={setOrder} options={{count:"Count", spend:"Spend", cashback:"Cashback"}} />
    </div>
    {!groups.length && <p>No transactions for this payment source in the selected period.</p>}
    <MoreRows key={field + order} items={groups} render={g => {
      const label = field === "month" ? monthLabel(g.name) : sourceName(g.name);
      const matching = rows.filter(r => (field === "month" ? monthOf(r) : r[field] || "—") === g.name);
      return <details key={g.name}>
        <summary>
          {field === "month" || field === "merchant" ?
            <span className="txn-icon txn-violet"><Glyph name={field} /></span> :
            <TransactionIcon row={field === "category" ? {category:g.name} : matching[0]} />}
          <div className="cc-line"><strong>{label}</strong><b>{order === "count" ? <Count value={g.count} /> : format(g[order])}</b></div>
          <div className="cc-track"><i style={{width:hidden ? 0 : g[order] / maximum * 100 + "%"}} /></div>
          <div className="cc-meta cc-facts">
            {order !== "count" && <Count value={g.count} />}
            {order !== "spend" && <span>{format(g.spend)} spent</span>}
            <span>{order !== "cashback" && format(g.cashback) + " back · "}{percent(g.cashback,g.spend)} rate</span>
          </div>
          <Glyph name="down" />
        </summary>
        <Entries rows={matching} />
      </details>;
    }} />
  </Panel>;
}

function Entries({ rows }) {
  const { format } = useMoney();
  return <div className="cc-entries">
    <MoreRows items={rows} render={row => {
      const item = transaction(row);
      return <div className="cc-entry" key={row.txnId}>
        <TransactionIcon row={row} />
        <div>{row.merchant || row.description}<div className="cc-meta">{row.date} · {row.subType || row.category}</div></div>
        <div>{format(item.spend)}<div className="cc-meta">{format(item.cashback)} back · Net {format(item.cashNet)}</div></div>
      </div>;
    }} />
  </div>;
}

function Suggestions({ rows }) {
  const [minimum, setMinimum] = useState("3");
  const { percent } = useMoney();
  const suggestions = cardSuggestions(rows, Number(minimum));
  return <Panel icon="reward" title="Which card to use">
    <div className="cc-guide-header">
      <p>Based on your highest recorded cashback rates for this period. Offers and limits may change.</p>
      <div>
        <div className="cc-meta">Purchases per card</div>
        <Segments label="Purchases per card" options={{1:"Any",3:"3+",5:"5+",10:"10+"}} value={minimum} change={setMinimum} />
      </div>
    </div>
    {!suggestions.length && <p>No matches. Each spending type needs at least two qualifying cards and some cashback. Try a lower minimum or a longer period.</p>}
    <div className="cc-guide">
      <MoreRows key={minimum} items={suggestions} size={4} render={({name, leaders, compared}) =>
        <div className="cc-pick" key={name}>
          <TransactionIcon row={{ subType:name, category:"" }} />
          <div>
            <div>Use <strong>{leaders.map(g => g.name).join(" or ")}</strong> for <strong>{name}</strong></div>
            <div className="cc-meta">
              {leaders.length > 1 ? "Tied highest rate" : <Count value={leaders[0].count} />} · {compared} cards compared
            </div>
          </div>
          <div className="cc-yield"><b>{percent(leaders[0].cashback, leaders[0].spend)}</b>cashback</div>
        </div>} />
    </div>
  </Panel>;
}

function BestRates({ rows }) {
  const [category, setCategory] = useState("");
  const [subtype, setSubtype] = useState("");
  const [minimum, setMinimum] = useState("1");
  const { format, percent } = useMoney();
  const groups = categoryRates(rows, "category", 1);
  const selected = groups.find(g => g.name === category) ||
    groups.find(g => g.sources.length > 1 && g.sources[0].cashback) || groups[0];
  const matches = rows.filter(row => row.category === selected?.name);
  const children = categoryRates(matches, "subType", 1);
  const detail = children.find(g => g.name === subtype);
  const sources = (detail || selected)?.sources.filter(g => g.count >= Number(minimum)) || [];
  const [best] = sources;
  const leaders = sources.filter(g => rateOf(g) === rateOf(best));
  const label = detail?.name || selected?.name;
  return <Panel icon="reward" title="Cashback comparison">
    {!selected ? <p>No recorded card spend for this period.</p> : <>
      <div className="cc-controls">
        <Picker label="Category" value={selected.name} change={name => { setCategory(name); setSubtype(""); }}
          options={Object.fromEntries(groups.map(g => [g.name,g.name]))} />
        <Picker label="Subcategory" value={detail?.name || ""} change={setSubtype}
          options={{"":"All", ...Object.fromEntries(children.map(g => [g.name,g.name]))}} />
      </div>
      <div className="cc-minimum">
        <span>Minimum transactions per card</span>
        <Segments label="Minimum transactions per card" options={{1:"Any",3:"3+",5:"5+",10:"10+"}} value={minimum} change={setMinimum} />
      </div>
      {!best ? <p>No cards meet this minimum for {label}. Try a lower minimum.</p> : <>
        <div className="cc-result">
          <div>{sources.length === 1 ? "Only qualifying source" : !best.cashback ? "No cashback earned" :
            leaders.length > 1 ? "Joint highest rate" : "Highest cashback rate"} · {label}</div>
          <div className="cc-line">
            <strong>{best.cashback || sources.length === 1 ? leaders.map(g => g.name).join(" / ") : "All qualifying cards"}</strong>
            <b>{percent(best.cashback,best.spend)}</b>
          </div>
          {leaders.length === 1 && <div>{format(best.cashback)} earned on {format(best.spend)} spent · <Count value={best.count} /></div>}
        </div>
        <table className="cc-rates" aria-label={"Recorded cashback rates for " + label}>
          <thead><tr><th>Source</th><th>Spend</th><th>Cashback</th><th>Rate</th></tr></thead>
          <tbody>{sources.map(g => <tr key={g.name}>
            <th scope="row">{g.name}<Count value={g.count} /></th>
            <td>{format(g.spend)}</td><td>{format(g.cashback)}</td><td>{percent(g.cashback,g.spend)}</td>
          </tr>)}</tbody>
        </table>
        <p>Rate = cashback ÷ total spend, including purchases that earned no cashback.</p>
      </>}
    </>}
  </Panel>;
}

const metrics = {spend:"Gross spend",count:"Transactions",cashback:"Cashback",rate:"Cashback rate",cashNet:"Net spend"};

export function Cards({ rows, months, defaultMonth = "", go, cardDetails, initialSource, rememberSource }) {
  const [view, setView] = useState("Wallet");
  const cards = cardDirectory(cardDetails);
  const hasCycles = [...cards.values()].some(card => card.day);
  const today = new Date().toLocaleDateString("sv-SE", {timeZone:"Asia/Kolkata"});
  const { format, percent } = useMoney();
  const [period, setPeriod] = useState(null);
  const [favorite,pin]=useSetting("walletFavorite","");
  const [selected, selectSource] = useState(initialSource || (go?favorite:""));
  function setSelected(source) {selectSource(source);rememberSource?.(source)}
  const [order, setOrder] = useState("spend");
  const month = period === "" || months.includes(period) ? period : defaultMonth;
  const entries = rows.filter(r => !month || monthOf(r) === month);
  const periods = {"":"All time",...Object.fromEntries(months.map(m => [m,monthLabel(m)]))};
  const enabled = go && cards.size > 0;
  const activeView = !enabled || (view === "Statements" && !hasCycles) ? "Wallet" : view;
  const views = enabled && <CardViews view={activeView} change={setView} hasCycles={hasCycles}/>;
  if (activeView !== "Wallet") return <div className="cc">
    {views}
    {activeView === "Statements"
      ? <Statements {...{rows,cards,go,today}}/>
      : <PaymentTypes {...{entries,cards,month,periods,go}} change={setPeriod}/>}
  </div>;
  const sources = rankSources(entries);
  const wallet = month ? rankSources(rows) : sources;
  const choice = wallet.find(g => g.name === selected) || wallet.find(g => g.name !== "—") || wallet[0];
  if (!choice) return <p>No payment activity yet.</p>;
  const active = entries.filter(r => (r.payment || "—") === choice.name);
  const current = { name: choice.name, ...summarize(active) };
  const eligible = sources.filter(g => g.spend && g.name !== "—");
  const top = score => [...eligible].sort((a,b) => score(b) - score(a))[0];
  const frequent = top(g => g.count);
  const earned = top(g => g.cashback);
  const highest = top(rateOf);
  return <div className="cc">
    {views}
    {enabled && <button className="ds-action" onClick={()=>go("Card assistant")}>Which card should I use? <Glyph name="cards"/></button>}
    <div className="cc-controls">
      <Picker label="Payment source" value={current.name} change={setSelected} options={Object.fromEntries(wallet.map(g => [g.name,sourceName(g.name)]))} />
      <Picker label="Period" value={month} change={setPeriod} options={periods} />
    </div>
    <div className="cc-grid">
      <div className="cc-stack">
        {go?<Wallet {...{entries,rows,wallet,current,setSelected,favorite,pin,go,month}}><CardFace card={current} detail={cards.get(current.name.trim().toLowerCase())} today={today}/></Wallet>:<CardFace card={current} />}
        <Panel icon="chart" title="Highlights across all sources">
          {[
            ["Most used",frequent,<Count value={frequent?.count} />],
            ["Most cashback",earned?.cashback ? earned : null,format(earned?.cashback || 0)],
            ["Highest rate",highest?.cashback ? highest : null,percent(highest?.cashback,highest?.spend)]
          ].map(([title,g,value],index) => <div className="cc-highlight" key={title}>
            <Glyph name={["cards","reward","chart"][index]} />
            <div className="cc-meta">{title}</div>
            <div className="cc-line"><strong>{g?.name || "—"}</strong><b>{g ? value : "—"}</b></div>
          </div>)}
        </Panel>
      </div>
      <Activity key={JSON.stringify([month,current.name])} rows={active} />
    </div>
    <div className="cc-divider">All payment sources <span>{month ? monthLabel(month) : "All time"}</span></div>
    <Suggestions rows={entries} />
    <div className="cc-grid">
      <BestRates key={month} rows={entries} />
      <Panel icon="cards" title="Source rankings">
        <Picker label="Rank by" value={order} change={setOrder} options={metrics} />
        <MoreRows key={order + month} items={rankSources(entries,order)} render={(g, index) =>
          <button key={g.name} className="cc-source" aria-pressed={current.name === g.name} onClick={event => {
            setSelected(g.name);
            event.currentTarget.closest(".cc").querySelector("select").focus();
          }}>
            <span className="cc-rank">{index + 1}</span>
            <span className="cc-line"><strong>{sourceName(g.name)}</strong>
              <b>{order === "rate" ? percent(g.cashback,g.spend) : order === "count" ? <Count value={g.count} /> : format(g[order])}</b>
            </span>
            <span className="cc-meta cc-facts">
              {order !== "count" && <Count value={g.count} />}
              {order !== "cashback" && <span>{format(g.cashback)} back</span>}
              {order !== "rate" && <span>{percent(g.cashback,g.spend)} rate</span>}
            </span>
          </button>} />
      </Panel>
    </div>
  </div>;
}
