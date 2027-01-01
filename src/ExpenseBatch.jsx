import { toPaise } from "./analytics.js";
import { useEffect, useRef, useState } from "react";
import { Check, ChevronRight, LockKeyhole, Pencil, Plus, Trash2, X } from "lucide-react";
import { Sheet, Choice } from "./modern/Controls";
import { indiaDate } from "./modern/discovery";
import { useMoney } from "./preferences";
import { allowedAction, batchItems, changedFields, draft, duplicateDraft, labels, limit, moneyFields, problem } from "./batchRequests.js";
import "./ExpenseBatch.css";

const verbs={add:"Add",edit:"Edit",delete:"Delete"};
const count=n=>n+(n===1?" transaction":" transactions");
const options=list=>list.map(s=>[s,s]);
const blank=(date=indiaDate(),payment="")=>({values:draft({date,payment})});

export function BatchActions({rows, manager, quick=false}) {
  if (!manager || !rows.length) return null;
  const {configs,ids,start,blocked}=manager;
  const invalid=rows.length>limit || rows.some(r=>!ids.has(r.txnId));
  if (!allowedAction(configs,"edit") && !allowedAction(configs,"delete")) return null;
  if (invalid && quick) return null;
  if (invalid) return <small>{rows.length>limit?"Select at most 200 transactions.":"Some entries cannot be changed safely."}</small>;
  const row=rows[0];
  return <div className={quick?"eb-quick":"eb-actions"}>
    {["edit","delete"].map(action=>allowedAction(configs,action)&&
      <button type="button" key={action} disabled={blocked} className={"eb-btn "+action}
        aria-label={quick ? verbs[action]+" "+(row.merchant||row.description)+" · "+row.date : undefined}
        title={quick ? verbs[action]+" transaction" : undefined}
        onClick={()=>start(action,rows)}>
        {action==="edit"?<Pencil size={16}/>:<Trash2 size={16}/>}
        {!quick && verbs[action]}{rows.length>1?" "+rows.length:""}
      </button>)}
  </div>;
}

function Editor({item,save,review,canAdd,singleEdit,blocked,rows,configs,v,set}) {
  const [error,warn]=useState("");
  const update=patch=>{set({...v,...patch});warn("")};
  const {categories,subCategories,paymentSources}=configs;
  const merchants=[...new Set(rows.map(r=>r.merchant).filter(Boolean))].sort();
  function commit(intent) {
    if (intent==="select" && !changedFields({...item,values:v}).length) return save(v,intent);
    const issue=problem(v,configs,item.original);
    if (issue) return warn(issue);
    if (item.original && !changedFields({...item,values:v}).length) return warn("Change a field before reviewing.");
    save(v,intent);
  }
  return <form className="eb-editor" onSubmit={e=>{e.preventDefault();commit("review")}} noValidate>
    <div className="eb-fields">
      {item.original ? <div className="eb-fixed">Date<time dateTime={item.original.date}><LockKeyhole size={15}/>{item.original.date}</time></div>
        : <label>Date<input required type="date" value={v.date} onChange={e=>update({date:e.target.value})}/></label>}
      <label>Amount (₹)<input required inputMode="decimal" placeholder="0.00" value={v.amount} onChange={e=>update({amount:e.target.value})}/></label>
    </div>
    <Choice label="Payment source" value={v.payment} placeholder={v.payment || "Choose payment source"}
      options={options(paymentSources)} allowCustom change={payment=>update({payment})}/>
    <Choice label="Category" value={v.category} placeholder={v.category || "Choose category"} options={options(categories)}
      change={category=>update({category})}/>
    <label>Notes<input required value={v.notes} placeholder="What was this for?" onChange={e=>update({notes:e.target.value})}/></label>
    <details className="eb-extras" open={!!(item.values.subType || item.values.merchant || +item.values.cashback || +item.values.refunds)}>
      <summary>Optional details<small>Subcategory, merchant, cashback and refunds</small></summary>
      <div className="eb-optional">
        <Choice label="Subcategory" value={v.subType} disabled={!v.category}
          options={[["","None"],...options(subCategories)]} change={subType=>update({subType})}/>
        <label>Merchant<input list="eb-merchants" placeholder="Merchant name" value={v.merchant} onChange={e=>update({merchant:e.target.value})}/></label>
        <datalist id="eb-merchants">{merchants.map(s=><option key={s} value={s}/>)}</datalist>
        <div className="eb-fields">{["cashback","refunds"].map(key=><label key={key}>{labels[key]} (₹)
          <input inputMode="decimal" placeholder="0.00" value={v[key]} onChange={e=>update({[key]:e.target.value})}/>
        </label>)}</div>
      </div>
    </details>
    <div className="eb-actions">
      {error && <p role="alert">{error}</p>}
      {singleEdit && <button type="button" className="eb-btn queue" onClick={()=>commit("select")}><Plus size={16}/>Add to batch</button>}
      {!singleEdit && review && <button type="button" className="eb-btn" onClick={review}>Cancel entry</button>}
      {canAdd && <button type="button" className="eb-btn" onClick={()=>commit("another")}><Plus size={16}/>Add another</button>}
      {singleEdit ?
        <button type="button" className="eb-btn primary" disabled={blocked} onClick={()=>commit("submit")}><Check size={16}/>Submit edit</button> :
        <button type="submit" className="eb-btn primary">Review batch <ChevronRight size={16}/></button>}
    </div>
  </form>;
}

export default function ExpenseBatch({action,initial,selected,pick,ids,rows,configs,blocked,onSubmit,close,failedItems}) {
  const {format,hidden}=useMoney();
  const adding=action==="add", deleting=action==="delete";
  const duplicate=adding && initial.length===1;
  const [items,set]=useState(()=>{
    if (failedItems) return failedItems;
    if (duplicate) return [duplicateDraft(initial[0],indiaDate())];
    return adding ? [blank()] : batchItems(initial);
  });
  const [index,select]=useState(!failedItems && (adding || (!deleting && initial.length===1)) ? 0 : null);
  const [working,update]=useState(null);
  function edit(next) {
    update(null);
    select(next);
  }
  const [phase,stage]=useState("draft");
  const sending=useRef(false);
  const confirm=phase==="confirm";
  const changed=item=>action!=="edit" || changedFields(item).length>0;
  const ready=items.filter(changed);
  const gross=ready.reduce((sum,item)=>sum+toPaise(item.values.amount),0);
  useEffect(()=>{
    function guard(e){e.preventDefault();e.returnValue=true}
    window.addEventListener("beforeunload",guard);
    return ()=>window.removeEventListener("beforeunload",guard);
  },[]);
  function dismiss(){
    if (sending.current) return;
    if (deleting || (!working && (adding ? !items.some(i=>i.values.amount) : !ready.length))) close();
    else if (phase==="discard") stage("draft");
    else stage("discard");
  }
  function selectMore(next) {
    pick(new Set(next.map(item=>item.original.txnId)));
    stage("selecting");
  }
  function save(values,intent){
    const more=intent==="another";
    const next=items.map((item,i)=>i===index?{...item,values,error:""}:item);
    if (more) next.push(blank(values.date,values.payment));
    set(next);
    edit(more?next.length-1:null);
    if (intent==="select") selectMore(next);
    if (intent==="submit") submit(next);
  }
  function remove(i){
    if (confirm) stage("draft");
    if (items.length===1) return close();
    set(items.filter((_,n)=>n!==i));
  }
  function submit(entries) {
    if (sending.current || blocked || hidden || !entries.length || entries.length>limit ||
        !allowedAction(configs,action) || (deleting && !confirm)) return;
    sending.current=true;
    onSubmit(action,entries);
    close();
  }
  if (phase==="selecting") {
    const invalid=selected.length>limit || selected.some(row=>!ids.has(row.txnId));
    function reviewSelection(apply) {
      if (apply) set(batchItems(selected,items));
      pick(null);
      stage("draft");
    }
    return <div className="gx-selection eb-select">
      <strong>{deleting?"Delete":"Edit"} batch · {selected.length} selected</strong>
      <small>{invalid ? "Choose up to 200 eligible transactions." : "Tap transactions to add or remove them."}</small>
      <div className="eb-actions">
        <button className="eb-btn" onClick={()=>reviewSelection(false)}>Cancel selection</button>
        <button className="eb-btn primary" disabled={blocked || hidden || invalid || !selected.length}
          onClick={()=>reviewSelection(true)}>Review batch <ChevronRight size={16}/></button>
      </div>
    </div>;
  }
  const title=duplicate && index===0 && items.length===1 ? "Duplicate transaction" : verbs[action]+(items.length===1 && !adding ? " transaction" : " transactions");
  return <Sheet title={title} close={dismiss}>
    <div className="eb-batch">
      {phase==="discard" ? <>
        <strong>Discard this batch?</strong><p>Unsaved entries will be lost.</p>
        <div className="eb-actions"><button className="eb-btn" onClick={()=>stage("draft")}>Keep working</button>
          <button className="eb-btn delete" onClick={close}>Discard</button></div>
      </> : hidden ? <p>Amounts are hidden. Close this window and show amounts to manage transactions.</p> :
      index!==null ? <>
        {duplicate && index===0 && items.length===1
          ? <small>New draft for today. Cashback and refunds start at zero.</small>
          : items.length>1 && <small>Entry {index+1} of {items.length}</small>}
        <Editor singleEdit={!!pick && action==="edit" && items.length===1} blocked={blocked || !allowedAction(configs,action)} v={working || items[index].values} set={update} key={index} item={items[index]} {...{rows,configs,save}} canAdd={adding && items.length<limit}
          review={(!adding || items.length>1) ? ()=>{
            if(adding && !items[index].values.amount) remove(index);
            edit(null);
          }:null}/>
      </> : <>
        <div className="eb-summary"><span>{count(ready.length)} {deleting?"to delete":"ready"}<small>Gross amount</small></span><strong>{format(gross)}</strong></div>
        {deleting ? <p role="alert">Deletion is permanent. Check every entry before confirming.</p> :
          <p>{adding?"Review your entries before submitting.":"Select an entry to edit it. Only changed entries will be submitted."}</p>}
        <div className="eb-list">
          {items.map((item,i)=>{
            const {values:v,original}=item;
            const before=original && draft(original);
            const display=(key,value)=>moneyFields.includes(key)?format(toPaise(value)):value||"—";
            return <article key={i}>
              <div><strong>{v.merchant||v.subType||v.category} · {display("amount",v.amount)}</strong>
                <small>{v.date} · {v.payment} · {v.category}{v.subType && " / "+v.subType}</small>
                {v.notes && <small>{v.notes}</small>}
                {action==="edit" && !changed(item) && <small>Unchanged · Tap the pencil to edit</small>}
                {action==="edit" ? changedFields(item).map(k=><small className="eb-change" key={k}>{labels[k]} · {display(k,before[k])} → {display(k,v[k])}</small>)
                  : <small>Cashback {display("cashback",v.cashback)} · Refunds {display("refunds",v.refunds)}</small>}
                {item.error && <p role="alert">{item.error}</p>}
              </div>
              {!deleting && <button className="eb-btn" aria-label={"Edit entry "+(i+1)} onClick={()=>edit(i)}><Pencil size={16}/></button>}
              <button className="eb-btn" aria-label={"Remove entry "+(i+1)+" from batch"} onClick={()=>remove(i)}><X size={16}/></button>
            </article>;
          })}
        </div>
        {!allowedAction(configs,action) && <p role="alert">Operation not permitted.</p>}
        {blocked && <small>Waiting for up-to-date expenses. If refresh failed, close and retry refresh.</small>}
        <div className="eb-actions">
          {pick && !adding && !confirm && items.length<limit && <button className="eb-btn queue" onClick={()=>selectMore(items)}>
            <Plus size={16}/>{items.length===1?"Add to batch":"Select more"}
          </button>}
          {adding && items.length<limit && <button className="eb-btn" onClick={()=>{set([...items,blank(items.at(-1).values.date,items.at(-1).values.payment)]);edit(items.length)}}><Plus size={16}/>Add another</button>}
          {deleting && !confirm ? <button className="eb-btn delete" onClick={()=>stage("confirm")}><Trash2 size={16}/>{ready.length===1?"Delete now":"Delete "+ready.length}…</button> :
            <button className={"eb-btn "+(deleting?"danger":"primary")} disabled={blocked||!ready.length||!allowedAction(configs,action)}
              onClick={()=>submit(ready)}>{deleting?<Trash2 size={16}/>:<Check size={16}/>}{deleting?"Confirm deletion of ":"Submit "}{count(ready.length)}</button>}
        </div>
      </>}
    </div>
  </Sheet>;
}
