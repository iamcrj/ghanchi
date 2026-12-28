import { useState } from "react";
import { ChartNoAxesColumn, ArrowUpRight } from "lucide-react";
import { useMoney } from "../preferences";
import { monthLabel } from "../reports";
import { breakdown, summarize, transaction } from "../analytics";
import { Choice } from "./Controls";
import { pace } from "./data";

const colors = [
  "#6956ec",
  "#149f88",
  "#db843b",
  "#437cde",
  "#cd5081",
  "#858aa4",
  "#347777",
  "#9359c8",
  "#a67962",
  "#586182",
];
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
function Trend({ series, rows, asOf, go }) {
  const [metric, set] = useState("spend"),
    [mode, choose] = useState("Monthly"),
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
    <section className="gc-box">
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
          options={["Monthly", "Pace", "By category"].map((v) => [v, v])}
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
            {mode === "Monthly" && (
              <button aria-pressed={average} onClick={() => toggle(!average)}>
                {average ? "Hide average · " + format(mean) : "Show average"}
              </button>
            )}
          </div>
        </>
      )}
      <button className="gc-link" onClick={() => go("Year recap")}>
        Year recap <ArrowUpRight size={15} />
      </button>
    </section>
  );
}
function Mix({ items, open }) {
  const { format, percent, hidden } = useMoney();
  const [view, set] = useState("Categories");
  const totals = summarize(items);
  const groups = breakdown(items, "category"),
    slices = groups.slice(0, 5);
  if (groups.length > 5)
    slices.push({ name: "Other categories", spend: groups.slice(5).reduce((n, g) => n + g.spend, 0) });
  const ranges = [0, 50000, 200000, 500000, Infinity];
  const distribution = ranges
    .slice(1)
    .map((max, i) => ({
      ...summarize(items.filter((r) => transaction(r).spend >= ranges[i] && transaction(r).spend < max)),
      name: ["Under ₹500", "₹500 – ₹1,999", "₹2,000 – ₹4,999", "₹5,000+"][i],
    }));
  const list = view === "Sizes" ? distribution : slices;
  const flow = [totals.spend, totals.net, totals.cashNet];
  const min = Math.min(0, ...flow),
    span = Math.max(0, ...flow) - min || 1;
  return (
    <section className="gc-box">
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
        ["Gross spend", "Cashback", "Refunds", "Net spend"].map((label, i) => {
          const a = i === 0 || i === 3 ? 0 : flow[i - 1],
            b = flow[Math.min(2, i)];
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
          <div className="gc-strip">
            {list.map((g, i) => (
              <span key={i} style={{ flex: g.spend, background: colors[i] }} />
            ))}
          </div>
          {list.map((g, i) => (
            <button
              className="gc-mix"
              key={i}
              onClick={() =>
                view === "Sizes"
                  ? open(null, i, {
                      min: String(ranges[i] / 100),
                      max: i === 3 ? "" : String((ranges[i + 1] - 1) / 100),
                    })
                  : open(g.name, i)
              }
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
        </>
      )}
    </section>
  );
}
export default function Charts({ items, series, matching, asOf, go, drill }) {
  function open(name, i, options) {
    const categories =
      i === 5
        ? breakdown(items, "category")
            .slice(5)
            .map((g) => g.name)
        : [name];
    drill(options || { category: categories.map((c) => (c === "—" ? "Unspecified" : c)) });
  }
  return (
    <div className="gc-grid">
      <Trend series={series} rows={matching} asOf={asOf} go={go} />
      <Mix items={items} open={open} />
    </div>
  );
}
