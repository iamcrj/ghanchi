import { createContext, useContext, useLayoutEffect, useRef, useState } from "react";
import { Maximize2, ChartNoAxesColumn, ArrowUpRight } from "lucide-react";
import { useMoney } from "../preferences";
import { monthLabel } from "../reports";
import { breakdown, summarize, transaction } from "../analytics";
import { Choice, Sheet } from "./Controls";
import { pace } from "./data";

const colors = [
  "#196957",
  "#87b897",
  "#dfae50",
  "#eb845b",
  "#82a7c8",
  "#c5cbbc",
  "#74868f",
  "#b16894",
  "#99916f",
  "#446a78",
];

const ChartFocus=createContext(false);

function ZoomArea(props) {
  const full=useContext(ChartFocus);
  const [zoom,setZoom]=useState(1);
  const plot=useRef(null);
  const pinch=useRef(null);
  const center=useRef(null);
  function scale(next,x){
    const el=plot.current;
    const offset=x==null?el.clientWidth/2:x-el.getBoundingClientRect().left;
    center.current={fraction:(el.scrollLeft+offset)/el.scrollWidth,offset};
    setZoom(Math.min(3,Math.max(1,next)));
  }
  useLayoutEffect(()=>{
    if(!plot.current || !center.current)return;
    plot.current.scrollLeft=center.current.fraction*plot.current.scrollWidth-center.current.offset;
  },[zoom]);
  if(!full)return <Area {...props}/>;
  return <>
    <div className="zoom-tools">
      <button aria-label="Zoom out" disabled={zoom<=1} onClick={()=>scale(zoom-.5)}>−</button>
      <button aria-label="Reset zoom" onClick={()=>scale(1)}>{Math.round(zoom*100)}%</button>
      <button aria-label="Zoom in" disabled={zoom>=3} onClick={()=>scale(zoom+.5)}>+</button>
    </div>
    <div ref={plot} className="zoom-plot"
      onTouchStart={e=>{
        if(e.touches.length!==2)return;
        const [a,b]=e.touches;
        pinch.current={distance:Math.max(1,Math.abs(a.clientX-b.clientX)),zoom};
      }}
      onTouchMove={e=>{
        if(!pinch.current || e.touches.length!==2)return;
        const [a,b]=e.touches;
        scale(pinch.current.zoom*Math.abs(a.clientX-b.clientX)/pinch.current.distance,(a.clientX+b.clientX)/2);
      }}
      onTouchCancel={()=>{pinch.current=null}} onTouchEnd={()=>{pinch.current=null}}>
      <div style={{width:zoom*100+"%"}}><Area {...props}/></div>
    </div>
  </>;
}

function Area({ series, values, average, mean }) {
  const { format } = useMoney();
  const [index, point] = useState(null);
  const active = index ?? series.length - 1;
  const high = Math.max(...values, 0),
    low = Math.min(...values, 0);
  const step = 10 ** Math.floor(Math.log10((high - low || 400) / 4));
  const interval = Math.ceil((high - low || 400) / 4 / step) * step;
  const min = Math.floor(low / interval) * interval;
  const max = Math.max(min + 4 * interval, Math.ceil(high / interval) * interval);
  const ticks = Array.from({ length: 1 + Math.round((max - min) / interval) }, (_, i) => max - i * interval);
  const coords = values.map((v, i) => [(i * 100) / (values.length - 1), (100 * (max - v)) / (max - min)]);
  // Horizontal tangents at each measured value keep interpolation within the data range.
  const line = coords
    .map(([x, y], i) => {
      if (!i) return "M0 " + y;
      const [px, py] = coords[i - 1],
        mid = (x + px) / 2;
      return "C" + mid + " " + py + " " + mid + " " + y + " " + x + " " + y;
    })
    .join(" ");
  const label = new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 1 });
  function locate(e) {
    const r = e.currentTarget.getBoundingClientRect();
    point(
      Math.min(
        values.length - 1,
        Math.max(0, Math.round(((e.clientX - r.left) / r.width) * (values.length - 1))),
      ),
    );
  }
  return (
    <div className="area-wrap">
      <div
        className="area"
        onPointerDown={e=>{
          if(e.pointerType!=="mouse") e.currentTarget.setPointerCapture(e.pointerId);
          locate(e);
        }}
        onPointerCancel={()=>point(null)}
        onPointerLeave={(e) => {
          if (e.pointerType === "mouse") point(null);
        }}
        onPointerMove={locate}
      >
        {index!==null && <i aria-hidden="true" className="mr-cross" style={{top:coords[active][1]+"%"}}/>}
        {ticks.map((v, i) => (
          <div key={i} className="axis" style={{ top: (100 * i) / (ticks.length - 1) + "%" }}>
            <span>₹{label.format(v / 100)}</span>
          </div>
        ))}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="wash" x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="currentColor" stopOpacity=".23" />
              <stop offset="1" stopColor="currentColor" stopOpacity=".015" />
            </linearGradient>
          </defs>
          <path d={line + " V100H0Z"} fill="url(#wash)" />
          <path
            d={line}
            stroke="currentColor"
            strokeWidth="2.6"
            vectorEffect="non-scaling-stroke"
            fill="none"
          />
        </svg>
        {average && <i className="gc-mean" style={{ top: (100 * (max - mean)) / (max - min) + "%" }} />}
        {coords.map(([x, y], i) => (
          <div
            key={i}
            style={{ left: x + "%" }}
            className={"sample " + (active === i ? "selected" : "")}
            tabIndex={0}
            onFocus={() => point(i)}
            onKeyDown={e=>{
              if(e.key!=="ArrowLeft" && e.key!=="ArrowRight") return;
              e.preventDefault();
              const next = e.key==="ArrowLeft" ? e.currentTarget.previousElementSibling : e.currentTarget.nextElementSibling;
              if(next?.classList.contains("sample")) next.focus();
            }}
            onBlur={() => point(null)}
            aria-label={monthLabel(series[i].month) + " " + format(values[i])}
          >
            <i style={{ top: y + "%" }} />
            {active === i && (
              <b
                style={{
                  top: y + "%",
                  translate: (i === 0 ? "-16%" : i === values.length - 1 ? "-85%" : "-50%") + (y < 30 ? " 35%" : " -135%"),
                }}
              >
                {index!==null && <>{monthLabel(series[i].month)}<br/></>}{format(values[i])}
              </b>
            )}
            <span>{monthLabel(series[i].month).split(" ")[0]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
function Ring({ list, total, hover, count, caption, highlight, select }) {
  const { percent } = useMoney();

  return (
    <div className="mix-ring">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        {list.map(({ spend }, i) => {
          const size = total ? (spend / total) * 100 : 0,
            start = total ? (list.slice(0, i).reduce((n, g) => n + g.spend, 0) / total) * 100 : 0;
          const gap = Math.min(0.8, size / 4);
          return (
            size > 0 && (
              <circle
                key={i}
                onPointerEnter={() => highlight(i)}
                onPointerLeave={() => highlight(null)}
                onClick={() => select(i)}
                cx="60"
                cy="60"
                r="50"
                fill="none"
                pathLength="100"
                stroke={colors[i]}
                strokeWidth={hover === i ? 17 : 13}
                strokeDasharray={size - gap + " " + (100 - size + gap)}
                strokeDashoffset={-start}
              />
            )
          );
        })}
      </svg>
      <div>
        {list[hover] ? (
          <>
            <b>{percent(list[hover].spend, total)}</b>
            <small>{list[hover].name}</small>
          </>
        ) : (
          <>
            <b>{count}</b>
            <small>{caption}</small>
          </>
        )}
      </div>
    </div>
  );
}
export function Spark({ values, prior = [], wide = false }) {
  const low = Math.min(...values, ...prior, 0),
    high = Math.max(...values, ...prior, 1);
  const path = (a) =>
    a
      .map((n, i) =>
        [(i * 300) / Math.max(1, values.length - 1), 90 - ((n - low) * 80) / (high - low)].join(","),
      )
      .join(" ");
  return (
    <svg
      className={"gc-spark" + (wide ? " wide" : "")}
      viewBox="0 0 300 100"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {[10, 50, 90].map((y) => (
        <path key={y} d={"M0 " + y + "H300"} stroke="currentColor" opacity=".14" />
      ))}
      {prior.length > 0 && (
        <polyline
          points={path(prior)}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeDasharray="4 5"
          opacity=".5"
        />
      )}
      <polygon fill="currentColor" opacity=".09" points={"0,100 " + path(values) + " 300,100"} />
      <polyline
        points={path(values)}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
}
function ChartPanel({name,type,children}) {
  const [full,set]=useState(false);
  return <section className={"gc-box "+type}>
    {full ? <Sheet title={name} close={()=>set(false)}>
      <div className="ds-focus"><ChartFocus.Provider value={true}>{children}</ChartFocus.Provider></div>
    </Sheet> : children}
    <button className="gc-link ds-expand" onClick={()=>set(true)} aria-label={"Expand "+name}><Maximize2 size={15}/> Focus</button>
  </section>;
}

function Trend({ series, rows, asOf, go }) {
  const [metric, set] = useState("spend"),
    [mode, choose] = useState("Trend"),
    [average, toggle] = useState(false);
  const { format, hidden } = useMoney();
  const end = series.at(-1)?.month;
  const values = series.map((m) => m[metric]),
    low = Math.min(0, ...values),
    high = Math.max(0, ...values),
    span = high - low || 1;
  const mean = values.reduce((a, b) => a + b, 0) / (values.length || 1);
  const categories = [...new Set(series.flatMap((m) => m.groups.map((g) => g.name)))];
  const comparison = pace(rows, end, asOf, metric);
  if (!end) return null;
  return (
    <ChartPanel name="Spending trend" type="trend-panel">
      <div className="gc-line">
        <h2>
          <ChartNoAxesColumn />
          Spending trend
        </h2>
        <Choice
          compact
          label="Chart type"
          value={mode}
          change={choose}
          options={["Trend", "Monthly", "Pace", "By category"].map((v) => [v, v])}
        />
      </div>
      {mode !== "By category" && (
        <div className="gc-segments">
          {["spend", "cashNet", "cashback"].map((k, i) => (
            <button key={k} aria-pressed={metric === k} onClick={() => set(k)}>
              {["Gross", "Net", "Cashback"][i]}
            </button>
          ))}
        </div>
      )}
      {hidden ? (
        <p>Amounts hidden</p>
      ) : mode === "Pace" ? (
        <>
          <Spark wide values={comparison.a} prior={comparison.comparable ? comparison.b : []} />
          <div className="gc-line">
            <b>
              {monthLabel(end)} · {format(comparison.a.at(-1))}
            </b>
            <small>
              {comparison.comparable
                ? "Dashed · " +
                  monthLabel(comparison.previous) +
                  " through day " +
                  comparison.limit +
                  " · " +
                  format(comparison.b.at(-1))
                : "No comparable payments"}
            </small>
          </div>
        </>
      ) : (
        <>
          {mode === "Trend" ? (
            <ZoomArea {...{ series, values, average, mean }} />
          ) : (
            <div className="gc-bars">
              {average && mode === "Monthly" && (
                <div className="gc-mean" style={{ bottom: ((mean - low) / span) * 100 + "%" }} />
              )}
              {series.map((m, i) => {
                const stacked = mode === "By category",
                  n = stacked ? m.spend : values[i];
                return (
                  <div
                    className="gc-col"
                    key={m.month}
                    tabIndex={0}
                    aria-label={monthLabel(m.month) + " · " + format(n)}
                  >
                    <div className="gc-track">
                      <i
                        style={{
                          height:
                            (Math.abs(n) / (stacked ? Math.max(1, ...series.map((x) => x.spend)) : span)) *
                              100 +
                            "%",
                          bottom: stacked ? "0" : ((Math.min(0, n) - low) / span) * 100 + "%",
                        }}
                      >
                        {stacked &&
                          m.groups.map((g) => (
                            <span
                              key={g.name}
                              style={{
                                flex: g.spend,
                                background: colors[categories.indexOf(g.name) % colors.length],
                              }}
                            />
                          ))}
                      </i>
                    </div>
                    <span>{monthLabel(m.month).split(" ")[0]}</span>
                    <div className="gc-tip">
                      {monthLabel(m.month)} · {format(n)}
                      {stacked &&
                        m.groups.map((g) => (
                          <div key={g.name}>
                            {g.name} · {format(g.spend)}
                          </div>
                        ))}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {mode === "By category" && (
            <div className="gc-legend">
              {categories.map((c, i) => (
                <small key={c}>
                  <i style={{ background: colors[i % colors.length] }} />
                  {c}
                </small>
              ))}
            </div>
          )}
          <div className="gc-line">
            <small>
              {monthLabel(series[0].month)} – {monthLabel(end)}
            </small>
            {mode !== "By category" && (
              <button aria-pressed={average} onClick={() => toggle(!average)}>
                {average ? "Hide average · " + format(mean) : "Show average"}
              </button>
            )}
          </div>
        </>
      )}
      <button className="gc-link" onClick={() => go("Year recap",{year:end.slice(0,4)})}>
        Year recap <ArrowUpRight size={15} />
      </button>
    </ChartPanel>
  );
}
function Mix({ items, open, paidBack }) {
  const [hover, highlight] = useState(null);
  const { format, percent, hidden } = useMoney();
  const [view, set] = useState("Categories");
  const totals = summarize(items);
  const groups = breakdown(items, "category"),
    slices = groups.slice(0, 5);
  if (groups.length > 5)
    slices.push({ name: "Other categories", spend: groups.slice(5).reduce((n, g) => n + g.spend, 0) });
  const ranges = [0, 50000, 200000, 500000, Infinity];
  const distribution = ranges.slice(1).map((max, i) => ({
    ...summarize(items.filter((r) => transaction(r).spend >= ranges[i] && transaction(r).spend < max)),
    name: ["Under ₹500", "₹500 to under ₹2,000", "₹2,000 to under ₹5,000", "₹5,000+"][i],
  }));
  const list = view === "Sizes" ? distribution : slices;
  function select(i) {
    if (view === "Sizes")
      open(null, i, {
        min: String(ranges[i] / 100),
        max: i === 3 ? "" : String((ranges[i + 1] - 1) / 100),
      });
    else open(list[i].name, i);
  }
  const flow = [totals.spend, totals.net, totals.cashNet, ...(paidBack ? [totals.cashNet-paidBack] : [])];
  const min = Math.min(0, ...flow),
    span = Math.max(0, ...flow) - min || 1;
  return (
    <ChartPanel name="Spending mix" type="mix-panel">
      <div className="gc-line">
        <h2>Spending mix</h2>
        <Choice
          compact
          label="Breakdown"
          value={view}
          change={set}
          options={["Categories", "Treemap", "Sizes", "Waterfall"].map((v) => [v, v])}
        />
      </div>
      {hidden ? (
        <p>Amounts hidden</p>
      ) : view === "Waterfall" ? (
        ["Gross spend", "Cashback", "Refunds", ...(paidBack ? ["Paid Back"] : []), "Net spend"].map((label, i) => {
          const a = i === 0 || i === flow.length ? 0 : flow[i - 1],
            b = flow[Math.min(flow.length-1, i)];
          return (
            <div className="gc-flow" key={label}>
              <div className="gc-line">
                <span>{label}</span>
                <b>{format(b - a)}</b>
              </div>
              <i
                style={{
                  marginLeft: ((Math.min(a, b) - min) / span) * 100 + "%",
                  width: (Math.abs(a - b) / span) * 100 + "%",
                  background: colors[i],
                }}
              />
            </div>
          );
        })
      ) : view === "Treemap" ? (
        <div className="gc-map">
          {[slices.slice(0, 2), slices.slice(2)].map((bucket, j) => (
            <div key={j} style={{ flex: bucket.reduce((n, g) => n + g.spend, 0) }}>
              {bucket.map((g, i) => (
                <button
                  key={g.name}
                  title={g.name + " " + format(g.spend)}
                  style={{ flex: g.spend, background: colors[j * 2 + i] }}
                  onClick={() => open(g.name, j * 2 + i)}
                >
                  {g.name}
                  <br />
                  {percent(g.spend, totals.spend)}
                </button>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="mix-body">
            <Ring
              highlight={highlight}
              select={select}
              list={list}
              total={totals.spend}
              hover={hover}
              count={view === "Sizes" ? totals.count : groups.length}
              caption={view === "Sizes" ? "Purchases" : groups.length === 1 ? "Category" : "Categories"}
            />
            <div className="mix-list">
              {list.map((g, i) => (
                <button
                  className="gc-mix"
                  onMouseEnter={() => highlight(i)}
                  onMouseLeave={() => highlight(null)}
                  onFocus={() => highlight(i)}
                  onBlur={() => highlight(null)}
                  key={i}
                  onClick={() => select(i)}
                >
                  <i style={{ background: colors[i] }} />
                  <span>
                    {g.name}
                    {view === "Sizes" ? " · " + g.count : ""}
                  </span>
                  <b>{format(g.spend)}</b>
                  <small>{percent(g.spend, totals.spend)}</small>
                </button>
              ))}
            </div>
          </div>
        </>
      )}
    </ChartPanel>
  );
}
export default function Charts({ items, paidBack, series, matching, asOf, go, drill, inspect }) {
  function open(name, i, options) {
    const categories =
      i === 5
        ? breakdown(items, "category")
            .slice(5)
            .map((g) => g.name)
        : [name];
    if (options) drill(options);
    else inspect({ name, criteria: { category: categories.map((c) => (c === "—" ? "Unspecified" : c)) } });
  }
  return (
    <div className="gc-grid">
      <Trend series={series} rows={matching} asOf={asOf} go={go} />
      <Mix paidBack={paidBack} items={items} open={open} />
    </div>
  );
}
