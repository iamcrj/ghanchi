import { useState } from "react";
import { Star, ChevronLeft, ChevronRight } from "lucide-react";
import { monthOf, summarize, breakdown } from "../analytics";
import { comparison, daysIn, monthLabel, shiftMonth } from "../reports";
import { opportunities } from "../explorer";
import { useMoney, useSetting } from "../preferences";
import { Choice, Swipe } from "./Controls";
import { monthsBack } from "./data";
import { Spark } from "./Charts";

export function Wallet({ entries, rows, wallet, current, setSelected, favorite, pin, go, month, children }) {
  const [compare, set] = useState("");
  const { format, percent, hidden } = useMoney();
  const index = wallet.findIndex((c) => c.name === current.name);
  const other = wallet.filter((c) => c.name !== current.name);
  const name = other.find((c) => c.name === compare)?.name || other[0]?.name;
  const second = summarize(entries.filter((r) => (r.payment || "—") === name));
  const estimates = opportunities(
    entries.filter((r) => r.payment === current.name),
    rows,
  );
  const next = (delta) => setSelected(wallet[(index + delta + wallet.length) % wallet.length].name);
  const starred = favorite === current.name;
  const theme = [...current.name].reduce((v, c) => v + c.charCodeAt(0), 0) % 4;
  return (
    <div className="gc-wallet">
      <Swipe className={"gc-face theme" + theme} left={() => next(1)} right={() => next(-1)}>
        <div key={current.name}>{children}</div>
      </Swipe>
      <div className="gc-line">
        <button className="gc-icon" aria-label="Previous card" onClick={() => next(-1)}>
          <ChevronLeft />
        </button>
        <button className="gc-chip" aria-pressed={starred} onClick={() => pin(starred ? "" : current.name)}>
          <Star size={16} fill={starred ? "currentColor" : "none"} />{" "}
          {starred ? "Favourite" : "Set favourite"}
        </button>
        <small>
          {index + 1} / {wallet.length}
        </small>
        <button className="gc-icon" aria-label="Next card" onClick={() => next(1)}>
          <ChevronRight />
        </button>
      </div>
      {!!name && (
        <details className="gc-box">
          <summary>Compare payment sources</summary>
          <Choice
            label="Compare with"
            value={name}
            options={other.map((c) => [c.name, c.name])}
            change={set}
          />
          <div className="gc-compare">
            <span>Metric</span>
            <b>{current.name}</b>
            <b>{name}</b>
          </div>
          {Object.entries({
            spend: "Gross",
            cashback: "Cashback",
            rate: "Rate",
            cashNet: "Net",
            count: "Purchases",
          }).map(([key, title]) => (
            <div className="gc-compare" key={key}>
              <span>{title}</span>
              {[current, second].map((c, i) => (
                <b key={i}>
                  {key === "count" ? c.count : key === "rate" ? percent(c.cashback, c.spend) : format(c[key])}
                </b>
              ))}
            </div>
          ))}
        </details>
      )}
      {!hidden && !!estimates.length && (
        <section className="gc-box">
          <h2>Estimated cashback gap</h2>
          {estimates.slice(0, 3).map((g) => (
            <button
              className="gc-line"
              key={g.name}
              onClick={() =>
                go("Transactions", { payment: [current.name], subType: [g.name], period: month })
              }
            >
              <span>
                {g.name} · {g.leaders[0].name}
                <small>Historical rate {percent(g.leaders[0].cashback, g.leaders[0].spend)}</small>
              </span>
              <b>{format(g.extra)}</b>
            </button>
          ))}
          <small>Based on at least three purchases per source. Offers and caps may vary.</small>
        </section>
      )}
    </div>
  );
}

export function Feed({ rows, month, latest, go }) {
  const { format, hidden } = useMoney();
  const { increase, prior, limit } = comparison(rows, month, latest);
  const items = rows.filter((r) => monthOf(r) === month);
  const chance = opportunities(items, rows)[0];
  if (!items.length || hidden) return null;
  const name = breakdown(
    items.filter((r) => r.merchant),
    "merchant",
  ).sort((a, b) => b.count - a.count)[0]?.name;
  return (
    <div className="gc-feed">
      {!!prior.count && increase?.change > 0 && (
        <button
          className="gc-box"
          onClick={() =>
            go("Transactions", {
              period: month,
              category: [increase.name],
              end: month + "-" + String(Math.min(daysIn(month), limit)).padStart(2, "0"),
            })
          }
        >
          <small>Largest increase</small>
          <b>
            {increase.name} · +{format(increase.change)}
          </b>
          vs {monthLabel(shiftMonth(month, -1))} {limit < 31 ? "through day " + limit : ""} ↗
        </button>
      )}
      {chance && (
        <button className="gc-box" onClick={() => go("Cards")}>
          <small>Estimated cashback gap</small>
          <b>
            {chance.name} · {format(chance.extra)}
          </b>
          Compare historical rates ↗
        </button>
      )}
      {name && (
        <button className="gc-box" onClick={() => go("Transactions", { period: month, merchant: [name] })}>
          <small>Most visited · six-month trend</small>
          <b>{name} ↗</b>
          <Spark
            values={monthsBack(
              rows.filter((r) => r.merchant === name),
              month,
            ).map((g) => g.spend)}
          />
        </button>
      )}
    </div>
  );
}

export function Schedule({ active, asOf }) {
  const [month, set] = useState(asOf.slice(0, 7)),
    [day, pick] = useState("");
  const [confirmed, save] = useSetting("confirmedPayments", []);
  const { format } = useMoney();
  const list = active
    .flatMap((b) => [
      ...b.history.map((r) => ({
        name: b.name,
        date: r.date,
        paid: true,
        amount: Math.round(r.amount * 100),
      })),
      ...(b.due ? [{ name: b.name, date: b.due, amount: b.amount }] : []),
    ])
    .filter((r) => r.date.startsWith(month))
    .sort((a, b) => a.date.localeCompare(b.date));
  const move = (d) => {
    set(shiftMonth(month, d));
    pick("");
  };
  return (
    <details className="gc-schedule">
      <summary>Payment calendar</summary>
      <div className="gc-line">
        <button className="gc-icon" aria-label="Previous month" onClick={() => move(-1)}>
          <ChevronLeft />
        </button>
        <button onClick={() => pick("")}>{monthLabel(month)} · All dates</button>
        <button className="gc-icon" aria-label="Next month" onClick={() => move(1)}>
          <ChevronRight />
        </button>
      </div>
      <div className="gc-calendar">
        {["S", "M", "T", "W", "T", "F", "S"].map((v, i) => (
          <small key={i}>{v}</small>
        ))}
        {Array.from({ length: daysIn(month) }, (_, i) => {
          const date = month + "-" + String(i + 1).padStart(2, "0");
          return (
            <button
              key={date}
              style={{ gridColumn: i ? undefined : new Date(date).getUTCDay() + 1 }}
              disabled={!list.some((r) => r.date === date)}
              aria-pressed={day === date}
              onClick={() => pick(date === day ? "" : date)}
            >
              {i + 1}
            </button>
          );
        })}
      </div>
      {!list.length && <p>No recorded or expected payments for this month.</p>}
      {list
        .filter((r) => !day || r.date === day)
        .map((r, i) => {
          const days = (Date.parse(r.date) - Date.parse(asOf)) / 86400000;
          const yes = confirmed.includes(r.name);
          return (
            <div className="gc-line gc-event" key={i}>
              <div>
                {r.date} · {r.name}
                <small>
                  {r.paid
                    ? "Paid"
                    : days < 0
                      ? "Check payment"
                      : days === 0
                        ? "Expected today"
                        : "Expected in " + days + " days"}{" "}
                  · {yes ? "Confirmed recurring" : "Detected pattern"}
                </small>
                <button
                  onClick={() => save(yes ? confirmed.filter((n) => n !== r.name) : [...confirmed, r.name])}
                >
                  {yes ? "Undo confirmation" : "Confirm recurring"}
                </button>
              </div>
              <b>{format(r.amount)}</b>
            </div>
          );
        })}
    </details>
  );
}
