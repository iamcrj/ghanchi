import { yearWindow, comparableRows } from "../periods";
import MerchantLink from "./MerchantLink";
import { BackAmount, ReturnBreakdown, CashbackSummary } from "../TransactionReturns";
import RowSummary from "./RowActions";
import MonthlyStory from "./MonthlyStory";
import { useState } from "react";
import Amount from "./Amount";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  ArrowDownRight,
  ChevronRight,
  CalendarDays,
  Wallet,
  Receipt,
  Gift,
  Undo2,
} from "lucide-react";
import { useMoney, useSetting } from "../preferences";
import { breakdown, summarize, transaction } from "../analytics";
import { monthLabel } from "../reports";
import { dimensions } from "../explorer";
import TransactionIcon from "../TransactionIcon";
import { BreakdownCard } from "../BreakdownCard";
import { Sheet, Choice } from "./Controls";
import walletArt from "./wallet-art.svg";
import Charts from "./Charts";
import { pace, monthsBack, recent, ledgerFilters, categoryChanges, recapMonth } from "./data";

const sections = ["Monthly recap", "Charts", "Breakdowns", "Transactions"];
const metrics = { cashNet: "Net spend", spend: "Gross spend", cashback: "Cashback", refunds: "Refunds" };
const icons = { cashNet: Receipt, spend: Wallet, cashback: Gift, refunds: Undo2 };
const defaults = { order: sections, hide: [], metric: "cashNet", category: "", payment: "", name: "" };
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
                disabled={i === p.order.length - 1}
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
function Activity({ rows, filtered, open, go, title = "Transactions" }) {
  const [limit, set] = useState(10);
  const { format } = useMoney();
  return (
    <section className="gc-box">
      <div className="gc-line">
        <h2>{title}</h2>
        <button className="gc-link" onClick={open}>
          {filtered ? "View all" : "Latest 30 days"} <ArrowUpRight size={16} />
        </button>
      </div>
      {rows.slice(0, limit).map((r, i) => {
        const t = transaction(r);
        return (
          <details key={i}>
            <RowSummary row={r} open={params=>go("Transactions",params)} className="gc-entry">
              <TransactionIcon row={r} />
              <span>
                <b>{r.merchant || r.description}</b>
                <small>
                  {r.date} · {r.subType || r.category}
                </small>
              </span>
              <span>
                <b>{format(t.spend)}</b>
                <small><BackAmount item={t}/></small>
                <small>Net {format(t.cashNet)}</small>
              </span>
            </RowSummary>
            <div className="gc-details">
              {r.category} · {r.subType} · {r.payment}
              <p>{r.notes || r.description}</p>
              <ReturnBreakdown item={t}/>
              <MerchantLink row={r}/>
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
export default function Home({ rows, items, matching, filters, custom, close, go, update }) {
  const [prefs, save] = useSetting("homeLayout", defaults);
  const p = {...prefs, order:[...prefs.order,...sections.filter(n=>!prefs.order.includes(n))]};
  const [detail, inspect] = useState(null);
  const [groupBy, group] = useState(0);
  const { format, percent, hidden } = useMoney();
  const totals = summarize(items),
    key = p.metric,
    month = filters.month || (filters.year ? items[0] : rows[0])?.date.slice(0, 7);
  const recap = recapMonth(filters.month || items[0]?.date.slice(0, 7), rows[0]?.date);
  const series = monthsBack(matching, month),
    trend = pace(matching, month, rows[0]?.date, key);
  const yoy = yearWindow(filters.month || filters.year, rows.at(-1)?.date, rows[0]?.date);
  const prior = yoy && summarize(comparableRows(matching,yoy.previousStart,yoy.previousEnd));
  const current = yoy && summarize(comparableRows(matching,yoy.start,yoy.end));
  const filtered = Object.keys(filters).some(k => k !== "year" && filters[k]);
  const sources = breakdown(items, "payment");
  const drill = (extra) => go("Transactions", ledgerFilters(filters, extra));
  const open = (k) =>
    drill({
      start: !filtered && !filters.year ? rows.at(-1)?.date : "",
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
  const [icon, title, list, field] = groups[groupBy];
  const detailRows = detail?.criteria
    ? items.filter((r) =>
        Object.entries(detail.criteria).every(([k, values]) =>
          k === "status"
            ? values !== "earned" || r.cashback > 0
            : values.includes(!r[k] || r[k] === "—" ? "Unspecified" : r[k]),
        ),
      )
    : [];
  const detailTotal = summarize(detailRows);
  const blocks = {
    "Monthly recap": <MonthlyStory key={recap} rows={matching} month={recap} {...{go,drill}}/>,
    Charts: <Charts {...{ items, matching, series, go, drill, inspect }} asOf={rows[0]?.date} />,
    Breakdowns: (
      <section className="explorer gc-box">
        <div className="gc-line">
          <h2>Breakdown</h2>
          <Choice
            compact
            label="Group spending by"
            value={groupBy}
            change={group}
            options={groups.map((g, i) => [i, g[1]])}
          />
        </div>
        {groupBy === 3 && <CashbackSummary total={totals}/>}
        <BreakdownCard
          key={icon}
          icon={icon}
          title={title}
          groups={list}
          total={groupBy === 3 ? totals.cashback : totals.spend}
          metric={groupBy === 3 ? "cashback" : "spend"}
          onPick={(name) =>
            inspect({
              name,
              criteria: {
                [field]: [name === "—" ? "Unspecified" : name],
                status: groupBy === 3 ? "earned" : "all",
              },
            })
          }
        />
      </section>
    ),
    Transactions: (
      <Activity go={go}
        key={JSON.stringify(filters)}
        rows={filtered ? items : recent(items, items[0]?.date)}
        filtered={filtered || !!filters.year}
        open={() => drill({})}
      />
    ),
  };
  return (
    <>
      {p.name && <h2>Welcome, {p.name}</h2>}
      {custom && <Custom prefs={p} {...{ save, rows }} close={close} />}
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
          <section className="vista">
            <div className="vista-art">
              <img className="wallet-art" src={walletArt} alt="" width="480" height="300" />
              <div className="vista-copy">
                <button className="vista-total" onClick={() => open(key)}>
                  <span>
                    {metrics[key]} <ArrowUpRight size={16} />
                  </span>
                  <Amount value={totals[key]} />
                </button>
                <button className="vista-count" onClick={() => open("spend")}>
                  {totals.count.toLocaleString("en-IN")} {totals.count === 1 ? "transaction" : "transactions"}
                  {key === "cashback" && !hidden
                    ? " · " + percent(totals.cashback, totals.spend) + " cashback"
                    : ""}{" "}
                  <ChevronRight size={14} />
                </button>
                {!hidden && prior?.[key]>0 && current.count>0 && <button className="vista-change"
                  onClick={()=>go("Compare",{anchor:month,metric:key,filters,ranges:[[yoy.start,yoy.end],[yoy.previousStart,yoy.previousEnd]]})}>
                  <b>{current[key] < prior[key] ? "↓" : current[key] > prior[key] ? "↑" : ""} {percent(Math.abs(current[key]-prior[key]),prior[key])}</b>
                  vs same period last year <ChevronRight size={14}/>
                </button>}
                {!hidden && trend?.ratio != null && (
                  <button
                    title="See what changed"
                    className="vista-change"
                    onClick={() => inspect({ compare: true })}
                  >
                    <b>
                      {trend.ratio < 0 ? (
                        <ArrowDownRight size={15} />
                      ) : trend.ratio > 0 ? (
                        <ArrowUpRight size={15} />
                      ) : null}
                      {Math.abs(trend.ratio * 100).toFixed(1)}%
                    </b>
                    {monthLabel(month).split(" ")[0]} vs {monthLabel(trend.previous).split(" ")[0]} · days 1–
                    {trend.limit}
                    <ChevronRight size={14} />
                  </button>
                )}
              </div>
            </div>
            <div className="totals-row">
              {Object.entries(metrics)
                .filter(([k]) => k !== key)
                .map(([k, label]) => {
                  const Icon = icons[k];
                  return (
                    <button key={k} data-metric={k} onClick={() => open(k)}>
                      <i>
                        <Icon size={19} />
                      </i>
                      <span>
                        {label}{" "}
                        {k === "cashback" && !hidden && <em>{percent(totals.cashback, totals.spend)}</em>}
                      </span>
                      <b><Amount value={totals[k]} /></b>
                      <ArrowUpRight size={16} />
                    </button>
                  );
                })}
            </div>
          </section>
          {detail && (
            <Sheet title={detail.compare ? "What changed" : detail.name} close={() => inspect(null)}>
              {detail.compare && trend ? (
                <Drivers {...{ trend, month, matching }} metric={key} open={(params) => drill(params)} />
              ) : (
                <div className="detail-sheet">
                  <small>
                    {filters.month ? monthLabel(filters.month) : filters.year || "All time"} · {detailTotal.count}{" "}
                    transactions
                  </small>
                  <h2>{format(detailTotal.cashNet)} net</h2>
                  <p>
                    {format(detailTotal.spend)} gross · {format(detailTotal.cashback)} cashback ·{" "}
                    {format(detailTotal.refunds)} refunds
                  </p>
                  <CashbackSummary total={detailTotal}/>
                  <Activity go={go}
                    rows={detailRows}
                    filtered
                    title="Purchases"
                    open={() => drill(detail.criteria)}
                  />
                </div>
              )}
            </Sheet>
          )}
          <div className="overview-blocks">
            {p.order
              .filter((n) => !p.hide.includes(n))
              .map((n) => (
                <div key={n} data-block={n}>
                  {blocks[n]}
                </div>
              ))}
          </div>
        </>
      )}
    </>
  );
}

function Drivers({ trend, month, matching, metric, open }) {
  const { format } = useMoney();
  const through = String(trend.limit).padStart(2, "0");
  const changes = categoryChanges(matching, month, trend, metric);
  return (
    <div className="drivers">
      <small>
        {metrics[metric]} · days 1–{trend.limit}
      </small>
      <h2>
        {trend.change === 0
          ? "No overall change"
          : format(Math.abs(trend.change)) + (trend.change > 0 ? " more" : " less")}
      </h2>
      <div className="compare-pair">
        {[trend.previous, month].map((m, i) => (
          <button key={m} onClick={() => open({ period: m, end: m + "-" + through })}>
            <CalendarDays size={16} />
            {monthLabel(m)}
            <b>{format(i ? trend.a[trend.limit] : trend.b[trend.limit])}</b>
          </button>
        ))}
      </div>
      <h2>Change by category</h2>
      {changes.map(({ name, delta }) => (
        <button
          className="driver"
          key={name}
          onClick={() =>
            open({
              period: delta < 0 ? trend.previous : month,
              category: [name === "—" ? "Unspecified" : name],
              end: (delta < 0 ? trend.previous : month) + "-" + through,
            })
          }
        >
          <span>{name}</span>
          <b>
            {delta > 0 ? "+" : ""}
            {format(delta)}
          </b>
          <ArrowUpRight size={16} />
        </button>
      ))}
    </div>
  );
}
