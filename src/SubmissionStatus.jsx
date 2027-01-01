import { toPaise } from "./analytics.js";
import { Check, ChevronRight, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Sheet } from "./modern/Controls";
import { useMoney } from "./preferences";
import { allowedAction } from "./batchRequests";
import ExpenseBatch from "./ExpenseBatch";

export default function SubmissionStatus({submissions,profile,blocked,rows,configs,syncing}) {
  const {format,hidden}=useMoney();
  const {issues,receipt,pending,busy,dismiss,submit}=submissions;
  const [details,show]=useState(false);
  const [retry,review]=useState(null);
  return <>
    {receipt && <div className="eb-receipt" key={receipt.id} role="status">
      <Check size={20} aria-hidden="true"/>Submitted · {receipt.count} {receipt.count===1?"transaction":"transactions"}
    </div>}
    {(busy || syncing) && <div className="gc-progress" role="status" aria-label="Updating expenses"/>}
    {issues.length>0 && <div className="eb-attention" role="alert">
      <button onClick={()=>show(true)}><TriangleAlert size={18}/>Needs your attention ({issues.length})<ChevronRight size={18}/></button>
    </div>}
    {details && issues.length>0 && <Sheet title="Needs your attention" close={()=>show(false)}>
      <div className="eb-batch">
        {issues.map(issue=><section key={issue.id}>
          <strong>{issue.profile} · {{add:"Add",edit:"Edit",delete:"Delete"}[issue.action]}</strong>
          <p>{issue.message}</p>
          <div className="eb-list">{issue.entries.map(({values:v,error},i)=>
            <article key={i}><div>
              <strong>{v.merchant || v.category} · {format(toPaise(v.amount))}</strong>
              <small>{v.date} · {v.payment}</small>
              {!hidden && <small>{v.notes}</small>}
              {error && <small>{error}</small>}
            </div></article>)}</div>
          {issue.retry && issue.profile!==profile && <p>Switch to {issue.profile} to review failed entries.</p>}
          <div className="eb-actions">
            <button className="eb-btn" onClick={()=>{dismiss(issue.id);if (issues.length===1) show(false)}}>Dismiss</button>
            {issue.retry && issue.profile===profile && allowedAction(configs,issue.action) &&
              <button className="eb-btn primary" disabled={blocked || pending || hidden}
                onClick={()=>{show(false);review(issue)}}>Review failed entries</button>}
          </div>
        </section>)}
      </div>
    </Sheet>}
    {retry && <ExpenseBatch action={retry.action} initial={[]} failedItems={retry.entries}
      {...{rows,configs}} blocked={blocked || pending} close={()=>review(null)}
      onSubmit={(action,items)=>submit(configs,action,items,retry.id)}/>}
  </>;
}
