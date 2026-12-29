import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  Columns2, Calculator, CreditCard, CalendarRange, Zap,
  LayoutDashboard,
  WalletCards,
  ArrowLeftRight,
  Lightbulb,
  Ellipsis,
  ChartNoAxesCombined,
  CalendarClock,
  CalendarDays,
  Table2,
  Settings as Gear,
  PanelLeft,
  ChevronRight,
  ChevronLeft,
  Settings2,
  Search,
  Eye,
  EyeOff,
  RotateCw,
  Info,
  ArrowUp,
  Check,
  SlidersHorizontal,
} from "lucide-react";
import { MotionConfig, motion } from "motion/react";
import { useSetting } from "../preferences";
import { monthOf, spendingOptions } from "../analytics";
import { monthLabel } from "../reports";
import { dimensions } from "../explorer";
import { useReminders } from "../useReminders";
import { digest } from "../reminders";
import { Modern } from "./context";
import { empty, subset, keys } from "./data";
import { Sheet, Choice } from "./Controls";
import Home from "./Home";
import "@fontsource-variable/inter";

import "./discovery.css";
const Calendar = lazy(()=>import("./Calendar.jsx"));
const Planner = lazy(()=>import("./Planner.jsx"));
const Compare = lazy(() => import("./Compare.jsx"));
const Cards = lazy(() => import("../Cards.jsx").then((m) => ({ default: m.Cards })));
const Analytics = lazy(() => import("../Reports.jsx").then((m) => ({ default: m.Analytics })));
const Transactions = lazy(() => import("../Transactions.jsx"));
const Insights = lazy(() => import("../SpendingInsights.jsx"));
const Recurring = lazy(() => import("../Recurring.jsx"));
const Recap = lazy(() => import("../Recap.jsx"));
const Pivot = lazy(() => import("../Pivot.jsx"));
const Settings = lazy(() => import("../Settings.jsx"));
const pages = {
  Overview: LayoutDashboard,
  Transactions: ArrowLeftRight,
  Cards: WalletCards,
  Insights: Lightbulb,
  More: Ellipsis,
  Analytics: ChartNoAxesCombined,
  Calendar: CalendarRange,
  Simulator: Calculator,
  "Card assistant": CreditCard,
  Compare: Columns2,
  Recurring: CalendarClock,
  "Year recap": CalendarDays,
  "Advanced reports": Table2,
  Settings: Gear,
};
const names = Object.keys(pages),
  slug = (name) => name.toLowerCase().replaceAll(" ", "-");
const route = () => names.find((n) => "#/" + slug(n) === location.hash);
const fields = { month: "Period", ...dimensions };

function Finder({ rows, go, close, visited, recent, apply }) {
  const [q, set] = useState("");
  const text = q.trim().toLowerCase();
  const results = names.filter((n) => n.toLowerCase().includes(text)).map((n) => [n, () => go(n)]);
  const [saved] = useSetting("views",[]);
  for(const view of saved) {
    const label=Object.values(view).filter(Boolean).join(" · ");
    if(label.toLowerCase().includes(text)) results.push(["Apply · "+label,()=>apply(view)]);
  }
  if (text) {
    results.push(["Search transactions for “" + q + "”", () => go("Transactions", { query: q, period: "" })]);
    for (const key of ["merchant", "category", "subType", "payment"]) {
      const matches = new Set(rows.map((r) => r[key]).filter((v) => v?.toLowerCase().includes(text)));
      for (const value of [...matches].slice(0, 6)) {
        if(key==="merchant") results.push(["Profile · "+value,()=>go("Insights",{merchant:value})]);
        if(key==="payment") results.push(["Card · "+value,()=>go("Cards",{source:value})]);
        results.push(["Filter overview · "+dimensions[key]+" · "+value,()=>apply({...empty,[key]:value})]);
        results.push([
          dimensions[key] + " · " + value,
          () => go("Transactions", { [key]: [value], period: "" }),
        ]);
      }
    }
  }
  return (
    <Sheet title="Quick search" close={close}>
      <input
        type="search"
        aria-label="Search pages or expenses"
        placeholder="Pages, merchants, categories or expenses"
        value={q}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") results[0]?.[1]();
        }}
      />
      {!text && visited.length > 0 && (
        <div className="gc-tools">
          {recent.map(({name,params,label})=><button className="gc-chip" key={name+label} onClick={()=>go(name,params)}>{label}</button>)}
          {visited.map((n) => (
            <button className="gc-chip" key={n} onClick={() => go(n)}>
              {n}
            </button>
          ))}
        </div>
      )}
      <div className="gc-options">
        {results.map(([name, open]) => (
          <button key={name} onClick={open}>
            {name}
          </button>
        ))}
      </div>
    </Sheet>
  );
}

function FilterPanel({ rows, filters, update, close, comparing }) {
  const [f, set] = useState(comparing ? {...filters,month:""} : filters);
  const opts = spendingOptions(rows, f);
  const count = subset(rows, f).filter((r) => !f.month || monthOf(r) === f.month).length;
  const [saved, save] = useSetting("views", []);
  return (
    <Sheet title="Explore your spending" close={close}>
      <div className="gc-form">
        {comparing && <small>These filters apply to both periods. Saved months are ignored.</small>}
        {saved.map((s, i) => (
          <div className="gc-line" key={i}>
            <button onClick={() => set(comparing ? {...s,month:""} : s)}>{Object.values(s).filter(Boolean).join(" · ")}</button>
            <button aria-label="Remove saved view" onClick={() => save(saved.filter((v) => v !== s))}>
              ×
            </button>
          </div>
        ))}
        {Object.entries(comparing ? dimensions : fields).map(([k, label]) => (
          <Choice
            key={k}
            label={label}
            value={f[k]}
            change={(v) => set({ ...f, [k]: v })}
            options={[["", "All"], ...opts[k].map((v) => [v, k === "month" ? monthLabel(v) : v])]}
          />
        ))}
        <div className="gc-line">
          <button onClick={() => set(empty)}>Clear all</button>
          <button
            disabled={
              !Object.values(f).some(Boolean) || saved.some((v) => JSON.stringify(v) === JSON.stringify(f))
            }
            onClick={() => save([...saved, f])}
          >
            Save view
          </button>
        </div>
        <button
          className="gc-primary"
          onClick={() => {
            update(comparing ? {...f,month:filters.month} : f);
            close();
          }}
        >
          {comparing ? "Apply to comparison" : "Show " + count + " transactions"}
        </button>
      </div>
    </Sheet>
  );
}

function Toolbar({ rows, filters: f, update, open, chipsOnly = false }) {
  const active = keys.filter((k) => f[k]);
  if (chipsOnly)
    return active.length ? (
      <div className="gc-tools current-filters">
        {active.map((k) => (
          <button className="gc-chip" key={k} onClick={() => update({ ...f, [k]: "" })}>
            {f[k]} ×
          </button>
        ))}
        <button onClick={() => update(empty)}>Clear all</button>
      </div>
    ) : null;
  const opts = spendingOptions(rows, f);
  const index = opts.month.indexOf(f.month);
  const older = opts.month[index + 1],
    newer = opts.month[index - 1];
  return (
    <div className="gc-tools">
      <div className="range-jump">
        <button
          disabled={!older}
          title={older ? monthLabel(older) : "No earlier month"}
          aria-label={index < 0 ? "Latest month" : "Previous month"}
          onClick={() => update({ ...f, month: older })}
        >
          <ChevronLeft size={16} />
        </button>
        <Choice
          label="Period"
          compact
          value={f.month}
          change={(month) => update({ ...f, month })}
          options={[["", "All time"], ...opts.month.map((m) => [m, monthLabel(m)])]}
        />
        <button
          disabled={index < 0}
          title={newer ? monthLabel(newer) : "All time"}
          aria-label={newer ? "Next month" : "All time"}
          onClick={() => update({ ...f, month: newer || "" })}
        >
          <ChevronRight size={16} />
        </button>
      </div>
      <button className="gc-chip" onClick={open}>
        <SlidersHorizontal size={16} />
        Filters {active.length || ""}
      </button>
    </div>
  );
}

function Reports({ rows }) {
  const [q, set] = useState("");
  return (
    <>
      <input
        className="gc-search"
        placeholder="Search transactions"
        aria-label="Search transactions"
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      <Pivot
        rows={rows.filter((r) =>
          [r.description, r.notes, r.merchant, r.subType, r.category, r.payment]
            .join(" ")
            .toLowerCase()
            .includes(q.toLowerCase()),
        )}
      />
    </>
  );
}

export default function Dashboard({ rows, cardDetails, loading, error, savedAt, onRefresh, settings, classic }) {
  const [remember, toggle] = useSetting("rememberPage", false);
  const [visited, visit] = useSetting("recentPages", []);
  const [collapsed, collapse] = useSetting("sidebar", false);
  const [compact, density] = useSetting("compact", false);
  const [latestMonth, saveLatestMonth, failed] = useSetting("latestMonth", false);
  const [view, setView] = useState(
    () => route() || (remember && names.includes(visited[0]) ? visited[0] : "Overview"),
  );
  const [panel, show] = useState("");
  const [overrides, set] = useState(null);
  const [palette, changePalette] = useSetting("palette","Forest");
  const [recent, setRecent] = useState([]);
  const [target, setTarget] = useState(null);
  const [undo,setUndo] = useState(null);
  const gesture = useRef(null);
  function rememberItem(name,params,label) {
    setRecent(prev=>[{name,params,label},...prev.filter(x=>x.name!==name||x.label!==label)].slice(0,4));
  }
  const [comparison, rememberComparison] = useState(null);
  const [activity, rememberActivity] = useState(null);
  const [drill, select] = useState({ id: 0 });
  const [offline, offlineSet] = useState(!navigator.onLine);
  const [toast, notify] = useState("");
  const [top, toTop] = useState(false);
  const scroll = useRef({}),
    pull = useRef(null),
    pending = useRef(false);
  const reminders = useReminders(rows, settings.hidden, settings.autoHide);
  const months = [...new Set(rows.map(monthOf))];
  const defaultMonth = latestMonth ? months[0] || "" : "";
  const filters = overrides || { ...empty, month: defaultMonth };
  const matching = subset(rows, filters);
  const items = matching.filter((r) => !filters.month || monthOf(r) === filters.month);
  const latest = rows[0]?.date;
  function updateFilters(next) {
    if (Object.values(filters).some(Boolean) && !Object.values(next).some(Boolean)) {
      setUndo(filters);
      notify("Filters cleared");
    } else setUndo(null);
    set(next);
  }
  function go(name, params) {
    if (name==="Compare" && params?.ranges) {
      rememberComparison({anchor:params.anchor,mode:"custom",metric:"spend",field:"category",ranges:params.ranges});
      set({...empty,month:params.anchor});
    }
    if ((name==="Cards" && params?.source) || (name==="Insights" && params?.merchant)) {
      setTarget({params});
      rememberItem(name,params,params.source||params.merchant);
      scroll.current[name]=0;
    } else setTarget(null);
    show("");
    if (name === "Transactions" && params) {
      rememberActivity(null);
      select((d) => ({ id: d.id + 1, params }));
      scroll.current[name] = 0;
    }
    if (view === name) {
      window.scrollTo(0, 0);
      return;
    }
    scroll.current[view] = window.scrollY;
    history.pushState(null, "", "#/" + slug(name));
    setView(name);
  }
  useEffect(() => {
    const prev = history.scrollRestoration;
    history.scrollRestoration = "manual";
    return () => {
      history.scrollRestoration = prev;
    };
  }, []);
  useLayoutEffect(() => {
    const target = scroll.current[view] || 0;
    window.scrollTo(0, target);
    const observer = new ResizeObserver(() => {
      if (!document.querySelector(".gc-page")?.getClientRects().length) return;
      if (window.scrollY !== target) window.scrollTo(0, target);
      observer.disconnect();
    });
    observer.observe(document.querySelector(".gc-main"));
    document.title = view + " · GhanChi";
    return () => observer.disconnect();
  }, [view]);
  useEffect(() => {
    if (!route()) history.replaceState(null, "", "#/" + slug(view));
    if (visited[0] !== view) visit([view, ...visited.filter((n) => n !== view)].slice(0, 4));
    function back() {
      scroll.current[view] = window.scrollY;
      show("");
      setView(route() || "Overview");
    }
    function key(e) {
      if (
        !document.querySelector("dialog[open]") &&
        (e.metaKey || e.ctrlKey) &&
        e.key.toLowerCase() === "k"
      ) {
        e.preventDefault();
        show("find");
      }
    }
    const network = () => offlineSet(!navigator.onLine),
      pos = () => toTop(window.scrollY > 640);
    const events = { hashchange: back, keydown: key, online: network, offline: network, scroll: pos };
    for (const [k, v] of Object.entries(events)) window.addEventListener(k, v);
    return () => {
      for (const [k, v] of Object.entries(events)) window.removeEventListener(k, v);
    };
  }, [view, visited, visit]);
  useEffect(() => {
    if (loading) pending.current = true;
    else if (pending.current) {
      pending.current = false;
      if (!error) queueMicrotask(() => notify("Expenses refreshed"));
    }
  }, [loading, error]);
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => notify(""), 2300);
      return () => clearTimeout(timer);
    }
  }, [toast]);
  const tools = <Toolbar rows={rows} filters={filters} update={updateFilters} open={() => show("filters")} />;
  const info = {
    ...settings,
    rows,
    onRefresh,
    savedAt,
    loading,
    reminders,
    latestMonth,
    failed: settings.failed || failed,
    changeLatestMonth: (v) => {
      saveLatestMonth(v);
      set(null);
    },
  };
  const close = () => show("");
  function link(name, mobile = false) {
    const Icon = pages[name],
      active = name === view || (mobile && name === "More" && names.indexOf(view) > 4);
    return (
      <button
        key={name}
        title={name}
        aria-label={name}
        aria-current={active ? "page" : undefined}
        onClick={() => go(name)}
      >
        {active && <motion.i layoutId={mobile ? "dock" : "rail"} transition={{ duration: 0.2 }} />}
        <Icon size={19} />
        <span>{mobile && name === "Transactions" ? "Activity" : name}</span>
        {view === "More" && !mobile && <ChevronRight className="more-arrow" size={16} />}
      </button>
    );
  }
  const brand = (
    <div className="redesign-brand">
      <svg width="35" height="35" viewBox="0 0 36 36" aria-hidden="true">
        <path
          fill="currentColor"
          d="M2 17A16 16 0 0 1 29 6L18 17ZM2 20H17L6 31Q2 27 2 20Z M9 32L22 19H34A16 16 0 0 1 9 32Z"
        />
        <circle cx="29" cy="12" r="4" fill="#ffcb70" />
      </svg>
      <span>GhanChi</span>
    </div>
  );
  return (
    <Modern.Provider value={true}>
      <MotionConfig reducedMotion="user">
        <div
          data-palette={palette}
          className={"redesign-shell gc" + (collapsed ? " collapsed" : "") + (compact ? " compact" : "")}
          onTouchStart={(e) => {
            pull.current = e.touches.length===1 && window.scrollY===0 && !panel ? e.touches[0] : null;
            gesture.current = e.touches.length===2 ? {time:e.timeStamp} : null;
          }}
          onTouchMove={()=>{gesture.current=null}}
          onTouchCancel={()=>{gesture.current=null;pull.current=null}}
          onTouchEnd={(e) => {
            if(gesture.current && e.timeStamp-gesture.current.time<400 && !settings.hidden) {
              settings.saveHidden(true);
              notify("Amounts hidden");
            }
            gesture.current=null;
            const a = pull.current,
              b = e.changedTouches[0];
            if (
              a &&
              b.clientY - a.clientY > 110 &&
              Math.abs(b.clientX - a.clientX) < 45 &&
              !loading &&
              !document.querySelector("dialog[open]")
            )
              onRefresh();
            pull.current = null;
          }}
        >
          <aside>
            <div className="rail-brand">
              {brand}
              <button
                aria-label="Toggle sidebar"
                className="collapse-rail"
                onClick={() => collapse(!collapsed)}
              >
                <PanelLeft size={17} />
              </button>
            </div>
            <nav aria-label="Sections">
              <small>Workspace</small>
              {["Overview", "Transactions", "Cards", "Recurring"].map((n) => link(n))}
              <small>Explore</small>
              {["Analytics", "Compare", "Calendar", "Insights", "Simulator", "Year recap", "Advanced reports"].map((n) => link(n))}
              <div className="rail-bottom">{link("Settings")}</div>
            </nav>
            <button className="gc-chip" onClick={classic} title="Previous design">
              <RotateCw size={16} />
              <span>Previous design</span>
            </button>
          </aside>
          <nav className="gc-dock" aria-label="Main navigation">
            {names.slice(0, 5).map((n) => link(n, true))}
            <button className="ds-dock-action" aria-label="Quick actions" onClick={()=>show("quick")}><Zap size={19}/></button>
          </nav>
          <main className="gc-main">
            <div className="gc-head" data-view={view}>
              {brand}
              <h1>{view}</h1>
              {view === "Overview" && (
                <div className="gc-line gc-toolbar">
                  {tools}
                  <button
                    className="gc-icon"
                    title="Customise overview"
                    aria-label="Customise overview"
                    onClick={() => show("custom")}
                  >
                    <Settings2 size={18} />
                  </button>
                </div>
              )}
              <button className="gc-chip gc-find" aria-label="Quick search" onClick={() => show("find")}>
                <Search size={18} />
                <span>Search anything</span>
                <kbd>⌘ K</kbd>
              </button>
              <button
                className="gc-icon"
                aria-label={settings.hidden ? "Show amounts" : "Hide amounts"}
                onClick={() => settings.saveHidden(!settings.hidden)}
              >
                {settings.hidden ? <EyeOff size={19} /> : <Eye size={19} />}
              </button>
              <div className="redesign-refresh-control">
                <button
                  className="redesign-icon-button"
                  disabled={loading}
                  onClick={onRefresh}
                  aria-label="Refresh data"
                  title="Refresh expenses"
                >
                  <RotateCw />
                </button>
                <button
                  className="redesign-info-button"
                  onClick={() => show("info")}
                  aria-label="About cached data"
                  title="About cached data"
                >
                  <Info />
                </button>
              </div>
            </div>
            {["Overview", "Advanced reports"].includes(view) && (
              <Toolbar chipsOnly rows={rows} filters={filters} update={set} />
            )}
            {panel === "info" && (
              <Sheet title="Expense data" close={close}>
                <p>Cached data. Refresh for the latest expenses.</p>
                {savedAt && <p>Last refreshed {new Date(savedAt).toLocaleString("en-IN")}</p>}
              </Sheet>
            )}
            {panel === "find" && <Finder {...{ rows, go, close, visited, recent }} apply={v=>{updateFilters(v);go("Overview");window.scrollTo(0,0)}} />}
            {panel === "filters" && <FilterPanel comparing={view === "Compare"} rows={rows} filters={filters} update={updateFilters} close={close} />}
            {loading && <><div className="gc-progress" role="status" aria-label="Refreshing expenses" /><div className="ds-loading" aria-hidden="true"><i/><i/><i/></div></>}
            {panel==="quick" && <Sheet title="Quick actions" close={close}>
              <div className="gc-options ds-quick">
                {["Calendar","Compare","Card assistant","Simulator"].map(n=>link(n))}
                <button onClick={()=>show("find")}><Search/>Search and recent views</button>
                <button onClick={()=>{settings.saveHidden(!settings.hidden);close()}}><EyeOff/>{settings.hidden?"Show":"Hide"} amounts</button>
                <small>Tap with two fingers to hide amounts.</small>
              </div>
            </Sheet>}
            {toast && (
              <div className="gc-toast" role="status">
                <Check size={16} />
                {toast}
                {undo && toast==="Filters cleared" && <button onClick={()=>{set(undo);setUndo(null);notify("")}}>Undo</button>}
              </div>
            )}
            {(error || offline) && (
              <p role="alert">
                {offline ? "Offline" : "Refresh failed"} · Showing saved expenses.{" "}
                <button onClick={onRefresh}>Retry</button>
              </p>
            )}
            {!!reminders.alerts.length && (
              <div className="gc-box">
                {reminders.alerts.map((r) => (
                  <p key={r.id}>{digest(rows, r, new Date(), settings.hidden)}</p>
                ))}
                <button onClick={reminders.dismiss}>Dismiss</button>
              </div>
            )}
            <Suspense
              fallback={
                <div className="gc-loading" role="status">
                  Loading {view}…
                </div>
              }
            >
              <div key={view} className="gc-page">
                {view === "Overview" && (
                  <Home
                    {...{ rows, items, matching, filters, go, close }}
                    custom={panel === "custom"}
                    update={updateFilters}
                  />
                )}
                {view==="Calendar" && <Calendar {...{rows,cardDetails,go}} initial={filters.month}/>}
                {["Simulator","Card assistant"].includes(view) && <Planner {...{rows,cardDetails,months,go}} assistant={view==="Card assistant"}/>}
                {view === "More" && (
                  <div className="gc-box gc-more">
                    {names.slice(5).map((n) => link(n))}
                    <button onClick={classic}>
                      <RotateCw size={18} /> Previous design <ChevronRight size={16} />
                    </button>
                  </div>
                )}
                {view === "Transactions" && (
                  <Transactions
                    rows={rows}
                    defaultMonth={defaultMonth}
                    key={drill.id}
                    preset={activity || drill.params}
                    rememberActivity={rememberActivity}
                    go={go}
                    compact={compact}
                  />
                )}
                {view === "Cards" && (
                  <Cards key={target?.params.source} initialSource={target?.params.source} rememberSource={source=>rememberItem("Cards",{source},source)} cardDetails={cardDetails} rows={rows} months={months} defaultMonth={defaultMonth} go={go} />
                )}
                {view === "Compare" && (latest
                  ? <Compare comparison={comparison} remember={rememberComparison} months={months} rows={matching} filters={filters} latest={latest}
                      first={rows.at(-1).date} go={go} edit={()=>show("filters")}/>
                  : <p>No expenses yet.</p>)}
                {view === "Analytics" && tools}
                {view === "Analytics" &&
                  (latest ? (
                    <Analytics
                      rows={matching}
                      months={months}
                      period={filters.month}
                      chooseMonth={(month) => set({ ...filters, month })}
                      filters={keys.map((k) => filters[k]).filter(Boolean)}
                      clear={() => updateFilters(empty)}
                      first={rows.at(-1).date}
                      last={latest}
                      modern
                    />
                  ) : (
                    <p>No expenses yet.</p>
                  ))}
                {view === "Insights" && <Insights key={target?.params.merchant} initialMerchant={target?.params.merchant} rememberMerchant={merchant=>rememberItem("Insights",{merchant},merchant)} rows={rows} months={months} go={go} />}
                {view === "Recurring" &&
                  (latest ? <Recurring rows={rows} asOf={latest} modern /> : <p>No payments yet.</p>)}
                {view === "Year recap" &&
                  (latest ? (
                    <Recap rows={rows} initialYear={filters.month.slice(0, 4)} />
                  ) : (
                    <p>No expenses yet.</p>
                  ))}
                {view === "Advanced reports" && (
                  <>
                    {tools}
                    <Reports rows={items} />
                  </>
                )}
                {view === "Settings" && (
                  <Settings {...info} layout={{ compact, density, remember, toggle, classic, palette, changePalette }} />
                )}
              </div>
            </Suspense>
            <button className="gc-icon ds-fab" title="Quick actions" aria-label="Quick actions" onClick={()=>show("quick")}><Zap size={20}/></button>
            {top && (
              <button
                className="gc-icon gc-up"
                aria-label="Back to top"
                onClick={() => window.scrollTo(0, 0)}
              >
                <ArrowUp size={18} />
              </button>
            )}
          </main>
        </div>
      </MotionConfig>
    </Modern.Provider>
  );
}
