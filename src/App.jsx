import { useSubmissions } from "./useSubmissions";
import { refreshChanges } from "./exploration";
import { lazy, Suspense, useEffect, useState } from "react";
import { Privacy, useSetting } from "./preferences.js";
import { available, endpoints, clearExpenseCache, loadExpenses, refreshTargets } from "./expenses.js";
import SignIn from "./SignIn.jsx";
import { browserSignIn } from "./auth.js";
const Dashboard=lazy(()=>import("./modern/Dashboard.jsx"));
import "./App.css";
import "./Features.css";
import "./RedesignedDashboard.css";

const login = browserSignIn(import.meta.env.VITE_AUTH_API_URL, endpoints, new URL(".", document.baseURI).pathname);

export default function App() {
  const [expiry, setExpiry] = useState(login.expiresAt);
  useEffect(() => {
    function sync(event) {
      if (event.type === "storage" && (event.key === login.key || event.key === null)) {
        setExpiry(login.expiresAt());
      } else if ((event.type === "pageshow" && event.persisted) || (expiry && Date.now() >= expiry)) {
        const next = login.expiresAt();
        if (!next) {
          try { clearExpenseCache(); } catch { /* Storage may be blocked. */ }
        }
        setExpiry(next);
      }
    }
    const timer = expiry && setTimeout(() => sync({}), Math.max(0, expiry - Date.now()));
    window.addEventListener("storage", sync);
    window.addEventListener("pageshow", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("storage", sync);
      window.removeEventListener("pageshow", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [expiry]);

  function signIn() {
    setExpiry(login.remember());
  }

  function signOut() {
    login.forget();
    setExpiry(0);
    try { clearExpenseCache(); } catch { /* Storage may be blocked. */ }
    history.replaceState(null, "", location.pathname + location.search);
    document.title = "GhanChi | Expenses";
    window.scrollTo(0,0);
  }
  return expiry ? <Workspace onSignOut={signOut}/> : <SignIn onSuccess={signIn}/>;
}

function Workspace({onSignOut}) {
  const [savedView, saveView, viewFailed] = useSetting("defaultView", "Chirag");
  const defaultView = available(savedView) ? savedView : "Chirag";
  const [profile, switchProfile] = useState(defaultView);
  const [hidden, saveHidden, privacyFailed] = useSetting("privacy", false);
  const [dark, saveDark, themeFailed] = useSetting("dark", false);
  const [autoHide, saveAutoHide, autoFailed] = useSetting("autoHide", false);
  const [idleMinutes,saveIdle,idleFailed]=useSetting("privacyIdle",0);
  const [install, setInstall] = useState(null);

  useEffect(() => {
    const system = window.matchMedia("(prefers-color-scheme: dark)");
    function applyTheme() {
      document.documentElement.classList.toggle("dark", dark === "system" ? system.matches : dark);
    }
    applyTheme();
    system.addEventListener("change", applyTheme);
    return () => system.removeEventListener("change", applyTheme);
  }, [dark]);

  useEffect(() => {
    if(!idleMinutes || hidden)return;
    let timer;
    function reset(){
      clearTimeout(timer);
      timer=setTimeout(()=>saveHidden(true),idleMinutes*60000);
    }
    const events=["pointerdown","keydown","scroll","touchstart"];
    events.forEach(event=>window.addEventListener(event,reset,{passive:true,capture:true}));
    reset();
    return ()=>{
      clearTimeout(timer);
      events.forEach(event=>window.removeEventListener(event,reset,true));
    };
  },[idleMinutes,hidden,saveHidden]);

  useEffect(()=>{
    function cover(){document.documentElement.classList.add("ux-away")}
    function reveal(){document.documentElement.classList.remove("ux-away")}
    function visibility(){if(document.hidden)cover();else reveal()}
    window.addEventListener("blur",cover);
    window.addEventListener("focus",reveal);
    document.addEventListener("visibilitychange",visibility);
    return ()=>{
      reveal();
      window.removeEventListener("blur",cover);
      window.removeEventListener("focus",reveal);
      document.removeEventListener("visibilitychange",visibility);
    };
  },[]);

  useEffect(()=>{
    if (!autoHide || hidden) return;
    function conceal() {
      if (document.hidden) saveHidden(true);
    }
    function away() { saveHidden(true); }
    window.addEventListener("pagehide", away);
    document.addEventListener("visibilitychange", conceal);
    return () => {
      window.removeEventListener("pagehide", away);
      document.removeEventListener("visibilitychange", conceal);
    };
  }, [autoHide, hidden, saveHidden]);

  useEffect(() => {
    function captureInstall(event) {
      event.preventDefault();
      setInstall(event);
    }
    window.addEventListener("beforeinstallprompt", captureInstall);
    return () => window.removeEventListener("beforeinstallprompt", captureInstall);
  }, []);

  const submissions = useSubmissions(profile);
  const settings = { profile, switchProfile, defaultView, saveView, onSignOut, hidden, saveHidden,
    dark, saveDark, autoHide, saveAutoHide, idleMinutes,saveIdle, install, setInstall,
    failed: viewFailed || privacyFailed || themeFailed || autoFailed || idleFailed };
  return <Expenses key={profile} settings={settings} submissions={submissions}/>;
}

function Expenses({settings,submissions}) {
  const {profile, switchProfile, onSignOut, hidden} = settings;
  const [expenses, setExpenses] = useState(null);
  const rows = expenses?.rows;
  const [loading, setLoading] = useState(true);
  const [savedAt, setSavedAt] = useState(null);
  const [error, setError] = useState("");
  const [request, setRequest] = useState(null);
  const [denied,setDenied] = useState(false);
  const {version} = submissions;
  const [initialVersion] = useState(version);
  const [loadedVersion, markLoaded] = useState(version);
  const syncing = loadedVersion !== version;
  useEffect(() => {
    const controller = new AbortController();
    loadExpenses(controller.signal, {
      view:profile,
      forceRefresh:request?.version!==version && version!==initialVersion,
      manualTargets:request?.version===version ? request.targets : undefined,
      refreshConfig:request?.version===version && request.config,
    }).then(data => {
      if (controller.signal.aborted) return;
      setExpenses(previous=>previous && request?.version===version ? {...data,changes:refreshChanges(previous.rows,data.rows,previous.paidBack,data.paidBack)} : data);
      setLoading(false);
      markLoaded(version);
      setDenied(false);
      setError("");
      setSavedAt(data.savedAt);
    }).catch(reason => {
      if (controller.signal.aborted) return;
      setLoading(false);
      markLoaded(version);
      if (reason.denied) { setExpenses(null); setDenied(true); }
      setError(reason instanceof SyntaxError ? "Expected JSON from the expense API." : reason.message);
    });
    return () => controller.abort();
  }, [profile, request, version, initialVersion]);

  function refresh(source) {
    const unrestricted = source==="settings" || source==="configuration";
    const targets = refreshTargets(profile,endpoints,unrestricted);
    if (loading || (!targets.length && rows)) return false;
    setLoading(true);
    setError("");
    setRequest({version,targets,config:source==="configuration"});
    return true;
  }

  return <Privacy.Provider value={hidden}>
    {error && !rows ? <main className="wrap app-error" role="alert"><p>{error}</p>
        {submissions.issues.map(issue=><details key={issue.id}><summary>{issue.profile} · Needs your attention</summary><p>{issue.message}</p></details>)}
        {denied ? <details><summary>Settings</summary>
          <button onClick={()=>refresh("configuration")}>Refresh configuration and expenses</button>
        </details> : <button onClick={()=>refresh()}>Retry</button>}
        {Object.keys(endpoints).filter(name=>name!==profile && available(name)).map(name=>
          <button key={name} onClick={()=>switchProfile(name)}>View {name}</button>)}<button onClick={onSignOut}>Sign out</button></main> :
      !rows ? <main className="wrap app-loading" role="status"><img className="ux-logo" src="./mark.svg" width="52" alt="" /> Loading expenses…<div className="gc-loading" /></main> :
      <Suspense fallback={<div className="gc-loading"/>}><Dashboard
        rows={rows}
        paidBack={expenses.paidBack}
        changes={expenses.changes}
        submissions={submissions}
        syncing={syncing}
        configs={expenses.metadata?.configs}
        cardDetails={expenses.metadata?.cardDetails}
        loading={loading}
        error={error}
        savedAt={savedAt}
        onRefresh={refresh}
        settings={{...settings, configSavedAt:expenses.metadata?.configSavedAt,
          refreshingConfig:loading && request?.config,
          onRefreshConfig:()=>refresh("configuration")}}
      /></Suspense>}
  </Privacy.Provider>;
}
