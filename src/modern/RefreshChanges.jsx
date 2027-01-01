import { useMoney } from "../preferences";
import { transaction } from "../analytics";
import PreviewList from "../PreviewList";

const labels={paidBack:"Paid Back",spend:"Gross spend",cashback:"Cashback",refunds:"Refunds",cashNet:"Net spend",
  category:"Category",subType:"Subcategory",payment:"Payment source",merchant:"Merchant",notes:"Notes",date:"Date"};

export default function RefreshChanges({changes}) {
  const {format,hidden}=useMoney();
  function value(row,key) {
    return key in changes.delta ? format(transaction(row)[key]) : row[key] || "—";
  }
  return <div className="gx-refresh">
    <div className="gx-totals">
      {Object.entries(changes.delta).map(([key,delta])=><div key={key}><small>{labels[key]}</small>
        <b>{!hidden && delta>0?"+":""}{format(delta)}</b></div>)}
    </div>
    <p>Changes since your previous load, including edits to earlier purchases.</p>
    {changes.unreliable && <p>Totals include all rows. Entries without a unique transaction ID are omitted from the lists.</p>}
    {!changes.count && !changes.unreliable && <strong>No transaction changes.</strong>}
    {[["Updated",changes.edited],["New",changes.added],["Removed",changes.removed]].map(([name,items])=>
      !!items.length && <div key={name}>
        <h3>{name} · {items.length}</h3>
        <PreviewList items={items}>{entry=>{
          const {row=entry,old,changes:edits}=entry;
          return <div key={row.txnId} className="gx-change">
            <strong>{row.merchant||row.description}</strong>
            <small>{row.date} · {row.payment} · {format(transaction(row).spend)}</small>
            {old ? edits.map(k=><div key={k}>{labels[k]} · {value(old,k)} → {value(row,k)}</div>)
              : <div>Cashback {value(row,"cashback")} · Refunds {value(row,"refunds")}</div>}
          </div>;
        }}</PreviewList>
      </div>)}
  </div>;
}
