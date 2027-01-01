import { useState } from "react";
import { useMoney } from "./preferences";
import { Layers, Gift, Wallet, LayoutGrid, ChevronDown } from "lucide-react";
const palette = ["#6558ee", "#ef8f45", "#2aa989", "#e46786", "#5595e8", "#9c70d6"];
function Icon({ name }) {
  const Shape = { layers: Layers, reward: Gift, cards: Wallet, overview: LayoutGrid, down: ChevronDown }[
    name
  ];
  return <Shape size={18} />;
}
export function BreakdownCard({ icon, title, groups, total, metric = "spend", onPick }) {
  const [expanded, setExpanded] = useState(false);
  const { format, percent } = useMoney();
  return (
    <section className="redesign-card redesign-breakdown">
      <h2 className="card-title">
        <Icon name={icon} />
        {title}
      </h2>
      {(expanded ? groups : groups.slice(0, 5)).map((group, index) => (
        <div className="redesign-breakdown-row" key={group.name}>
          <div>
            <b>
              {onPick ? (
                <button onClick={() => onPick(group.name)}>
                  {group.name === "—" ? "Unspecified" : group.name} ↗
                </button>
              ) : group.name === "—" ? (
                "Unspecified"
              ) : (
                group.name
              )}
            </b>
            {metric !== "cashback" && (
              <small>
                {format(group.spend)} · {percent(group.spend, total)}
              </small>
            )}
            {group.paidBack > 0 && <small>Paid Back {format(group.paidBack)} · Net {format(group.cashNet)}</small>}
          </div>
          {metric === "cashback" && (
            <dl className="source-rewards">
              <div>
                <dt>Total spend</dt>
                <dd>{format(group.spend)}</dd>
              </div>
              <div>
                <dt>Cashback</dt>
                <dd>{format(group.cashback)}</dd>
              </div>
              <div>
                <dt>Cashback rate</dt>
                <dd>{percent(group.cashback, group.spend)}</dd>
              </div>
              <div>
                <dt>Share of total cashback</dt>
                <dd>{percent(group.cashback, total)}</dd>
              </div>
            </dl>
          )}
          <i>
            <i
              style={{
                width: (total ? (group[metric] / total) * 100 : 0) + "%",
                background: palette[index % palette.length],
              }}
            />
          </i>
        </div>
      ))}
      {!groups.length && (
        <p className="redesign-empty">
          {metric === "cashback" ? "No cashback earned." : "No matching expenses."}
        </p>
      )}
      {groups.length > 5 && (
        <button className="expand-card" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? "Show less" : "Show more"} <Icon name="down" />
        </button>
      )}
    </section>
  );
}
