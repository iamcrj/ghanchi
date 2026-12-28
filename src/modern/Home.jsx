import { useState, useEffect, useRef } from "react";
import { animate, useReducedMotion } from "motion/react";
import { ArrowDown, ArrowUp, Settings2, ArrowUpRight, Wallet, Receipt, Gift, Undo2 } from "lucide-react";
import { useMoney, useSetting } from "../preferences";
import { breakdown, summarize, transaction } from "../analytics";
import { monthLabel } from "../reports";
import { dimensions } from "../explorer";
import TransactionIcon from "../TransactionIcon";
import { BreakdownCard } from "../BreakdownCard";
import { Sheet, Choice } from "./Controls";
import Charts, { Spark } from "./Charts";
import { pace, monthsBack, recent, ledgerFilters } from "./data";

const sections = ["Charts", "Breakdowns", "Transactions"];
const metrics = { cashNet: "Net spend", spend: "Gross spend", cashback: "Cashback", refunds: "Refunds" };
const icons = { cashNet: Receipt, spend: Wallet, cashback: Gift, refunds: Undo2 };
const defaults = { order: sections, hide: [], metric: "cashNet", category: "", payment: "", name: "" };
function Amount({ value }) {
  const { format, hidden } = useMoney(),
    el = useRef(null),
    last = useRef(value),
    reduce = useReducedMotion();
  useEffect(() => {
    const start = last.current;
    last.current = hidden ? null : value;
    if (hidden || reduce || start === null || start === value) return;
    const node = el.current;
    const control = animate(start, value, {
      duration: 0.38,
      onUpdate: (n) => (node.textContent = format(Math.round(n))),
    });
    return () => control.stop();
  }, [value, format, hidden, reduce]);
  return (
    <strong key={hidden ? "masked" : "visible"} ref={el}>
      {format(value)}
    </strong>
  );
}
function Custom({ prefs: p, save, rows, close }) {
  const update = (patch) => save({ ...p, ...patch });
  function move(i, j) {
    const order = [...p.order];
    order.splice(j, 0, ...order.splice(i, 1));
    update({ order });
  }
  return (
    <Sheet title="Customise overview" close={close}>
      <div className="gc-form">
        <Choice
          label="Primary metric"
          value={p.metric}
          options={Object.entries(metrics)}
          change={(metric) => update({ metric })}
        />
        <input
          placeholder="Name for greeting (optional)"
          aria-label="Greeting name"
          value={p.name}
          onChange={(e) => update({ name: e.target.value })}
        />
        {["category", "payment"].map((k) => (
          <Choice
            key={k}
            label={"Favourite " + dimensions[k].toLowerCase()}
            value={p[k]}
            options={[["", "None"], ...breakdown(rows, k).map((g) => [g.name, g.name])]}
            change={(v) => update({ [k]: v })}
          />
        ))}
        {p.order.map((name, i) => (
          <div className="gc-line" key={name}>
            <label>
              <input
                type="checkbox"
                checked={!p.hide.includes(name)}
                onChange={(e) =>
                  update({ hide: e.target.checked ? p.hide.filter((v) => v !== name) : [...p.hide, name] })
                }
              />{" "}
              {name}
            </label>
            <div>
              <button
                className="gc-icon"
                aria-label={"Move " + name + " up"}
                disabled={!i}
                onClick={() => move(i, i - 1)}
              >
                <ArrowUp size={16} />
              </button>
              <button
                className="gc-icon"
                aria-label={"Move " + name + " down"}
                disabled={i === 2}
                onClick={() => move(i, i + 1)}
              >
                <ArrowDown size={16} />
              </button>
            </div>
          </div>
        ))}
        <div className="gc-line">
          <button onClick={() => save(defaults)}>Restore defaults</button>
          <button className="gc-primary" onClick={close}>
            Done
          </button>
        </div>
      </div>
    </Sheet>
  );
}
function Activity({ rows, filtered, open }) {
  const [limit, set] = useState(10);
  const { format, percent } = useMoney();
  return (
    <section className="gc-box">
      <div className="gc-line">
        <h2>Transactions</h2>
        <button className="gc-link" onClick={open}>
          {filtered ? "Matching history" : "Latest 30 days"} <ArrowUpRight size={16} />
        </button>
      </div>
      {rows.slice(0, limit).map((r, i) => {
        const t = transaction(r);
        return (
          <details key={i}>
            <summary className="gc-entry">
              <TransactionIcon row={r} />
              <span>
                <b>{r.merchant || r.description}</b>
                <small>
                  {r.date} · {r.subType || r.category}
                </small>
              </span>
              <span>
                <b>{format(t.spend)}</b>
                <small>
                  {format(t.cashback)} back · {percent(t.cashback, t.spend)}
                </small>
                <small>Net {format(t.cashNet)}</small>
              </span>
            </summary>
            <div className="gc-details">
              {r.category} · {r.subType} · {r.payment}
              <p>{r.notes || r.description}</p>Refunds {format(t.refunds)}
            </div>
          </details>
        );
      })}
      {limit < rows.length && (
        <button className="gc-link" onClick={() => set(limit + 10)}>
          Show more ↓
        </button>
      )}
    </section>
  );
}
export default function Home({ rows, items, matching, filters, tools, go, update }) {
  const [p, save] = useSetting("homeLayout", defaults),
    [custom, show] = useState(false);
  const { format, percent, hidden } = useMoney();
  const totals = summarize(items),
    key = p.metric,
    month = filters.month || rows[0]?.date.slice(0, 7);
  const series = monthsBack(matching, month),
    trend = pace(matching, month, rows[0]?.date, key);
  const filtered = Object.values(filters).some(Boolean);
  const sources = breakdown(items, "payment");
  const drill = (extra) => go("Transactions", ledgerFilters(filters, extra));
  const open = (k) =>
    drill({
      start: !filtered ? rows.at(-1)?.date : "",
      status: k === "cashback" ? "earned" : k === "refunds" ? "refunds" : "all",
    });
  const groups = [
    ["overview", "Category", breakdown(items, "category"), "category"],
    ["cards", "Payment source", sources, "payment"],
    ["layers", "Subcategory", breakdown(items, "subType"), "subType"],
    [
      "reward",
      "Cashback by payment source",
      sources.filter((g) => g.cashback).sort((a, b) => b.cashback - a.cashback),
      "payment",
    ],
  ];
  const blocks = {
    Charts: <Charts {...{ items, matching, series, go, drill }} asOf={rows[0]?.date} />,
    Breakdowns: (
      <div className="gc-grid even">
        {groups.map(([icon, title, list, field], i) => (
          <BreakdownCard
            key={icon}
            icon={icon}
            title={title}
            groups={list}
            total={i === 3 ? totals.cashback : totals.spend}
            metric={i === 3 ? "cashback" : "spend"}
            onPick={(name) =>
              drill({ [field]: [name === "—" ? "Unspecified" : name], status: i === 3 ? "earned" : "all" })
            }
          />
        ))}
      </div>
    ),
    Transactions: (
      <Activity
        key={JSON.stringify(filters)}
        rows={filtered ? items : recent(items, rows[0]?.date)}
        filtered={filtered}
        open={() => drill({})}
      />
    ),
  };
  return (
    <>
      {p.name && <h2>Welcome, {p.name}</h2>}
      <div className="gc-line gc-toolbar">
        {tools}
        <button className="gc-icon" aria-label="Customise overview" onClick={() => show(true)}>
          <Settings2 size={18} />
        </button>
      </div>
      {custom && <Custom prefs={p} {...{ save, rows }} close={() => show(false)} />}
      {(p.category || p.payment) && (
        <div className="gc-tools">
          {["category", "payment"]
            .filter((k) => p[k])
            .map((k) => (
              <button
                key={k}
                className="gc-chip"
                aria-pressed={filters[k] === p[k]}
                onClick={() => update({ ...filters, [k]: filters[k] === p[k] ? "" : p[k] })}
              >
                ★ {p[k]}
              </button>
            ))}
        </div>
      )}
      {!items.length ? (
        <section className="gc-box">
          No matching expenses.{" "}
          <button onClick={() => update(Object.fromEntries(Object.keys(filters).map((k) => [k, ""])))}>
            Clear filters
          </button>
        </section>
      ) : (
        <>
          <section className="gc-hero">
            <div className="gc-line">
              <button onClick={() => open(key)}>
                {metrics[key]} <ArrowUpRight size={15} />
                <Amount value={totals[key]} />
              </button>
              {!hidden && <Spark values={series.map((m) => m[key])} />}
            </div>
            <div className="gc-caption">
              {totals.count} transactions{" "}
              {key === "cashback" && " · " + percent(totals.cashback, totals.spend) + " rate"}
            </div>
            {!hidden && trend?.ratio != null && (
              <div className="gc-caption">
                <b>
                  {trend.ratio > 0 ? "↑" : trend.ratio < 0 ? "↓" : "="}{" "}
                  {Math.abs(trend.ratio * 100).toFixed(1)}%
                </b>{" "}
                {monthLabel(month)} vs {monthLabel(trend.previous)} · days 1–{trend.limit}
              </div>
            )}
            <div className="gc-summary">
              {Object.entries(metrics)
                .filter(([k]) => k !== key)
                .map(([k, label]) => {
                  const Icon = icons[k];
                  return (
                    <button key={k} onClick={() => open(k)}>
                      <span>
                        <Icon size={15} />
                        {label}
                      </span>
                      <b>{format(totals[k])}</b>
                      {k === "cashback" && <small>{percent(totals.cashback, totals.spend)} rate</small>}
                    </button>
                  );
                })}
            </div>
          </section>
          {p.order
            .filter((n) => !p.hide.includes(n))
            .map((n) => (
              <div key={n}>{blocks[n]}</div>
            ))}
        </>
      )}
    </>
  );
}
