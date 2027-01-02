import { useEffect, useRef, useState } from "react";
import { sendBatch } from "./batchRequests.js";
import { clearExpenseCache, endpoints } from "./expenses.js";

// Lives above the keyed expense view so navigation cannot orphan a submission.
export function useSubmissions(profile) {
  const [pending,setPending] = useState({});
  const [history,record] = useState([]);
  const [issues,setIssues] = useState([]);
  const [receipt,setReceipt] = useState(null);
  const [versions,setVersions] = useState({});
  const tails = useRef(new Map());
  const sequence = useRef(0);
  const busy = Object.values(pending).some(Boolean);
  useEffect(()=>{
    if (!busy) return;
    function warn(event) { event.preventDefault(); event.returnValue=true; }
    window.addEventListener("beforeunload",warn);
    return ()=>window.removeEventListener("beforeunload",warn);
  },[busy]);
  useEffect(()=>{
    if (!receipt) return;
    const timer=setTimeout(()=>setReceipt(null),2200);
    return ()=>clearTimeout(timer);
  },[receipt]);

  function dismiss(id) {
    setIssues(list=>list.filter(issue=>issue.id!==id));
  }

  function submit(configs,action,entries,retryId) {
    const id=++sequence.current;
    if (retryId) dismiss(retryId);
    setReceipt({id,profile,count:entries.length});
    // Avoid reusing pre-write data if the tab closes before the response arrives.
    try { clearExpenseCache(profile); } catch { /* Storage unavailable */ }
    setPending(prev=>({...prev,[profile]:true}));
    const previous=tails.current.get(profile) || Promise.resolve();
    const task=previous.then(async()=>{
      let issue, saved=null;
      try {
        const result=await sendBatch(endpoints[profile],configs,action,entries);
        saved=result.denied?0:result.saved;
        if (result.denied) issue={entries,message:"Permission denied. No changes were saved."};
        else if (result.failures.length) issue={
          entries:result.failures, retry:true,
          message:result.saved+" saved · "+result.failures.length+" failed. Only failed entries are shown."
        };
      } catch {
        issue={entries,message:"Could not confirm the result. Check the refreshed transactions before trying again to avoid duplicates."};
      }
      record(prev=>[{id,profile,action,saved,count:entries.length,time:Date.now()},...prev].slice(0,30));
      if (issue) {
        setIssues(list=>[...list,{...issue,id,profile,action}]);
        setReceipt(current=>current?.id===id ? null : current);
      }
      try { clearExpenseCache(profile); } catch { /* Storage unavailable */ }
      // Refresh once after the last queued request for this person.
      if (tails.current.get(profile)===task) {
        tails.current.delete(profile);
        setPending(prev=>({...prev,[profile]:false}));
        setVersions(prev=>({...prev,[profile]:id,Combined:(prev.Combined||0)+1}));
      }
    });
    tails.current.set(profile,task);
  }
  return {submit,receipt,issues,history:history.filter(item=>profile==="Combined" || item.profile===profile),dismiss,busy,pending:!!pending[profile],version:versions[profile] || 0};
}
