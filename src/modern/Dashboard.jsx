import { Activity, lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  ChartNetwork, Sparkles, FileChartColumn, HandCoins, ChevronDown, UsersRound, LockKeyhole, Columns2, Calculator, CreditCard, CalendarRange, Zap, CirclePlus,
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
  X,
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
import DimensionFields from "../DimensionFields";
import { useMoney, useSetting } from "../preferences";
import { available, views } from "../expenses";
import SubmissionStatus from "../SubmissionStatus";
import ExpenseBatch from "../ExpenseBatch";
import { allowedAction } from "../batchRequests";
import { format, monthOf, summarize, transaction } from "../analytics";
import PeriodPicker from "./PeriodPicker";
import { reportPeriod } from "../insightStats";
import { asFilters, defaultPeriod, quickPeriod } from "../periods";
import { amountInPaise, dimensions, initial } from "../explorer";
import RefreshChanges from "./RefreshChanges";
import "./Exploration.css";
import { Modern, MerchantNavigation } from "./context";
import PaidBack from "./PaidBack";
import { matchingCredits, empty, subset, keys, filterOptions, changeFilter, periodRows, selectedValues, withSelections } from "./data";
import { Sheet, Choice } from "./Controls";
import Home from "./Home";
import Amount from "./Amount";
import "@fontsource-variable/inter";

import "./discovery.css";
import "./reports.css";
import "./interactions.css";
import "./ux.css";
import Inspect from "./Inspect";
import {WorkspaceKeys, RailHandle, PullProgress, Shortcuts} from "./WorkspaceTools";
import {tapFeedback} from "./feedback";
import MetricHelp from "./MetricHelp";
const VisualReports=lazy(()=>import("./VisualReports.jsx"));
const Wrapped = lazy(()=>import("./Wrapped.jsx"));
const MonthlyReport = lazy(()=>import("./MonthlyReport"));
const Calendar = lazy(()=>import("./Calendar.jsx"));
const Planner = lazy(()=>import("./Planner.jsx"));
const Compare = lazy(() => import("./Compare.jsx"));
const Cards = lazy(() => import("../Cards.jsx").then((m) => ({ default: m.Cards })));
const Analytics = lazy(() => import("../Reports.jsx").then((m) => ({ default: m.Analytics })));
const Transactions = lazy(() => import("../Transactions.jsx"));
const Insights = lazy(() => import("../SpendingInsights.jsx"));
const loadRecurring = () => import("../Recurring.jsx");
const loadSettings = () => import("../Settings.jsx");
const Recurring = lazy(loadRecurring);
const Recap = lazy(() => import("../Recap.jsx"));
const Pivot = lazy(() => import("../Pivot.jsx"));
const Settings = lazy(loadSettings);
const pages = {
  Overview: LayoutDashboard,
  Transactions: ArrowLeftRight,
  Cards: WalletCards,
  Insights: Lightbulb,
  More: Ellipsis,
  Analytics: ChartNoAxesCombined,
  "Visual reports": ChartNetwork,
  Calendar: CalendarRange,
  Simulator: Calculator,
  "Card assistant": CreditCard,
  Compare: Columns2,
  Recurring: CalendarClock,
  "Monthly report": FileChartColumn,
  "Year recap": CalendarDays,
  "Financial Wrapped": Sparkles,
  "Advanced reports": Table2,
  "Paid Back": HandCoins,
  Settings: Gear,
};
const names = Object.keys(pages),
  slug = (name) => name.toLowerCase().replaceAll(" ", "-");
const route = () => names.find((n) => "#/" + slug(n) === location.hash);
function ReportPeriod({rows, filters, update, rolling=false, analyticsRange}) {
  const months = [...new Set(subset(rows, filters).map(monthOf))];
  return <PeriodPicker months={months} value={filters.month || filters.year}
    windowLabel={filters.window?.label} range={analyticsRange || (rolling && rows.length ? key=>{
      const {start,end}=quickPeriod(key,rows[0].date);
      update({...filters,...asFilters(""),window:{start,end,label:key.toUpperCase()}});
    }:null)}
    change={period=>update({...filters,window:null,...asFilters(period)})}/>;
}

function Finder({ rows, go, close, visited, recent, apply, actions }) {
  const [q, set] = useState("");
  const {hidden} = useMoney();
  const text = q.trim().toLowerCase();
  const [cursor,highlight]=useState(0);
  const list=useRef(null);
  const results = [
    ...actions.filter(([name])=>name.toLowerCase().includes(text)),
    ...names.filter(n=>n.toLowerCase().includes(text)).map(n=>[n,()=>go(n),pages[n]])
  ];
  if (text) {
    const amount = amountInPaise(text);
    if (amount !== null && !hidden) {
      const count = rows.filter(row => transaction(row).spend === amount).length;
      const query = format(amount);
      results.push([query + " · " + count + (count === 1 ? " transaction" : " transactions"),
        () => go("Transactions", { query, period: "" })]);
    }
    if (hidden || amount === null || /^(19|20)\d{2}$/.test(text)) {
      results.push(["Search transactions for “" + q + "”", () => go("Transactions", { query: q, period: "" })]);
    }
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
        placeholder="Action, page, merchant or amount"
        role="combobox" aria-expanded="true" aria-controls="finder-results"
        aria-activedescendant={results[cursor]?"finder-"+cursor:undefined}
        value={q}
        onChange={(e) => {highlight(0);set(e.target.value);list.current.scrollTop=0}}
        onKeyDown={(e) => {
          if(e.nativeEvent.isComposing)return;
          if(e.key==="Enter"){e.preventDefault();results[cursor]?.[1]()}
          if(e.key==="ArrowDown" || e.key==="ArrowUp"){
            e.preventDefault();
            const next=(cursor+(e.key==="ArrowDown"?1:-1)+results.length)%results.length;
            highlight(next);
            list.current.children[next]?.scrollIntoView({block:"nearest"});
          }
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
      <div className="gc-options finder-list" role="listbox" aria-label="Actions and results" id="finder-results" ref={list}>
        {results.map(([name, open, Icon=Search],i) => (
          <button role="option" aria-selected={cursor===i} id={"finder-"+i} key={name} onClick={open}>
            <Icon size={17}/><span>{name}</span>
          </button>
        ))}
      </div>
    </Sheet>
  );
}

function OverviewFilters({rows,paidBack,filters,update,close,comparing,visual,recentFilters}) {
  const [draft,set]=useState(filters);
  const {format}=useMoney();
  const scoped=comparing ? rows : periodRows(rows,draft);
  const summary=summarize(subset(scoped,draft),periodRows(matchingCredits(paidBack,draft),draft));
  const selected=selectedValues(draft);
  return <Sheet title={comparing?"Comparison filters":visual?"Visual report filters":"Filter overview"} close={close}>
    <div className="af-sheet overview-sheet">
      {draft.dates?<small>{draft.dates.join(" – ")}</small>:comparing ? <small>Selections apply to both periods.</small> :
        <ReportPeriod rows={rows} filters={draft} update={set} rolling={!visual}/>}
      {!comparing && !draft.dates && !!recentFilters.length && <div className="ux-recent"><small>Recent filters</small>{recentFilters.map((f,i)=>
        <button type="button" key={i} onClick={()=>set(f)}>{[f.window?.label||f.month||f.year||"All time",...Object.values(selectedValues(f)).flat()].join(" · ")}</button>)}</div>}
      <DimensionFields rows={scoped} f={{...initial,...selected}} set={values=>set(withSelections(draft,values))}/>
    </div>
    <div className="af-footer">
      {!comparing && <div className="overview-preview" role="status">
        <span>{summary.count.toLocaleString("en-IN")} {summary.count===1?"transaction":"transactions"}</span>
        <strong>Net {format(summary.cashNet)}</strong>
      </div>}
      <button onClick={()=>set({...draft,...empty,month:draft.month})}>Clear filters</button>
      <button onClick={()=>{update(draft);close()}}>Apply filters</button>
    </div>
  </Sheet>;
}

function FilterPanel({ rows, filters, update, close }) {
  const [f, set] = useState(filters);
  const opts = filterOptions(rows, f);
  const count = periodRows(subset(rows, f), f).length;
  const overview = filters.year !== undefined;

  return (
    <Sheet title="Explore your spending" close={close}>
      <div className="gc-form">
        <ReportPeriod rows={rows} filters={f} update={set}/>
        {Object.entries(dimensions).map(([k, label]) => (
          <Choice
            key={k}
            label={label}
            value={f[k]}
            change={(v) => set(changeFilter(f, k, v))}
            options={[["", "All"], ...opts[k].map(v=>[v,v])]}
          />
        ))}
        <div className="gc-line">
          <button onClick={() => set(overview ? {...empty, year:""} : empty)}>Clear all</button>
        </div>
        <button
          className="gc-primary"
          onClick={() => {
            update(f);
            close();
          }}
        >
          {"Show " + count + " transactions"}
        </button>
      </div>
    </Sheet>
  );
}

function Toolbar({ rows, filters: f, update, open, rolling, chipsOnly = false }) {
  const selected=selectedValues(f);
  const active=keys.flatMap(k=>selected[k].map(value=>[k,value]));
  if (chipsOnly)
    return active.length ? (
      <div className="af-chips overview-chips">
        {active.map(([k,value]) => (
          <button key={k+value} aria-label={"Remove "+dimensions[k]+" · "+value}
            onClick={()=>update(withSelections(f,{...selected,[k]:selected[k].filter(v=>v!==value)}))}>
            {value}<X size={14}/>
          </button>
        ))}
        <button className="af-clear" onClick={()=>update({...f,...empty,month:f.month})}>Clear filters</button>
      </div>
    ) : null;
  return (
    <div className="gc-tools">
      <ReportPeriod rows={rows} filters={f} update={update} rolling={rolling}/>
      <button className="gc-chip" aria-label="Filters" data-active={active.length>0 || undefined} onClick={open}>
        <SlidersHorizontal size={16} />
        <span className="filter-label">Filters</span>{active.length || ""}
      </button>
    </div>
  );
}

function Reports({ rows, credits }) {
  const [q, set] = useState("");
  const amount = amountInPaise(q);
  return (
    <>
      <input
        className="gc-search"
        placeholder="Search transactions"
        aria-label="Search transactions"
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      <Pivot credits={q.trim()?[]:credits}
        rows={rows.filter((r) =>
          amount !== null ? transaction(r).spend === amount : [r.description, r.notes, r.merchant, r.subType, r.category, r.payment]
            .join(" ")
            .toLowerCase()
            .includes(q.toLowerCase()),
        )}
      />
    </>
  );
}

// Keep report controls and expanded rows in memory for back navigation.
function ReportView({active,children}) {
  const [seen,setSeen] = useState(active);
  if (active && !seen) setSeen(true);
  return seen && <Activity mode={active?"visible":"hidden"}>{children}</Activity>;
}

function PagePreview({view}) {
  return <div className="gc-preview" data-view={view} role="status" aria-label={"Loading "+view}>
    <i/>
    {Array.from({length:["Overview","Analytics","Cards"].includes(view)?4:2},(_,n)=><div key={n} aria-hidden="true">
      <i/><i/><i/><i/>
    </div>)}
  </div>;
}

export default function Dashboard({ paidBack=[], submissions, syncing, rows, configs, changes, cardDetails, loading, error, savedAt, onRefresh, settings }) {
  const [remember, toggle] = useSetting("rememberPage", false);
  const [visited, visit] = useSetting("recentPages", []);
  const [collapsed, collapse] = useSetting("sidebar", false);
  const [compact, density] = useSetting("compact", false);
  const [legacyMonth] = useSetting("latestMonth", false);
  const [preference, savePeriod, failed] = useSetting("defaultPeriod", legacyMonth ? "month" : "year");
  const [view, setView] = useState(
    () => route() || (remember && names.includes(visited[0]) ? visited[0] : "Overview"),
  );
  const [panel, show] = useState("");
  const [pagesState, savePage] = useState({});
  function rememberPage(name, next) {
    savePage(prev=>({...prev,[name]:next}));
  }
  const set = next => rememberPage(view,next);
  const [palette, changePalette] = useSetting("palette","Forest");
  const [recent, setRecent] = useState([]);
  const [cardTarget, selectCard] = useState({id:0});
  const [target, setTarget] = useState(null);
  const [undo,setUndo] = useState(null);
  const gesture = useRef(null);
  const sourceCard=useRef(null);
  const tabSwipe = useRef(null);
  const [recentFilters,saveFilters]=useState([]);
  const [recentActivity,saveActivity]=useState([]);
  function track(list,save,value){
    const id=JSON.stringify(value);
    save([value,...list.filter(f=>JSON.stringify(f)!==id)].slice(0,3));
  }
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
  useLayoutEffect(()=>{
    if(!matchMedia("(prefers-reduced-motion: reduce)").matches)
      document.querySelector(".gc-page")?.animate?.([{opacity:.45,translate:"0 6px"},{opacity:1,translate:"0 0"}],
        {duration:230,easing:"ease-out"});
  },[view]);
  const months = [...new Set(rows.map(monthOf))];
  const preferred = defaultPeriod(months, preference);
  const defaults = {...empty,...asFilters(preferred)};
  const filters = view==="Visual reports" ? pagesState[view] || {...empty,year:""} : ["Overview","Analytics","Advanced reports","Compare"].includes(view)
    ? pagesState[view] || (view==="Compare" ? empty : defaults) : empty;
  const analytics = pagesState.Analytics || defaults;
  const homeFilters=pagesState.Overview||defaults;
  const homeMatching=subset(rows,homeFilters);
  const matching = subset(rows, filters);
  const credits = matchingCredits(paidBack,filters);
  const items = periodRows(matching, filters);
  const latest = rows[0]?.date;
  function updateFilters(next) {
    const cleared = keys.some(k=>filters[k]) && !keys.some(k=>next[k]);
    if (cleared || (Object.values(filters).some(Boolean) && !Object.values(next).some(Boolean))) {
      setUndo({view,filters});
      notify("Filters cleared");
    } else setUndo(null);
    if (view==="Analytics" && (next.month!==filters.month || next.year!==filters.year)) rememberPage("range",null);
    set(next);
  }
  function go(name, params, direct=false) {
    if(name==="Transactions" && params && !direct && panel!=="find" && view!=="Transactions"){
      show({inspect:params,origin:sourceCard.current});
      sourceCard.current=null;
      return;
    }
    if(name==="Visual reports" && view==="Analytics"){
      const range=pagesState.range;
      const dates=latest && range?.mode && reportPeriod(range.mode,rows.at(-1).date,latest,range.custom);
      rememberPage(name,dates?{...analytics,year:"",month:"",dates}:analytics);
      scroll.current[name]=0;
    }
    if (name==="Financial Wrapped" && params?.period) {
      rememberPage(name,{period:params.period,index:0});
      scroll.current[name]=0;
    }
    if (name==="Monthly report" && params?.month) {
      rememberPage(name,params.month);
      scroll.current[name]=0;
    }
    if (name==="Insights" && params?.tab) {
      rememberPage(name,{...pagesState.Insights,tab:params.tab,[params.tab]:params.month});
      scroll.current[name]=0;
    }
    if (name==="Year recap" && params?.year) rememberPage("Year recap",params.year);
    if (name==="Compare" && params?.ranges) {
      rememberComparison({anchor:params.anchor,mode:"custom",metric:params.metric || "spend",field:"category",ranges:params.ranges});
      rememberPage("Compare",{...empty,...Object.fromEntries(keys.map(k=>[k,params.filters?.[k] || ""])),month:params.anchor});
    }
    if ((name==="Cards" && params?.source) || (name==="Insights" && params?.merchant)) {
      if (name==="Cards") selectCard(prev=>({id:prev.id+1,source:params.source}));
      if (name==="Insights") rememberPage("Insights",{...pagesState.Insights,tab:"Merchants",merchant:params.merchant,Merchants:params.month || ""});
      setTarget({params});
      rememberItem(name,params,params.source||params.merchant);
      scroll.current[name]=0;
    } else setTarget(null);
    show("");
    if (name === "Transactions" && params) {
      rememberActivity(null);
      select((d) => ({ id: d.id + 1, params, origin:view }));
      scroll.current[name] = 0;
    }
    if (view === name) {
      window.scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion:reduce)").matches?"instant":"smooth"});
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
      if (Math.abs(window.scrollY-target)<2) observer.disconnect();
    });
    observer.observe(document.querySelector(".gc-main"));
    document.title = view + " · GhanChi";
    const stop=()=>observer.disconnect();
    const timer=setTimeout(stop,1800);
    for(const type of ["pointerdown","wheel","keydown"]) window.addEventListener(type,stop,{once:true});
    return () => {
      clearTimeout(timer);
      stop();
      for(const type of ["pointerdown","wheel","keydown"]) window.removeEventListener(type,stop);
    };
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
        !document.querySelector("dialog[open]:not(.vis-panel), .vis-panel:modal") &&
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
      const timer = setTimeout(() => notify(""), toast==="Expenses refreshed"?6500:2300);
      return () => clearTimeout(timer);
    }
  }, [toast]);
  const inRange=r=>!filters.dates || (r.date>=filters.dates[0] && r.date<=filters.dates[1]);
  const tools = <Toolbar rolling={view==="Overview"} rows={rows} filters={filters} update={updateFilters} open={() => show("filters")} />;
  function refreshFromDashboard() {
    if (!onRefresh()) notify("Refreshed recently");
  }
  const info = {
    ...settings,
    configBusy: submissions.busy || syncing,
    rows,
    onRefresh:()=>onRefresh("settings"),
    savedAt,
    loading,
    preference,
    validationPeriod:pagesState.Validation,
    selectValidation:v=>rememberPage("Validation",v),
    failed: settings.failed || failed,
    changePeriod: (v) => {
      savePeriod(v);
      savePage(prev=>({...prev,Overview:null,Analytics:null,Cards:null,"Advanced reports":null,Insights:null,range:null}));
    },
  };
  const close = () => show("");
  const writeBlocked = !!(loading || offline || error || syncing);
  const onSubmit = (action,entries)=>submissions.submit(configs,action,entries);
  function link(name, mobile = false) {
    const prepare = name==="Recurring" ? loadRecurring : name==="Settings" ? loadSettings : null;
    const preload = prepare ? ()=>{prepare().catch(()=>{});} : undefined;
    const Icon = pages[name],
      active = name === view || (mobile && name === "More" && names.indexOf(view) > 4);
    return (
      <button
        key={name}
        title={name}
        onPointerEnter={preload} onFocus={preload} onTouchStart={preload}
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
  const {profile, defaultView, switchProfile} = settings;
  const combined = profile === "Combined";
  const profileTrigger = {
    "aria-label": "Switch expense view · " + profile + (combined ? " · Read-only" : ""),
    "aria-haspopup": "dialog",
    "aria-expanded": !!panel.profileAnchor,
    disabled: loading,
    onClick: event => show({profileAnchor:event.currentTarget}),
  };
  const logo = (
      <svg width="35" height="35" viewBox="0 0 36 36" aria-hidden="true">
        <path
          fill="currentColor"
          d="M2 17A16 16 0 0 1 29 6L18 17ZM2 20H17L6 31Q2 27 2 20Z M9 32L22 19H34A16 16 0 0 1 9 32Z"
        />
        <circle cx="29" cy="12" r="4" fill="#ffcb70" />
      </svg>
  );
  function avatar(name) {
    return <i className="profile-avatar" aria-hidden="true" data-owner={name}>
      {name === "Combined" ? <UsersRound size={18}/> : name[0]}
    </i>;
  }
  return (
    <Modern.Provider value={true}>
      <MerchantNavigation.Provider value={merchant=>go("Insights",{merchant})}>
      <MotionConfig reducedMotion="user">
        <div
          data-palette={palette}
          data-private={settings.hidden}
          onClickCapture={e=>{
            sourceCard.current=e.target.closest(".vista-total,.totals-row button,.gc-box button,.ds-row,.vis-link")?.getBoundingClientRect();
            if(e.target.closest(".gc-dock button,.gc-options button,.wrap-nav button,.gc-segments button,.gc-head button,.eb-btn.primary"))tapFeedback();
          }}
          className={"redesign-shell gc" + (collapsed ? " collapsed" : "") + (compact ? " compact" : "")}
          onTouchStart={(e) => {
            const tabs=e.target.closest(".si-tabs,.card-views,.an-tabs,.tx-modes,.pref-tabs,.vis-tabs,.hm-tabs,.gc-dock");
            tabSwipe.current=tabs && e.touches.length===1?{tabs,x:e.touches[0].clientX,y:e.touches[0].clientY}:null;
            if(e.target.closest("dialog:modal, .zoom-plot")){pull.current=null;gesture.current=null;return}
            pull.current = e.touches.length===1 && window.scrollY===0 && !panel ? e.touches[0] : null;
            gesture.current = e.touches.length===2 ? {time:e.timeStamp} : null;
          }}
          onTouchMove={()=>{gesture.current=null}}
          onTouchCancel={()=>{gesture.current=null;pull.current=null;tabSwipe.current=null}}
          onTouchEnd={(e) => {
            const swipe=tabSwipe.current;
            tabSwipe.current=null;
            if(swipe){
              const dx=e.changedTouches[0].clientX-swipe.x;
              if(Math.abs(dx)>60 && Math.abs(dx)>2*Math.abs(e.changedTouches[0].clientY-swipe.y)){
                const buttons=[...swipe.tabs.querySelectorAll("button:not(.ds-dock-action)")];
                const at=buttons.findIndex(b=>b.matches("[aria-current=page],[aria-pressed=true]"));
                if(at>=0)buttons[at+(dx<0?1:-1)]?.click();
                pull.current=null;
                return;
              }
            }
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
              !document.querySelector("dialog[open]:not(.vis-panel), .vis-panel:modal")
            )
              refreshFromDashboard();
            pull.current = null;
          }}
        >
          <WorkspaceKeys {...{go,show,settings}}/>
          <RailHandle/>
          <PullProgress/>
          <aside>
            <div className="rail-brand">
              <div className="redesign-brand">{logo}<span>GhanChi</span></div>
              <button
                aria-label="Toggle sidebar"
                className="collapse-rail"
                onClick={() => collapse(!collapsed)}
              >
                <PanelLeft size={17} />
              </button>
            </div>
            <button className="profile-trigger" {...profileTrigger} title={profile + " · Switch expense view"}>
              {avatar(profile)}
              <span>{profile}<small>{combined ? "Read-only" : "Personal"}</small></span>
              <ChevronDown size={16} aria-hidden="true"/>
            </button>
            <nav aria-label="Sections">
              <small>Workspace</small>
              {["Overview", "Transactions", "Cards", "Recurring", "Paid Back"].map((n) => link(n))}
              <small>Explore</small>
              {["Analytics", "Visual reports", "Compare", "Calendar", "Insights", "Simulator", "Monthly report", "Year recap", "Financial Wrapped", "Advanced reports"].map((n) => link(n))}
              <div className="rail-bottom">{link("Settings")}</div>
            </nav>
          </aside>
          <nav className="gc-dock" aria-label="Main navigation">
            {names.slice(0, 5).map((n) => link(n, true))}
            <button className="ds-dock-action" aria-label="Quick actions" onClick={()=>show("quick")}><Zap size={19}/></button>
          </nav>
          <main className="gc-main">
            <MetricHelp/>
            {panel==="keys" && <Shortcuts {...{go,close}}/>}
            {panel.inspect && <Inspect {...{rows,paidBack,go,close}} params={panel.inspect} origin={panel.origin}
              open={()=>go("Transactions",panel.inspect,true)}/>}
            <div className="gc-head" data-view={view}>
              <button className="redesign-brand profile-mobile" {...profileTrigger}>
                {logo}
                <span>GhanChi<small>{combined && <LockKeyhole size={11} aria-hidden="true"/>}{profile}
                  <ChevronDown size={13} aria-hidden="true"/></small></span>
              </button>
              <h1>{view}</h1>
              {view === "Overview" && (
                <div className="gc-line gc-toolbar">
                  {tools}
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
                  aria-busy={loading}
                  onClick={refreshFromDashboard}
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
            <SubmissionStatus {...{submissions,profile,rows,configs,syncing}} blocked={writeBlocked}/>
            {panel.profileAnchor && <Sheet title="Switch expense view" anchor={panel.profileAnchor} close={close}>
              <div className="profile-options">
                {views.map(name => (
                  <button key={name} disabled={!available(name) || loading} aria-pressed={profile === name}
                    onClick={()=>{close(); switchProfile(name)}}>
                    {avatar(name)}
                    <span>{name}{name === defaultView && <em>Default</em>}
                      <small>{!available(name) ? "API not configured" : name === "Combined"
                        ? "Both people · Read-only" : "Personal expenses"}</small>
                    </span>
                    {profile === name && <Check size={18} aria-hidden="true"/>}
                  </button>
                ))}
              </div>
            </Sheet>}
            {["Overview", "Advanced reports"].includes(view) && (
              <Toolbar chipsOnly rows={rows} filters={filters} update={updateFilters} />
            )}
            {panel==="changes" && changes && <Sheet title="Since last refresh" close={close}>
              <RefreshChanges changes={changes}/>
            </Sheet>}
            {panel === "info" && (
              <Sheet title="Expense data" close={close}>
                <p>Cached data. Refresh for the latest expenses.</p>
                {changes && <button className="gc-chip" onClick={()=>show("changes")}>View last refresh · {changes.count} changes</button>}
                {savedAt && <p>Last refreshed {new Date(savedAt).toLocaleString("en-IN")}</p>}
              </Sheet>
            )}
            {panel === "find" && <Finder {...{ rows, go, close, visited, recent }} actions={[
              ...(!writeBlocked && !settings.hidden && allowedAction(configs,"add")?[["Add transactions",()=>show("add"),CirclePlus]]:[]),
              ["Keyboard shortcuts",()=>show("keys"),Table2],
              [settings.hidden?"Show amounts":"Hide amounts",()=>{settings.saveHidden(!settings.hidden);close()},settings.hidden?Eye:EyeOff],
              ...(!loading?[["Switch expense view",()=>show({profileAnchor:[...document.querySelectorAll(".gc .profile-trigger,.gc .profile-mobile")].find(el=>el.getClientRects().length)}),UsersRound]]:[]),
              ...(!loading && !offline?[["Refresh expenses",()=>{close();refreshFromDashboard()},RotateCw]]:[])
            ]} apply={v=>{rememberPage("Overview",{...v,year:""});go("Overview");window.scrollTo(0,0)}} />}
            {panel === "filters" && (view==="Overview" || view==="Compare" || view==="Visual reports"
              ? <OverviewFilters recentFilters={view==="Overview"?recentFilters:[]} visual={view==="Visual reports"} paidBack={filters.dates?paidBack.filter(inRange):paidBack} comparing={view==="Compare"} rows={filters.dates?rows.filter(inRange):rows} filters={filters} update={v=>{
                if(view==="Overview"&&keys.some(k=>v[k]))track(recentFilters,saveFilters,v);
                updateFilters(v);
              }} close={close}/>
              : <FilterPanel rows={rows} filters={filters} update={updateFilters} close={close}/>)}
            {loading && <><div className="gc-progress" role="status" aria-label="Refreshing expenses" /><div className="ds-loading" aria-hidden="true"><i/><i/><i/></div></>}
            {panel==="add" && <ExpenseBatch action="add" initial={[]} rows={rows} configs={configs}
              blocked={writeBlocked} onSubmit={onSubmit} close={close}/>}
            {panel==="quick" && <Sheet title="Quick actions" close={close}>
              <div className="ds-quick">
                {allowedAction(configs,"add") && <button disabled={writeBlocked || settings.hidden} onClick={()=>show("add")}>
                  <CirclePlus aria-hidden="true"/><span>Add transactions</span>
                </button>}
                {(["Overview","Analytics","Visual reports"].includes(view)) &&
                  <button onClick={()=>show("filters")}><SlidersHorizontal/><span>Filter {view.toLowerCase()}</span></button>}
                {view==="Transactions" && <button onClick={()=>go("Transactions",{period:"",explicit:true},true)}><RotateCw/><span>All transactions</span></button>}
                {(view==="Cards"?["Card assistant","Simulator","Compare","Calendar"]:view==="Insights"?["Monthly report","Visual reports","Compare","Financial Wrapped"]:["Calendar","Compare","Card assistant","Simulator"]).map(name=>{
                  const Icon = pages[name];
                  return <button key={name} onClick={()=>go(name)}>
                    <Icon aria-hidden="true"/><span>{name}</span>
                  </button>;
                })}
                <button onClick={()=>show("find")}><Search aria-hidden="true"/><span>Search and recent views</span></button>
                <button onClick={()=>{settings.saveHidden(!settings.hidden);close()}}>
                  {settings.hidden ? <Eye aria-hidden="true"/> : <EyeOff aria-hidden="true"/>}
                  <span>{settings.hidden?"Show":"Hide"} amounts</span>
                </button>
                <button onClick={()=>show("keys")}><Table2/><span>Keyboard shortcuts</span></button>
                <small>Tap with two fingers to hide amounts.</small>
              </div>
            </Sheet>}
            {toast && (
              <div className="gc-toast" role="status" data-recent={toast==="Refreshed recently" || undefined}>
                <Check size={16} />
                {toast==="Expenses refreshed" && changes ? <>
                  <span>{changes.count || changes.unreliable ? changes.added.length+" new · "+changes.edited.length+" updated · "+changes.removed.length+" removed" : "No changes"}</span>
                  <button onClick={()=>{notify("");show("changes")}}>Details</button>
                </>:toast}
                {undo?.view===view && toast==="Filters cleared" && <button onClick={()=>{set(undo.filters);setUndo(null);notify("")}}>Undo</button>}
              </div>
            )}
            {(error || offline) && (
              <p role="alert">
                {offline ? "Offline" : "Refresh failed"} · Showing saved expenses.{" "}
                <button onClick={refreshFromDashboard}>Retry</button>
              </p>
            )}
            <Suspense fallback={<PagePreview view={view}/>}>
              <div className="gc-page" data-route={view}>
                <ReportView active={view==="Overview"}>
                  <Home
                    rows={rows} items={periodRows(homeMatching,homeFilters)} matching={homeMatching}
                    credits={matchingCredits(paidBack,homeFilters)} filters={homeFilters} go={go}
                    update={updateFilters}
                  />
                </ReportView>
                {view==="Financial Wrapped" && <Wrapped rows={rows} credits={paidBack} go={go} state={pagesState[view]} remember={set}/>}
                {view==="Monthly report" && <MonthlyReport rows={rows} credits={paidBack} months={months}
                  selected={pagesState[view]} choose={set} go={go}/>}
                {view==="Paid Back" && <PaidBack credits={paidBack}/>}
                {view==="Calendar" && <Calendar paidBack={paidBack} {...{rows,cardDetails,go}} initial={pagesState.Calendar} remember={set}/>}
                {["Simulator","Card assistant"].includes(view) && <Planner {...{rows,cardDetails,months,go,paidBack}} assistant={view==="Card assistant"}/>}
                {view === "More" && (
                  <div className="gc-box gc-more">
                    {names.slice(5).map((n) => link(n))}
                  </div>
                )}
                {view==="Transactions" && drill.origin && drill.origin!=="Transactions" &&
                  <div className="mr-crumb"><button onClick={()=>go(drill.origin)}>{drill.origin}</button><ChevronRight size={14}/>Activity</div>}
                <ReportView active={view==="Transactions"}>
                  <Transactions paidBack={paidBack}
                    rows={rows}
                    configs={configs}
                    writePending={submissions.pending}
                    onSubmit={onSubmit}
                    writeBlocked={writeBlocked}
                    defaultMonth=""
                    key={drill.id}
                    preset={activity || drill.params}
                    recentActivity={recentActivity}
                    recordActivity={v=>track(recentActivity,saveActivity,v)}
                    rememberActivity={rememberActivity}
                    go={go}
                    compact={compact}
                  />
                </ReportView>
                <ReportView active={view==="Cards"}>
                  <Cards key={cardTarget.id} initialSource={cardTarget.source} rememberSource={source=>rememberItem("Cards",{source},source)} cardDetails={cardDetails} rows={rows} months={months} defaultMonth={pagesState.Cards ?? preferred} onPeriod={v=>rememberPage("Cards",v)} go={go} />
                </ReportView>
                {view === "Compare" && (latest
                  ? <Compare credits={credits} comparison={comparison} remember={rememberComparison} months={months} rows={matching} filters={filters} latest={latest}
                      first={rows.at(-1).date} go={go} edit={()=>show("filters")}/>
                  : <p>No expenses yet.</p>)}
                {view==="Visual reports" && <>
                  {filters.dates?<div className="gc-tools">
                    <button className="gc-chip" onClick={()=>set({...filters,dates:null})}>{filters.dates.join(" – ")} <X size={15}/></button>
                    <button className="gc-chip" onClick={()=>show("filters")}><SlidersHorizontal size={16}/>Filters</button>
                  </div>:tools}
                  <Toolbar rows={rows} filters={filters} update={updateFilters} chipsOnly/>
                  <VisualReports rows={items.filter(inRange)} credits={periodRows(credits,filters).filter(inRange)} filters={filters} go={go}
                    tab={pagesState.visualTab} choose={v=>rememberPage("visualTab",v)}
                    clear={()=>updateFilters({...empty,year:""})}/>
                </>}
                {view === "Analytics" && <div className="gc-tools">
                  {pagesState.range?.mode
                    ? <button className="gc-chip" onClick={()=>rememberPage("range",null)}>Choose year or month</button>
                    : <ReportPeriod rows={rows} filters={filters} update={updateFilters} analyticsRange={key=>{
                        const {start,end}=quickPeriod(key,latest);
                        rememberPage("range",{mode:"custom",custom:[start<rows.at(-1).date?rows.at(-1).date:start,end]});
                      }}/>}
                  <button className="gc-chip" onClick={()=>show("filters")}><SlidersHorizontal size={16}/>Filters</button>
                  <button className="gc-chip" onClick={()=>go("Visual reports")}><ChartNetwork size={16}/>Visual reports</button>
                </div>}
                <ReportView active={view==="Analytics"}>
                  {latest ? (
                    <Analytics credits={matchingCredits(paidBack,analytics)}
                      rows={subset(rows,analytics)}
                      period={analytics.month || analytics.year}
                      range={pagesState.range}
                      setRange={v=>rememberPage("range",v)}
                      filters={keys.map((k) => analytics[k]).filter(Boolean)}
                      clear={() => rememberPage("Analytics",{...empty,...asFilters(analytics.month || analytics.year)})}
                      first={rows.at(-1).date}
                      last={latest}
                      modern
                    />
                  ) : (
                    <p>No expenses yet.</p>
                  )}
                </ReportView>
                {view === "Insights" && <Insights credits={paidBack} periods={pagesState.Insights} rememberPeriods={v=>rememberPage("Insights",v)} preferred={preferred} key={target?.params.merchant} initialMerchant={target?.params.merchant} rememberMerchant={merchant=>rememberItem("Insights",{merchant},merchant)} rows={rows} months={months} go={go} />}
                <ReportView active={view==="Recurring"}>
                  {latest ? <Recurring rows={rows} asOf={latest} modern /> : <p>No payments yet.</p>}
                </ReportView>
                {view === "Year recap" &&
                  (latest ? (
                    <Recap go={go} credits={paidBack} rows={rows} initialYear={pagesState["Year recap"]} rememberYear={v=>rememberPage("Year recap",v)} />
                  ) : (
                    <p>No expenses yet.</p>
                  ))}
                {view === "Advanced reports" && (
                  <>
                    {tools}
                    <Reports rows={items} credits={periodRows(credits,filters)} />
                  </>
                )}
                {view === "Settings" && (
                  <Settings {...info} layout={{ compact, density, remember, toggle, palette, changePalette }} />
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
                {view==="Overview" && <span>Net <Amount value={summarize(items,periodRows(credits,filters)).cashNet}/></span>}
                <ArrowUp size={18} />
              </button>
            )}
          </main>
        </div>
      </MotionConfig>
      </MerchantNavigation.Provider>
    </Modern.Provider>
  );
}
