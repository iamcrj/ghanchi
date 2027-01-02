import { useMoney } from "./preferences";
import "./TransactionReturns.css";

export function BackAmount({ item }) {
  const { format, percent } = useMoney();
  return <>{format(item.back)} back{item.spend > 0 && " · " + percent(item.back, item.spend)}</>;
}

export function ReturnBreakdown({ item }) {
  const { format } = useMoney();
  return <div className="return-breakdown">
    <div>Cashback <b>{format(item.cashback)}</b></div>
    <div>Refunds <b>{format(item.refunds)}</b></div>
    <RewardSplit item={item}/>
  </div>;
}

// In lists without a transaction drawer, the amount itself opens the breakdown.
export function TransactionReturns({ item }) {
  if (!item.back) return null;
  return <details className="txn-returns">
    <summary><BackAmount item={item}/></summary>
    <ReturnBreakdown item={item}/>
  </details>;
}

export function RewardSplit({ item }) {
  const {format} = useMoney();
  const reward = item.row.reward;
  if (!reward || !item.cashback) return null;
  return <div className="reward-split">
    <span>Card cashback <b>{format(reward.issuer)}</b></span>
    <span>Merchant bonus <b>{format(reward.merchant)}</b></span>
    <small>{reward.belowBase ? "Card cashback requires a purchase above " + format(reward.card.terms.base)
      : reward.capped ? "Statement limit reached"
      : "Estimated at up to " + reward.card.terms.rate + "% card cashback"}</small>
  </div>;
}

export function CashbackSummary({ total }) {
  const {format} = useMoney();
  if (total.issuer == null || !total.cashback) return null;
  return <div className="return-breakdown">
    <div>Estimated card cashback <b>{format(total.issuer)}</b></div>
    <div>Merchant bonus <b>{format(total.merchantBonus)}</b></div>
    {total.unsplit > 0 && <div>Unsplit cashback <b>{format(total.unsplit)}</b></div>}
  </div>;
}

export function TransactionDetail({item}) {
  const {format}=useMoney();
  const {row}=item;
  return <div className="tx-detail unified-detail">
    <div>Category<strong>{[row.category,row.subType].filter(Boolean).join(" · ")}</strong></div>
    <div>Notes<strong>{row.notes || row.description || "—"}</strong></div>
    <div>Payment<strong>{row.payment}</strong></div>
    <div>Gross spend<strong>{format(item.spend)}</strong></div>
    <div>Cashback<strong>{format(item.cashback)}</strong></div>
    <div>Refunds<strong>{format(item.refunds)}</strong></div>
    <div>Net spend<strong>{format(item.cashNet)}</strong></div>
    <RewardSplit item={item}/>
  </div>;
}
