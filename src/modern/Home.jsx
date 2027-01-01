import { yearWindow, comparableRows } from "../periods";
import MerchantLink from "./MerchantLink";
import { BackAmount, ReturnBreakdown, CashbackSummary } from "../TransactionReturns";
import RowSummary from "./RowActions";
import MonthlyStory from "./MonthlyStory";
import { useState } from "react";
import Amount from "./Amount";
import {
  ArrowUpRight,
  ArrowDownRight,
  ChevronRight,
  CalendarDays,
  Wallet,
  Receipt,
  HandCoins,
  Gift,
  Undo2,
} from "lucide-react";
import { useMoney } from "../preferences";
import { reportRows, breakdown, summarize, transaction } from "../analytics";
import { monthLabel } from "../reports";
import TransactionIcon from "../TransactionIcon";
import { BreakdownCard } from "../BreakdownCard";
import { Sheet, Choice } from "./Controls";
import walletArt from "./wallet-art.svg";
import Charts from "./Charts";
import { matchingCredits, periodRows, pace, monthsBack, recent, ledgerFilters, categoryChanges, recapMonth } from "./data";

const sections = ["Monthly recap", "Charts", "Breakdowns", "Transactions"];
const metrics = { cashNet: "Net spend", spend: "Gross spend", cashback: "Cashback", refunds: "Refunds", paidBack: "Paid Back" };
const icons = { cashNet: Receipt, spend: Wallet, cashback: Gift, refunds: Undo2, paidBack: HandCoins };
function SummaryCards({totals,open}) {
  const {percent, hidden} = useMoney();
  return (
    <div className="totals-row">
      {Object.entries(metrics)
        .filter(([k]) => k !== "cashNet" && (k !== "paidBack" || totals.paidBack > 0))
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
          <details key={r.txnId || i}>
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
export default function Home({ rows, items, matching, credits, filters, go, update }) {
  const [detail, inspect] = useState(null);
  const [groupBy, group] = useState(0);
  const { format, percent, hidden } = useMoney();
  const payments = periodRows(credits,filters);
  const history = reportRows(matching,credits);
  const period = reportRows(items,payments);
  const totals = summarize(period),
    key = "cashNet",
    month = filters.month || (filters.year ? items[0] : rows[0])?.date.slice(0, 7);
  const recap = recapMonth(filters.month || items[0]?.date.slice(0, 7), rows[0]?.date);
  const series = monthsBack(history, month),
    trend = pace(history, month, rows[0]?.date, key);
  const yoy = yearWindow(filters.month || filters.year, rows.at(-1)?.date, rows[0]?.date);
  const prior = yoy && summarize(comparableRows(history,yoy.previousStart,yoy.previousEnd));
  const current = yoy && summarize(comparableRows(history,yoy.start,yoy.end));
  const filtered = Object.keys(filters).some(k => k !== "year" && filters[k]);
  const sources = breakdown(items, "payment");
  const drill = (extra) => go("Transactions", ledgerFilters(filters, extra));
  const open = (k) => k === "paidBack" ? go("Paid Back") :
    drill({
      explicit: true,
      status: k === "cashback" ? "earned" : k === "refunds" ? "refunds" : "all",
    });
  const groups = [
    ["overview", "Category", breakdown(period, "category"), "category"],
    ["cards", "Payment source", sources, "payment"],
    ["layers", "Subcategory", breakdown(period, "subType"), "subType"],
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
  const detailTotal = summarize(detailRows, matchingCredits(payments, detail?.criteria || {}));
  const blocks = {
    "Monthly recap": <MonthlyStory key={recap} rows={history} month={recap} {...{go,drill}}/>,
    Charts: <Charts {...{ items, matching:history, series, go, drill, inspect, paidBack:totals.paidBack }} asOf={rows[0]?.date} />,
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
      {!items.length && payments.length ? (
        <section className="gc-box">
          <h2>Net spend · {format(totals.cashNet)}</h2>
          <SummaryCards totals={totals} open={open}/>
        </section>
      ) : !rows.length ? (
        <section className="gc-box">
          <h2>No expenses yet</h2>
          <button className="gc-link" onClick={()=>go("Transactions")}>Transactions <ArrowUpRight size={16}/></button>
        </section>
      ) : !items.length ? (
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
            <SummaryCards totals={totals} open={open}/>
          </section>
          {detail && (
            <Sheet title={detail.compare ? "What changed" : detail.name} close={() => inspect(null)}>
              {detail.compare && trend ? (
                <Drivers {...{ trend, month, matching:history }} metric={key} open={(params) => drill(params)} />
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
                    {!!detailTotal.paidBack && <> · {format(detailTotal.paidBack)} Paid Back</>}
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
            {sections.map(n => <div key={n} data-block={n}>{blocks[n]}</div>)}
          </div>
        </>
      )}
    </>
  );
}

function Drivers({ trend, month, matching, metric, open }) {
  const { format } = useMoney();
  const through = String(trend.limit).padStart(2, "0");
  const bounds = m => ({period:"", start:m+"-01", end:m+"-"+through});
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
          <button key={m} onClick={() => open(bounds(m))}>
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
              ...bounds(delta < 0 ? trend.previous : month),
              category: [name === "—" ? "Unspecified" : name],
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
