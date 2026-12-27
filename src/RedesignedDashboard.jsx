import Transactions from "./Transactions.jsx";
import SpendingInsights from "./SpendingInsights.jsx";
import { useReminders } from "./useReminders.js";
import { digest } from "./reminders.js";
import Pivot from "./Pivot.jsx";
import PreviewList from "./PreviewList.jsx";
import TransactionIcon from "./TransactionIcon.jsx";
import { useMemo, useState } from "react";
import { breakdown, monthOf, spendingOptions, summarize, transaction } from "./analytics.js";
import { monthLabel, shiftMonth } from "./reports.js";
import { useMoney, useSetting } from "./preferences.js";
import { Analytics, Cards } from "./Reports.jsx";
import { More } from "./More.jsx";

const palette = ["#6558ee", "#ef8f45", "#2aa989", "#e46786", "#5595e8", "#9c70d6"];

function Icon({ name }) {
  const paths = {
    wallet: "M20 8H5a2 2 0 0 1-.5-3.94L17 2v6M3 6v12a3 3 0 0 0 3 3h14V8M21 12h-5a2.5 2.5 0 0 0 0 5h5zM16 14.5h.2",
    receipt: "M5 21V3l3 2 4-2 4 2 3-2v18l-3-2-4 2-4-2zM9 9h6m-6 4 2 2 4-4",
    reward: "M12 2c1 6 4 9 10 10-6 1-9 4-10 10-1-6-4-9-10-10 6-1 9-4 10-10ZM19 2v5m-2.5-2.5h5M5 17v4m-2-2h4",
    refund: "M3 10a9 9 0 1 1 1 7M3 4v6h6M15 9h-5m5 3h-5m0-3c5 0 5 5 0 5l4 4",
    filter: "M4 5h16M7 12h10M10 19h4",
    search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6",
    close: "m6 6 12 12M18 6 6 18",
    arrow: "M5 12h14m-6-6 6 6-6 6",
    calendar: "M4 5h16v16H4zM8 3v4m8-4v4M4 10h16",
    refresh: "M20 9a8 8 0 1 0 0 6M20 4v5h-5",
    info: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM10.5 11H12v5m-1.5 0h3M12 7.5v.2",
    down: "m6 9 6 6 6-6",
    layers: "m3 7 9-5 9 5-9 5zM3 12l9 5 9-5M3 17l9 5 9-5",
    chart: "M3 20h18M6 16V9m6 7V4m6 12v-5",
    pie: "M10 3a9 9 0 1 0 11 11H10zM14 2v8h8a9 9 0 0 0-8-8Z",
    overview: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
    analytics: "M4 20V10h3v10zM11 20V4h3v16zM18 20V8h3v12z",
    insights: "M9 18h6M10 22h4M9 15c0-2-4-3-4-7a7 7 0 0 1 14 0c0 4-4 5-4 7M12 15v-5m-2-2 2 2 2-2",
    cards: "M2 5h20v14H2zM2 10h20M6 15h4",
    more: "M5 12h.5m6.5 0h.5m6.5 0h.5",
    transactions: "M4 6h16l-4-4M20 18H4l4 4M4 12h16",
    check: "m5 12 4 4L19 6",
  };
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name] || paths.arrow} /></svg>;
}

function SummaryCard({ icon, title, amount, children }) {
  return <div className={`redesign-kpi kpi-${icon}`}>
    <span><Icon name={icon} />{title}</span>
    <strong>{amount}</strong>
    <small>{children}</small>
  </div>;
}

function Select({ label, value, onChange, options }) {
  return <label className="redesign-select"><span>{label}</span><select aria-label={label} value={value} onChange={e => onChange(e.target.value)}>
    {value && !options.some(([key]) => key === value) && <option value={value} disabled>{value} · No matches</option>}
    {options.map(([key, name]) => <option key={key} value={key}>{name}</option>)}
  </select></label>;
}

function dateLabel(date, full = false) {
  return new Date(date).toLocaleDateString("en-IN", { timeZone: "UTC", day: full ? "numeric" : undefined, month: full ? "short" : "long", year: "numeric" });
}

export default function RedesignedDashboard({ rows, loading, error, savedAt, onRefresh, settings }) {
  const reminders = useReminders(rows, settings.hidden, settings.autoHide);
  const { format: money, percent: rate } = useMoney();
  const [view, setView] = useState("Overview");
  const [recapYear, setRecapYear] = useState("");
  function navigate(item) {
    setRecapYear("");
    setView(item);
  }
  const [trendMetric, setTrendMetric] = useState("spend");
  const [latestMonth, saveLatestMonth, monthFailed] = useSetting("latestMonth", false);
  const [monthOverride, setMonth] = useState(null);
  const [category, setCategory] = useState("");
  const [subType, setSubType] = useState("");
  const [merchant, setMerchant] = useState("");
  const [payment, setPayment] = useState("");
  const [pivotSearch, setQuery] = useState("");
  const query = view === "More" ? pivotSearch : "";
  const [selected, setSelected] = useState(null);

  const months = useMemo(() => [...new Set(rows.map(monthOf))], [rows]);
  const defaultMonth = latestMonth ? months[0] ?? "" : "";
  const month = monthOverride === "" || months.includes(monthOverride) ? monthOverride : defaultMonth;
  function changeLatestMonth(enabled) {
    saveLatestMonth(enabled);
    setMonth(null);
  }
  const options = useMemo(() =>
    spendingOptions(rows, {month, category, subType, merchant, payment}, view === "Overview"),
  [rows, view, month, category, subType, merchant, payment]);
  const matchingRows = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return rows.filter(row => {
      const haystack = [row.description, row.notes, row.merchant, row.subType, row.category, row.payment].join(" ").toLowerCase();
      return (!category || (row.category || "Unspecified") === category) &&
        (!subType || (row.subType || "Unspecified") === subType) &&
        (!merchant || (row.merchant || "Unspecified") === merchant) &&
        (!payment || (row.payment || "Unspecified") === payment) &&
        (!needle || haystack.includes(needle));
    });
  }, [rows, category, subType, merchant, payment, query]);
  const filteredRows = month ? matchingRows.filter(row => monthOf(row) === month) : matchingRows;
  const totals = summarize(filteredRows);
  const categoryGroups = breakdown(filteredRows, "category");
  const subTypeGroups = breakdown(filteredRows, "subType");
  const sources = breakdown(filteredRows, "payment");
  const rewards = sources.filter(group => group.cashback > 0).sort((a,b) => b.cashback - a.cashback);
  const chartEnd = month || months[0];
  const monthly = chartEnd ? Array.from({length:6}, (_, i) => shiftMonth(chartEnd, -i))
    .filter(key => key >= months.at(-1))
    .map(key => ({month:key, ...summarize(matchingRows.filter(row => monthOf(row) === key))})) : [];
  const values = monthly.map(item => item[trendMetric]);
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  const scale = 100 / (high - low || 1);
  const latest = rows[0];
  const hasListFilter = Boolean(month || category || subType || merchant || payment || query.trim());
  const recentStart = latest ? new Date(Date.parse(`${latest.date}T00:00:00Z`) - 29 * 86400000).toISOString().slice(0, 10) : "";
  const transactionRows = hasListFilter ? filteredRows : filteredRows.filter(row => row.date >= recentStart);
  const filterKey = JSON.stringify([month, category, subType, merchant, payment, query]);
  const clear = () => { setMonth(""); setCategory(""); setSubType(""); setMerchant(""); setPayment(""); setQuery(""); };

  const filters = <section className="redesign-filters">
        <div className="filter-title"><Icon name="filter" /><div><b>Explore your spending</b></div>{(month || category || subType || merchant || payment || query) && <button onClick={clear}>Clear all</button>}</div>
        <div className="filter-grid">
          <Select label="Period" value={month} onChange={setMonth} options={[["", "All time"], ...options.month.map(item => [item, monthLabel(item)])]} />
          <Select label="Category" value={category} onChange={value => { setCategory(value); if (view !== "Overview") setSubType(""); }} options={[["", "All categories"], ...options.category.map(item => [item, item])]} />
          <Select label="Subcategory" value={subType} onChange={setSubType} options={[["", "All"], ...options.subType.map(item => [item, item])]} />
          <Select label="Payment source" value={payment} onChange={setPayment} options={[["", "All sources"], ...options.payment.map(item => [item, item])]} />
          <Select label="Merchant" value={merchant} onChange={setMerchant} options={[["", "All merchants"], ...options.merchant.map(item => [item, item])]} />
          {view === "More" && <label className="redesign-search"><Icon name="search" /><input aria-label="Search transactions" placeholder="Search transactions, notes or merchants" value={query} onChange={e => setQuery(e.target.value)} /></label>}
        </div>
      </section>;

  return <div className="redesign-shell">
    <header className="redesign-header"><div className="redesign-wrap">
      <div className="redesign-brand"><img src="./mark.svg" alt="" width="34" /><span>GhanChi</span></div>
      <nav className="redesign-header-nav" aria-label="Dashboard sections">{["Overview", "Analytics", "Cards", "Transactions", "Insights", "More"].map(item => <button key={item} aria-current={view === item ? "page" : undefined} className={view === item ? "active" : ""} onClick={() => navigate(item)}><Icon name={item.toLowerCase()} /><span>{item}</span></button>)}</nav>
      <div className="redesign-actions"><div className="redesign-refresh-control"><button className="redesign-icon-button" disabled={loading} onClick={onRefresh} aria-label="Refresh data"><Icon name="refresh" /></button><button className="redesign-info-button" popoverTarget="redesign-refresh-note" aria-label="About cached data"><Icon name="info" /></button></div><div id="redesign-refresh-note" className="redesign-refresh-note" popover="auto">Cached data. Refresh for the latest expenses.{savedAt && <div>Last refreshed {new Date(savedAt).toLocaleString("en-IN")}</div>}</div></div>
    </div></header>
    <main className="redesign-wrap redesign-main">
      {!!reminders.alerts.length && <section className="redesign-card reminder-banner" role="status">
        <strong>Spending reminders</strong>
        {reminders.alerts.map(rule => <p key={rule.id}>{digest(rows, rule, new Date(), settings.hidden)}</p>)}
        <button onClick={reminders.dismiss}>Dismiss</button>
      </section>}
      {loading && <div role="status" className="refresh-status">Refreshing expenses…</div>}
      {error && <div role="alert" className="refresh-status">Refresh failed. Showing saved expenses.<button onClick={onRefresh}>Retry</button></div>}
      <h1>{view === "Overview" ? "Expense overview" : view}</h1>
      {view !== "Overview" ? <section className="redesign-card redesign-section-panel">
        {view === "Analytics" && (rows.length ?
          <Analytics rows={matchingRows} months={months} period={month} chooseMonth={setMonth}
            filters={[category,subType,merchant,payment].filter(Boolean)} clear={clear}
            first={rows.at(-1).date} last={latest.date} /> : <p>No expenses yet.</p>)}
        {view === "Cards" && <Cards rows={rows} months={months} defaultMonth={defaultMonth} />}
        {view === "Transactions" && <Transactions rows={rows} defaultMonth={defaultMonth} />}
        {view === "Insights" && <SpendingInsights rows={rows} months={months} />}
        {view === "More" && <More advanced={<>{filters}<Pivot rows={filteredRows} /></>} recapYear={recapYear} rows={rows} asOf={latest?.date} settings={{...settings, onRefresh, savedAt, loading,
          reminders, latestMonth, changeLatestMonth, failed: settings.failed || monthFailed}} />}
      </section> : <>
      {filters}
      <div className="redesign-kpis" role="group" aria-label="Spending summary">
        <SummaryCard icon="wallet" title="Gross spend" amount={money(totals.spend)}>
          {totals.count} transactions
        </SummaryCard>
        <SummaryCard icon="receipt" title="Net spend" amount={money(totals.cashNet)}>
          After cashback and refunds
        </SummaryCard>
        <SummaryCard icon="reward" title="Cashback" amount={money(totals.cashback)}>
          {rate(totals.cashback, totals.spend)} effective rate
        </SummaryCard>
        <SummaryCard icon="refund" title="Refunds" amount={money(totals.refunds)}>
          {totals.refunds ? "Returned to you" : "No refunds recorded"}
        </SummaryCard>
      </div>
      <div className="redesign-grid redesign-grid-main">
        <section className="redesign-card redesign-trend">
          <div className="redesign-card-heading">
            <h2 className="card-title"><Icon name="chart" />Monthly spending</h2>
            <Select label="Metric" value={trendMetric} onChange={setTrendMetric} options={[["spend","Gross"],["cashNet","Net"],["cashback","Cashback"]]} />
          </div>
          <div className="redesign-bars" key={filterKey} tabIndex={0} role="region" aria-label="Monthly totals, newest first">
            {monthly.map(({month, count}, index) => {
              const value = values[index];
              return <div className="redesign-bar" key={month}>
                <b>{count ? money(value) : "—"}</b>
                <div className="bar-track">
                  <i style={{bottom: (Math.min(0, value) - low) * scale + "%", height: Math.abs(value) * scale + "%"}} />
                </div>
                <span>{monthLabel(month)}</span>
              </div>;
            })}
            {!monthly.length && <p>No matching transactions.</p>}
          </div>
          {chartEnd && <div className="trend-footer">
            <span>{monthLabel(monthly.at(-1).month)}{monthly.length > 1 && " – " + monthLabel(chartEnd)}</span>
            <button onClick={() => {
              setRecapYear(chartEnd.slice(0,4));
              setView("More");
              window.scrollTo(0,0);
            }}><Icon name="calendar" />Year recap<Icon name="arrow" /></button>
          </div>}
        </section>
        <TopCategories groups={categoryGroups} total={totals.spend} />
      </div>
      <div className="redesign-grid redesign-grid-breakdown" key={filterKey}>
        <BreakdownCard icon="overview" title="Category" groups={categoryGroups} total={totals.spend} />
        <BreakdownCard icon="cards" title="Payment Source" groups={sources} total={totals.spend} />
        <BreakdownCard icon="layers" title="Sub Category" groups={subTypeGroups} total={totals.spend} />
        <BreakdownCard icon="reward" title="Cashbacks by Payment Source" groups={rewards} total={totals.cashback} metric="cashback" />
      </div>
      <section className="redesign-card redesign-transactions">
        <div className="redesign-card-heading">
          <h2 className="card-title"><Icon name="receipt" />Transactions <small>{transactionRows.length}</small></h2>
          <span>{hasListFilter ? "Matching history" : "Latest 30 days"}</span>
        </div>
        <div className="redesign-transaction-list">
          <PreviewList key={filterKey} items={transactionRows} size={10}>{row => {
            const item = transaction(row);
            const open = selected === row;
            return <div key={row.txnId}>
              <button className="redesign-transaction" aria-expanded={open} onClick={() => setSelected(open ? null : row)}>
                <span className="transaction-date">{dateLabel(row.date, true)}</span>
                <TransactionIcon row={row} />
                <span className="transaction-main">
                  <b>{row.merchant || row.description}</b>
                  <small>{row.merchant && row.description !== row.merchant ? row.description + " · " : ""}{row.subType || row.category} · {row.payment}</small>
                </span>
                <span className="transaction-value">
                  <b>{money(item.spend)}</b>
                  <small className={item.cashback ? "positive" : ""}>{money(item.cashback)} ({rate(item.cashback, item.spend)}) · Net {money(item.cashNet)}</small>
                </span>
                <span className="txn-toggle"><Icon name="down" /></span>
              </button>
              {open && <div className="redesign-detail-grid">
                <span>Category<b>{row.category}</b></span>
                <span>Subcategory<b>{row.subType || "Unspecified"}</b></span>
                <span>Payment<b>{row.payment}</b></span>
                <span>Notes<b>{row.notes || "—"}</b></span>
                <span>Gross spend<b>{money(item.spend)}</b></span>
                <span>Cashback<b>{money(item.cashback)} ({rate(item.cashback, item.spend)})</b></span>
                <span>Refund<b>{money(item.refunds)}</b></span>
                <span>Net spend<b>{money(item.cashNet)}</b></span>
              </div>}
            </div>;
          }}</PreviewList>
        </div>
        {!transactionRows.length && <p className="redesign-empty">No transactions match these filters.</p>}
      </section>
      </>}
    </main>
  </div>;
}

function TopCategories({ groups, total }) {
  const { percent } = useMoney();
  const slices = groups.slice(0, 5);
  if (groups.length > 5) slices.push({ name: "Remaining categories", spend: groups.slice(5).reduce((n,g) => n + g.spend, 0) });
  return <section className="redesign-card top-categories">
    <h2 className="card-title"><Icon name="pie" />Top Categories</h2>
    {total ? <>
      <div className="share-strip" aria-hidden="true">
        {slices.map((group, i) => <i key={i} style={{flex:group.spend, background:palette[i]}} />)}
      </div>
      {slices.map((group, i) => <div key={i} className="share-label">
        <i style={{background:palette[i]}} />{group.name}<b>{percent(group.spend, total)}</b>
      </div>)}
    </> : <p className="redesign-empty">No spending for these filters.</p>}
  </section>;
}

function BreakdownCard({ icon, title, groups, total, metric = "spend" }) {
  const [expanded, setExpanded] = useState(false);
  const { format, percent } = useMoney();
  return <section className="redesign-card redesign-breakdown">
    <h2 className="card-title"><Icon name={icon} />{title}</h2>
    {(expanded ? groups : groups.slice(0, 5)).map((group, index) =>
      <div className="redesign-breakdown-row" key={group.name}>
        <div><b>{group.name === "—" ? "Unspecified" : group.name}</b>
          {metric !== "cashback" && <small>{format(group.spend)} · {percent(group.spend, total)}</small>}</div>
        {metric === "cashback" && <dl className="source-rewards">
          <div><dt>Total spend</dt><dd>{format(group.spend)}</dd></div>
          <div><dt>Cashback</dt><dd>{format(group.cashback)}</dd></div>
          <div><dt>Cashback rate</dt><dd>{percent(group.cashback, group.spend)}</dd></div>
          <div><dt>Share of total cashback</dt><dd>{percent(group.cashback, total)}</dd></div>
        </dl>}
        <i><i style={{ width: (total ? group[metric] / total * 100 : 0) + "%", background: palette[index % palette.length] }} /></i>
      </div>)}
    {!groups.length && <p className="redesign-empty">{metric === "cashback" ? "No cashback earned." : "No matching expenses."}</p>}
    {groups.length > 5 && <button className="expand-card" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      {expanded ? "Show less" : "Show more"} <Icon name="down" />
    </button>}
  </section>;
}
