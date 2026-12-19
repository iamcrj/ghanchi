import { useEffect, useState } from "react";
import { Breakdown, Trends } from "./Insights.jsx";
import { Analytics, Cards } from "./Reports.jsx";
import { More } from "./More.jsx";
import { Privacy, useMoney, useSetting } from "./preferences";
import { csv } from "./reports";
import { summarize, transaction } from "./analytics.js";
import wallet from "./wallet.svg";
import { apiUrl, loadExpenses } from "./expenses";

const icons = {
  Overview: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  Analytics: "M4 20V10h3v10zM11 20V4h3v16zM18 20V8h3v12z",
  Cards: "M2 5h20v14H2zM2 10h20M6 15h4",
  Expenses: "M5 3h14v18l-4-2-3 2-3-2-4 2zM9 8h6m-6 5h4",
  More: "M5 12h.5m6.5 0h.5m6.5 0h.5",
  eye: "M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  hidden: "M3 3l18 18M2 12q3-5 5-5m4-2q6-1 11 7l-2 3M2 12q6 10 14 6",
  sort: "M3 6h18M3 12h12M3 18h6",
  info: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v5m0-9v.2",
  refresh: "M20 9a8 8 0 1 0 0 6M20 4v5h-5",
  calendar: "M4 5h16v16H4zM8 3v4m8-4v4M4 10h16",
  down: "m6 9 6 6 6-6",
  search: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6",
  filter: "M3 7h5m4 0h9M3 17h10m4 0h4M8 5h4v4H8zM13 15h4v4h-4z",
  Groceries: "M2 4h3l3 12h11l3-9H6M9 20h1m7 0h1",
  Dining: "M4 3v6q3 4 6 0V3M7 3v18M19 21V3q-5 3-5 11h5",
  Transport: "M3 18v-6l3-7h12l3 7v6H3Zm1-7h16M6 14h1m10 0h1M5 18v2m14-2v2",
  Shopping: "M5 8h14l2 13H3zM9 10V6a3 3 0 0 1 6 0v4",
  Bills: "M5 3h14v18l-4-2-3 2-3-2-4 2zM9 8h6m-6 5h4",
  Other: "M3 3h9l9 9-9 9-9-9zM8 8h.1",
};
const colors = new Map(Object.entries({
  Groceries: "#6255eb", Electricity: "#28ac92", Shopping: "#ffab41",
  Food: "#f47787", Travel: "#569af7", Rent: "#7952ab", Subscriptions: "#bc668d",
  Entertainment: "#4e8391", Petrol: "#b98047", Medical: "#b84257",
  Gas: "#7a963d", Maintenance: "#405ca8", Misc: "#84849a",
  Bills: "#28ac92", Dining: "#f47787", Transport: "#569af7",
}));
function color(name) {
  return colors.get(name) || "#84849a";
}
function Icon({ name }) {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={Object.hasOwn(icons, name) ? icons[name] : icons.Other} />
  </svg>;
}
function Picker({ label, icon, value, onChange, options }) {
  return <label className="control">
    <Icon name={icon} />
    <select aria-label={label} value={value} onChange={e => onChange(e.target.value)}>
      {options.map(([key, text]) => <option key={key} value={key}>{text}</option>)}
    </select>
    <Icon name="down" />
  </label>;
}

function dateLabel(date, day = true) {
  return new Date(date).toLocaleDateString("en-IN", {
    timeZone: "UTC", day: day ? "numeric" : undefined, month: day ? "short" : "long", year: "numeric",
  });
}

const pages = ["Overview","Analytics","Cards","Expenses","More"];
const currentPage = () => pages.find(name => name.toLowerCase() === location.hash.slice(1)) ?? "Overview";

function download(items) {
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv(items)], {type:"text/csv;charset=utf-8"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = "ghanchi-expenses.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function App() {
  const [hidden, save] = useSetting("privacy", false);
  return <Privacy.Provider value={hidden}><Dashboard toggleHidden={() => save(!hidden)} /></Privacy.Provider>;
}

function Dashboard({toggleHidden}) {
  const { hidden, format, percent } = useMoney();
  const [dark, saveDark] = useSetting("dark", false);
  const [page, setPage] = useState(currentPage);
  const [savedAt, setSavedAt] = useState(null);
  const [install, setInstall] = useState(null);
  const [range,setRange] = useState(["",""]);
  const [merchant,setMerchant] = useState("");
  useEffect(() => {
    function navigate() { setPage(currentPage()); window.scrollTo(0,0); }
    function prompt(event) { event.preventDefault(); setInstall(event); }
    window.addEventListener("hashchange", navigate);
    window.addEventListener("beforeinstallprompt", prompt);
    return () => {
      window.removeEventListener("hashchange", navigate);
      window.removeEventListener("beforeinstallprompt", prompt);
    };
  }, []);
  useEffect(() => { document.documentElement.classList.toggle("dark", dark); },[dark]);
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const [request, setRequest] = useState(0);
  const [month, setMonth] = useState("");
  const [category, setCategory] = useState("");
  const [payment, setPayment] = useState("");
  const [reward, setReward] = useState("all");
  const [sort, setSort] = useState("date");
  const [limit, setLimit] = useState(25);
  const [query, setQuery] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    loadExpenses(controller.signal, { forceRefresh: request > 0 }).then(data => {
      if (!controller.signal.aborted) {
        setRows(data.rows);
        setSavedAt(data.savedAt);
      }
    }).catch(err => {
      if (!controller.signal.aborted) setError(err instanceof SyntaxError ? "Expected JSON from Apps Script." : err.message);
    });
    return () => controller.abort();
  }, [request]);

  function refresh() {
    setRows(null);
    setError("");
    setRequest(request + 1);
  }

  const months = [...new Set(rows?.map(row => row.date.slice(0, 7)))];
  const period = months.includes(month) ? month : "";
  const custom = month === "custom";
  const expenses = rows?.filter(row => custom ? row.date >= range[0] && row.date <= range[1] : row.date.startsWith(period)) ?? [];
  const { spend: total, cashback, net } = summarize(expenses);
  const categories = [...new Set(expenses.map(row => row.category))].sort();
  const payments = [...new Set(expenses.map(row => row.payment))].sort();
  const selected = categories.includes(category) ? category : "";
  const source = payments.includes(payment) ? payment : "";
  const search = query.trim().toLowerCase();
  const matches = expenses.filter(row => (!selected || row.category === selected) &&
    (!merchant || row.description === merchant) && (!source || row.payment === source) &&
    [row.description, row.category, row.payment].join(" ").toLowerCase().includes(search)).map(transaction);
  const earned = matches.filter(item => item.cashback > 0).length;
  const visible = matches.filter(item => reward === "all" || (reward === "earned" ? item.cashback > 0 : item.cashback <= 0));
  if (sort !== "date") visible.sort((a, b) => (b[sort] ?? -Infinity) - (a[sort] ?? -Infinity));
  const filtered = summarize(visible.map(item => item.row));

  function resetFilters() {
    setMerchant("");
    setCategory("");
    setPayment("");
    setQuery("");
    setReward("all");
    setLimit(25);
  }

  function chooseMonth(value) {
    if (value === "custom") setRange([rows.at(-1).date,rows[0].date]);
    setMonth(value);
    resetFilters();
  }

  function drill(field, name, card) {
    resetFilters();
    if (field === "category") setCategory(name);
    if (field === "payment") setPayment(name);
    if (field === "description") setMerchant(name);
    if (card) setPayment(card);
    location.assign("#expenses");
  }

  function openDay(date) {
    resetFilters();
    setMonth("custom");
    setRange([date,date]);
    location.assign("#expenses");
  }

  const report = {
    rows, expenses, months, period, chooseMonth, drill, openDay, range: custom ? range : null,
    asOf: rows?.[0]?.date, month: period || expenses[0]?.date.slice(0,7) || months[0],
  };
  return <>
    <header><div className="wrap">
      <div className="brand"><img src="./mark.svg" alt="" width="36" />GhanChi</div>
      <nav aria-label="Main">{pages.map(name =>
        <a key={name} href={"#"+name.toLowerCase()} aria-current={page === name ? "page" : undefined}>
          <Icon name={name}/>{name}
        </a>)}</nav>
      <button aria-label={hidden ? "Show amounts" : "Hide amounts"} onClick={toggleHidden}>
        <Icon name={hidden ? "hidden" : "eye"}/>
      </button>
      {apiUrl && <div className="refresh-control" role="group" aria-label="Expense updates">
        <button onClick={refresh} disabled={!rows && !error} aria-label="Refresh expenses" aria-describedby="refresh-note">
          <Icon name="refresh" />
        </button>
        <button popoverTarget="refresh-note" aria-label="About expense updates">
          <Icon name="info" />
        </button>
        <div id="refresh-note" className="refresh-note" popover="auto">
          Cached data. Refresh for the latest expenses.
          {savedAt && <div>Last refreshed {new Date(savedAt).toLocaleString("en-IN")}</div>}
        </div>
      </div>}
    </div></header>
    <main className="wrap">
      <div className="heading">
        <h1>{page === "Overview" ? "Expense overview" : page === "Cards" ? "Card performance" : page}</h1>
        {page !== "More" && !!months.length &&
        <Picker label="Period" icon="calendar" value={custom ? "custom" : period} onChange={chooseMonth}
          options={[[ "", "All time" ],["custom","Date range"], ...months.map(m => [m, dateLabel(m + "-01", false)])]} />}
      </div>
      {!apiUrl && <p className="source">Sample data</p>}
      {rows?.length > 0 && custom && page !== "More" && <div className="range">
        {["From","To"].map((label,i) => <label key={label}>{label}
          <input type="date" min={rows.at(-1).date} max={rows[0].date} value={range[i]}
            onChange={e => {
              const v = e.target.value;
              if (!v) return;
              setRange(i ? [range[0] > v ? v : range[0],v] : [v,range[1] < v ? v : range[1]]);
              resetFilters();
            }}/>
        </label>)}
        <button onClick={() => chooseMonth("")}>All time</button>
      </div>}
      {error ? <section role="alert">{error} <button onClick={refresh}>Retry</button></section> :
        !rows ? <p role="status">Loading expenses…</p> :
        page === "More" ? <More {...report} dark={dark} toggleDark={() => saveDark(!dark)}
          hidden={hidden} toggleHidden={toggleHidden} install={install} setInstall={setInstall}/> :
        !expenses.length ? <section>No expenses recorded for these dates.</section> :
        page === "Analytics" ? <Analytics {...report}/> :
        page === "Cards" ? <Cards {...report}/> : <>
        {page === "Overview" && <>
        <div className="summary">
          <section className="total">
            <div className="hero">
              <div><h2>Total expenses</h2>
                <strong>{format(total)}</strong>
                <span>{expenses.length} {expenses.length === 1 ? "transaction" : "transactions"}</span>
              </div>
              <img src={wallet} alt="" />
            </div>
            <dl>
              <div><dt>Cashback</dt><dd>{format(cashback)}</dd></div>
              <div><dt>Cashback rate</dt><dd>{percent(cashback, total)}</dd></div>
              <div><dt>Net spend</dt><dd>{format(net)}</dd></div>
              <div><dt>Avg. expense</dt><dd>{expenses.length ? format(total / expenses.length) : "—"}</dd></div>
            </dl>
          </section>
          <Breakdown expenses={expenses} total={total} color={color} drill={drill} />
        </div>
        <Trends rows={rows} period={period} chooseMonth={chooseMonth} />
        </>}
        <section className="list" id="expenses" tabIndex={-1}>
          <div className="tools">
            <h2>Expenses <small>{visible.length}</small></h2>
            <label className="control search"><Icon name="search" />
              <input type="search" aria-label="Search expenses" placeholder="Search expenses" value={query} onChange={e => { setQuery(e.target.value); setLimit(25); }} />
            </label>
            <Picker label="Category" icon="filter" value={selected} onChange={value => { setCategory(value); setLimit(25); }}
              options={[["", "All categories"], ...categories.map(name => [name, name])]} />
            <Picker label="Payment" icon="filter" value={source} onChange={value => { setPayment(value); setLimit(25); }}
              options={[["", "All payments"], ...payments.map(name => [name, name === "—" ? "Unspecified" : name])]} />
            <Picker label="Sort expenses" icon="sort" value={sort} onChange={value => { setSort(value); setLimit(25); }}
              options={[["date", "Newest first"], ["spend", "Highest amount"], ["cashback", "Most cashback"],
                ["rate", "Highest cashback %"], ["net", "Highest net spend"]]} />
          </div>
          <div className="reward-filters" role="group" aria-label="Filter by cashback">
            {[["all", "All", matches.length], ["earned", "With cashback", earned],
              ["none", "No cashback", matches.length - earned]].map(([key, label, count]) =>
              <button key={key} aria-pressed={reward === key} onClick={() => { setReward(key); setLimit(25); }}>
                {label} <span>{count}</span>
              </button>)}
            {!hidden && visible.length > 0 && <button className="export" onClick={() => download(visible)}>Export CSV</button>}
          </div>
          {(merchant || selected || source || search || reward !== "all") && <div className="subtotal">
            {merchant && <b>{merchant}</b>}
            <span>Spend <b>{format(filtered.spend)}</b></span>
            <span>Cashback <b>{format(filtered.cashback)} ({percent(filtered.cashback, filtered.spend)})</b></span>
            <span>Net spend <b>{format(filtered.net)}</b></span>
            <button onClick={resetFilters}>Clear filters</button>
          </div>}
          <div className="row labels"><span>Description</span><span>Category</span><span>Date</span><span>Payment</span><span>Amount</span></div>
          {visible.slice(0, limit).map(({ row, spend, cashback, net }, i) => <div className="row" key={i}>
            <b><span className="icon" style={{ "--color": color(row.category) }}><Icon name={row.category} /></span>{row.description}</b>
            <span className="category"><i style={{ background: color(row.category) }} />{row.category}</span>
            <time dateTime={row.date}>{dateLabel(row.date)}</time>
            <span className="payment">{row.payment}</span>
            <b className="amount">{format(spend)}
              <span className={cashback > 0 ? "earned" : ""}>
                {format(cashback)} back ({percent(cashback, spend)})
              </span>
              <span>Net {format(net)}</span>
            </b>
          </div>)}
          {visible.length > limit && <button className="expand" onClick={() => setLimit(limit + 25)}>
            Show more ({visible.length - limit} remaining)
          </button>}
          {!visible.length && <p role="status">No expenses to show.</p>}
        </section>
      </>}
    </main>
  </>;
}
