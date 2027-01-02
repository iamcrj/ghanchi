import { ComparisonRow, Performance, RewardLink } from "./RewardViews";
import { cardDirectory, cycleDates, statements } from "./cardDetails.js";
import {
  CardRewards,
  CardViews,
  Statements,
  PaymentTypes,
} from "./modern/CardReports";
import { SelectField } from "./modern/Controls";
import { Wallet } from "./modern/Extras";
import { Activity, useState } from "react";
import { summarize } from "./analytics.js";
import {
  cardSuggestions,
  categoryRates,
  rankSources,
  rateOf,
  mostUsedCard,
} from "./cardStats.js";
import PeriodPicker from "./modern/PeriodPicker";
import { quickPeriod,periodLabel } from "./periods";
import { useMoney } from "./preferences.js";
import TransactionIcon from "./TransactionIcon.jsx";
import "./Cards.css";

const paths = {
  tap: "M4 10q1 2 0 4m4-7q3 5 0 10m4-12q5 7 0 14m4-16q7 9 0 18",
  chart: "M4 19V9m6 10V4m6 15v-7m5 7H2",
  layers: "m3 7 9-5 9 5-9 5zM3 12l9 5 9-5M3 17l9 5 9-5",
  reward: "M9 3q1 8 8 9-7 1-8 9-1-8-7-9 6-1 7-9ZM19 3v6m-3-3h6",
  cards: "M2 6h20v13H2zM2 10h20M6 15h4",
  month: "M4 5h16v16H4zM4 10h16M8 3v4m8-4v4",
  merchant:
    "M3 10l2-6h14l2 6M5 13v7h14v-7M3 10q3 5 6 0 3 5 6 0 3 5 6 0M10 20v-5h4v5",
  down: "m6 9 6 6 6-6",
};
function Glyph({ name }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}

const sourceName = (name) => (name === "—" ? "Unspecified" : name);
function Count({ value }) {
  return (
    <span className="cc-count">
      {value} {value === 1 ? "transaction" : "transactions"}
    </span>
  );
}

function Picker({ label, value, options, change }) {
  return (
    <label className="cc-picker">
      {label}
      <SelectField
        aria-label={label}
        value={value}
        onChange={(e) => change(e.target.value)}
      >
        {Object.entries(options).map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </SelectField>
    </label>
  );
}

function Segments({ label, options, value, change }) {
  return (
    <div className="cc-segments" role="group" aria-label={label}>
      {Object.entries(options).map(([key, text]) => (
        <button
          key={key}
          aria-pressed={value === key}
          onClick={() => change(key)}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

function Panel({ icon, title, children }) {
  return (
    <div className="cc-panel">
      <h2>
        <Glyph name={icon} />
        {title}
      </h2>
      {children}
    </div>
  );
}

function MoreRows({ items, render, size = 5 }) {
  const [expanded, toggle] = useState(false);
  return (
    <>
      {(expanded ? items : items.slice(0, size)).map(render)}
      {items.length > size && (
        <button
          className="cc-more"
          aria-expanded={expanded}
          onClick={() => toggle(!expanded)}
        >
          {expanded ? "Show less" : "Show all (" + items.length + ")"}{" "}
          <Glyph name="down" />
        </button>
      )}
    </>
  );
}

function CardFace({ card, detail, today, rows }) {
  const { format, percent } = useMoney();
  return (
    <div className="cc-face">
      <div className="cc-line">
        <strong>{sourceName(card.name)}</strong>
        <Glyph name="tap" />
      </div>
      <div className="cc-line">
        <div className="cc-chip" aria-hidden="true" />
        {detail && (
          <span>
            {detail.type}
            {detail.day &&
              " · Closes " +
                new Date(cycleDates(detail.day, today).end).toLocaleDateString(
                  "en-IN",
                  { day: "numeric", month: "short", timeZone: "UTC" },
                )}
          </span>
        )}
      </div>
      <span>
        Gross spend · <Count value={card.count} />
      </span>
      <b>{format(card.spend)}</b>
      <div className="cc-line">
        <div>
          Cashback
          <RewardLink title="Total cashback" rows={rows} initial="earned">
            <strong>{format(card.cashback)}</strong>
          </RewardLink>
        </div>
        <div>
          Total rate<strong>{percent(card.cashback, card.spend)}</strong>
        </div>
        <div>
          Net spend<strong>{format(card.cashNet)}</strong>
        </div>
      </div>
    </div>
  );
}

function Suggestions({ rows }) {
  const [minimum, setMinimum] = useState("3");
  const { percent } = useMoney();
  const suggestions = cardSuggestions(rows, Number(minimum));
  return (
    <Panel icon="reward" title="Which card to use">
      <div className="cc-guide-header">
        <p>
          Based on all recorded purchases. Known merchant bonuses are excluded.
          Cards without a listed rate use total recorded cashback.
        </p>
        <div>
          <div className="cc-meta">Purchases per card</div>
          <Segments
            label="Purchases per card"
            options={{ 1: "Any", 3: "3+", 5: "5+", 10: "10+" }}
            value={minimum}
            change={setMinimum}
          />
        </div>
      </div>
      {!suggestions.length && (
        <p>
          No matches. Each spending type needs at least two qualifying cards and
          some cashback. Try a lower minimum.
        </p>
      )}
      <div className="cc-guide">
        <MoreRows
          key={minimum}
          items={suggestions}
          size={4}
          render={({ name, leaders, compared }) => (
            <div className="cc-pick" key={name}>
              <TransactionIcon row={{ subType: name, category: "" }} />
              <div>
                <div>
                  Use <strong>{leaders.map((g) => g.name).join(" or ")}</strong>{" "}
                  for <strong>{name}</strong>
                </div>
                <div className="cc-meta">
                  {leaders.length > 1 ? (
                    "Tied highest rate"
                  ) : (
                    <Count value={leaders[0].count} />
                  )}{" "}
                  · {compared} cards compared
                </div>
              </div>
              <div className="cc-yield">
                <b>{percent(leaders[0].cashback, leaders[0].spend)}</b>cashback
              </div>
            </div>
          )}
        />
      </div>
    </Panel>
  );
}

function BestRates({ rows }) {
  const [category, setCategory] = useState("");
  const [subtype, setSubtype] = useState("");
  const [minimum, setMinimum] = useState("1");
  const { format, percent } = useMoney();
  const groups = categoryRates(rows, "category", 1);
  const selected =
    groups.find((g) => g.name === category) ||
    groups.find((g) => g.sources.length > 1 && g.sources[0].cashback) ||
    groups[0];
  const matches = rows.filter((row) => row.category === selected?.name);
  const children = categoryRates(matches, "subType", 1);
  const detail = children.find((g) => g.name === subtype);
  const sources =
    (detail || selected)?.sources.filter((g) => g.count >= Number(minimum)) ||
    [];
  const [best] = sources;
  const leaders = sources.filter((g) => rateOf(g) === rateOf(best));
  const label = detail?.name || selected?.name;
  const purchases = (source) =>
    matches.filter(
      (r) =>
        r.payment === source.name && (!detail || r.subType === detail.name),
    );
  return (
    <Panel icon="reward" title="Cashback comparison">
      {!selected ? (
        <p>No recorded card spend for this period.</p>
      ) : (
        <>
          <div className="cc-controls">
            <Picker
              label="Category"
              value={selected.name}
              change={(name) => {
                setCategory(name);
                setSubtype("");
              }}
              options={Object.fromEntries(groups.map((g) => [g.name, g.name]))}
            />
            <Picker
              label="Subcategory"
              value={detail?.name || ""}
              change={setSubtype}
              options={{
                "": "All",
                ...Object.fromEntries(children.map((g) => [g.name, g.name])),
              }}
            />
          </div>
          <div className="cc-minimum">
            <span>Minimum transactions per card</span>
            <Segments
              label="Minimum transactions per card"
              options={{ 1: "Any", 3: "3+", 5: "5+", 10: "10+" }}
              value={minimum}
              change={setMinimum}
            />
          </div>
          {!best ? (
            <p>No cards meet this minimum for {label}. Try a lower minimum.</p>
          ) : (
            <>
              <div className="cc-result">
                <div>
                  {sources.length === 1
                    ? "Only qualifying source"
                    : !best.cashback
                      ? "No cashback earned"
                      : leaders.length > 1
                        ? "Joint highest rate"
                        : "Highest cashback rate"}{" "}
                  · {label}
                </div>
                <div className="cc-line">
                  <strong>
                    {best.cashback || sources.length === 1
                      ? leaders.map((g) => g.name).join(" / ")
                      : "All qualifying cards"}
                  </strong>
                  <b>{percent(best.cashback, best.spend)}</b>
                </div>
                {leaders.length === 1 && (
                  <RewardLink
                    title={best.name + " · " + label}
                    rows={purchases(best)}
                    metric={purchases(best)[0]?.reward ? "issuer" : "cashback"}
                  >
                    <span>
                      {format(best.cashback)} earned on {format(best.spend)}{" "}
                      spent · <Count value={best.count} />
                    </span>
                  </RewardLink>
                )}
              </div>
              <div className="rw" key={category + ":" + subtype}>
                {sources.map((g) => (
                  <ComparisonRow key={g.name} source={g} rows={purchases(g)} />
                ))}
              </div>
              <p>
                Rates exclude known merchant bonuses and include purchases
                earning no cashback.
              </p>
            </>
          )}
        </>
      )}
    </Panel>
  );
}

const metrics = {
  spend: "Gross spend",
  count: "Transactions",
  cashback: "Cashback",
  rate: "Total cashback rate",
  cashNet: "Net spend",
};

export function Cards({
  rows,
  months,
  defaultMonth = "",
  onPeriod,
  go,
  cardDetails,
  initialSource,
  rememberSource,
}) {
  const [view, setView] = useState("Wallet");
  const cards = cardDirectory(cardDetails);
  const hasCycles = [...cards.values()].some((card) => card.day);
  const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Asia/Kolkata",
  });
  const { format, percent } = useMoney();
  const [period, setPeriod] = useState(null);
  const [selected, selectSource] = useState(initialSource || "");
  function setSelected(source) {
    selectSource(source);
    rememberSource?.(source);
  }
  const [order, setOrder] = useState("spend");
  const [span,setSpan]=useState("");
  const month = span ? "" : period ?? defaultMonth;
  const range=span && rows.length ? quickPeriod(span,rows[0].date) : null;
  const entries = rows.filter(r=>range ? r.date>=range.start && r.date<=range.end : r.date.startsWith(month));
  const scopedGo=range && go ? (name,params)=>go(name,name==="Transactions"?{...params,...range}:params) : go;
  const picker = (
    <PeriodPicker
      value={month}
      months={months}
      change={v=>{setSpan("");(onPeriod||setPeriod)(v)}}
      range={setSpan} windowLabel={span.toUpperCase()}
    />
  );
  const enabled = go && cards.size > 0;
  const activeView =
    !enabled || (view === "Statements" && !hasCycles) ? "Wallet" : view;
  const views = enabled && (
    <CardViews view={activeView} change={setView} hasCycles={hasCycles} />
  );
  const [offset, setOffset] = useState("0");
  const sources = rankSources(entries);
  const wallet = month || range ? rankSources(rows) : sources;
  const choice =
    wallet.find((g) => g.name === selected) ||
    mostUsedCard(sources, cards) ||
    wallet[0];
  if (!choice) return <p>No payment activity yet.</p>;
  const active = entries.filter((r) => (r.payment || "—") === choice.name);
  const current = { name: choice.name, ...summarize(active) };
  const detail = cards.get(current.name.trim().toLowerCase());
  const cycle =
    detail?.terms?.limit != null
      ? statements(rows, cards, today).find((c) => c.name === detail.name)
      : null;
  const rewards = (
    <CardRewards
      item={current}
      card={detail}
      cycle={cycle}
      rows={active}
      history={rows}
      today={today}
    />
  );
  const eligible = sources.filter((g) => g.spend && g.name !== "—");
  const top = (score) => [...eligible].sort((a, b) => score(b) - score(a))[0];
  const frequent = top((g) => g.count);
  const earned = top((g) => g.cashback);
  const highest = top(rateOf);
  return (
    <div className="cc">
      {views}
      {activeView === "Statements" && (
        <Statements {...{ rows, cards, go, today, offset, setOffset }} />
      )}
      {activeView === "By type" && (
        <PaymentTypes {...{ entries, cards, month, picker }} go={scopedGo} />
      )}
      <Activity mode={activeView === "Wallet" ? "visible" : "hidden"}>
        {enabled && (
          <button className="ds-action" onClick={() => go("Card assistant")}>
            Which card should I use? <Glyph name="cards" />
          </button>
        )}
        <div className="cc-controls">
          <Picker
            label="Payment source"
            value={current.name}
            change={setSelected}
            options={Object.fromEntries(
              wallet.map((g) => [g.name, sourceName(g.name)]),
            )}
          />
          {picker}
        </div>
        <div className="cc-grid">
          <div className="cc-stack">
            {go ? (
              <Wallet
                {...{
                  entries,
                  rows,
                  wallet,
                  current,
                  setSelected,
                  go:scopedGo,
                  month,
                  rewards,
                }}
              >
                <CardFace
                  rows={active}
                  card={current}
                  detail={detail}
                  today={today}
                />
              </Wallet>
            ) : (
              <CardFace rows={active} card={current} />
            )}
            {!go && rewards}
            <Panel icon="chart" title="Highlights across all sources">
              {[
                ["Most used", frequent, <Count value={frequent?.count} />],
                [
                  "Most cashback",
                  earned?.cashback ? earned : null,
                  format(earned?.cashback || 0),
                ],
                [
                  "Highest total rate",
                  highest?.cashback ? highest : null,
                  percent(highest?.cashback, highest?.spend),
                ],
              ].map(([title, g, value], index) => (
                <div className="cc-highlight" key={title}>
                  <Glyph name={["cards", "reward", "chart"][index]} />
                  <div className="cc-meta">{title}</div>
                  <div className="cc-line">
                    <strong>{g?.name || "—"}</strong>
                    {g ? (
                      <RewardLink
                        title={g.name + " · " + title}
                        rows={entries.filter((r) => r.payment === g.name)}
                      >
                        <b>{value}</b>
                      </RewardLink>
                    ) : (
                      "—"
                    )}
                  </div>
                </div>
              ))}
            </Panel>
          </div>
          <Performance rows={active} card={detail} />
        </div>
        <div className="cc-divider">
          All payment sources <span>{span.toUpperCase() || periodLabel(month)}</span>
        </div>
        <Suggestions rows={rows} />
        <div className="cc-grid">
          <BestRates key={month} rows={entries} />
          <Panel icon="cards" title="Source rankings">
            <Picker
              label="Rank by"
              value={order}
              change={setOrder}
              options={metrics}
            />
            <MoreRows
              key={order + month}
              items={rankSources(entries, order)}
              render={(g, index) => (
                <button
                  key={g.name}
                  className="cc-source"
                  aria-pressed={current.name === g.name}
                  onClick={(event) => {
                    setSelected(g.name);
                    event.currentTarget
                      .closest(".cc")
                      .querySelector(".cc-controls button, .cc-controls select")
                      ?.focus();
                  }}
                >
                  <span className="cc-rank">{index + 1}</span>
                  <span className="cc-line">
                    <strong>{sourceName(g.name)}</strong>
                    <b>
                      {order === "rate" ? (
                        percent(g.cashback, g.spend)
                      ) : order === "count" ? (
                        <Count value={g.count} />
                      ) : (
                        format(g[order])
                      )}
                    </b>
                  </span>
                  <span className="cc-meta cc-facts">
                    {order !== "count" && <Count value={g.count} />}
                    {order !== "cashback" && (
                      <span>{format(g.cashback)} cashback</span>
                    )}
                    {order !== "rate" && (
                      <span>{percent(g.cashback, g.spend)} rate</span>
                    )}
                  </span>
                </button>
              )}
            />
          </Panel>
        </div>
      </Activity>
    </div>
  );
}
