import { refreshChanges } from "./exploration";
import { lazy, Suspense, useEffect, useState } from "react";
import { Privacy, useSetting } from "./preferences.js";
import { apiUrl, clearExpenseCache, loadExpenses } from "./expenses.js";
import SignIn from "./SignIn.jsx";
import { browserSignIn } from "./auth.js";
const Dashboard=lazy(()=>import("./modern/Dashboard.jsx"));
import "./App.css";
import "./Features.css";
import "./RedesignedDashboard.css";

const login = browserSignIn(import.meta.env.VITE_AUTH_API_URL, apiUrl, new URL(".", document.baseURI).pathname);

export default function App() {
  const [signedIn, setSignedIn] = useState(login.remembered);
  useEffect(() => {
    function sync(event) {
      if (event.type === "storage" && (event.key === login.key || event.key === null)) {
        setSignedIn(login.remembered());
      }
      if (event.type === "pageshow" && event.persisted) setSignedIn(login.remembered());
    }
    window.addEventListener("storage", sync);
    window.addEventListener("pageshow", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("pageshow", sync);
    };
  }, []);

  function signIn() {
    login.remember();
    setSignedIn(true);
  }

  function signOut() {
    login.forget();
    setSignedIn(false);
    try { clearExpenseCache(); } catch { /* Storage may be blocked. */ }
    history.replaceState(null, "", location.pathname + location.search);
    document.title = "GhanChi | Expenses";
    window.scrollTo(0,0);
  }
  return signedIn ? <Expenses onSignOut={signOut}/> : <SignIn onSuccess={signIn}/>;
}

function Expenses({onSignOut}) {
  const [hidden, saveHidden, privacyFailed] = useSetting("privacy", false);
  const [dark, saveDark, themeFailed] = useSetting("dark", false);
  const [autoHide, saveAutoHide, autoFailed] = useSetting("autoHide", false);
  const [expenses, setExpenses] = useState(null);
  const rows = expenses?.rows;
  const [loading, setLoading] = useState(true);
  const [savedAt, setSavedAt] = useState(null);
  const [error, setError] = useState("");
  const [request, setRequest] = useState(0);
  const [install, setInstall] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    loadExpenses(controller.signal, { forceRefresh: request > 0 }).then(data => {
      if (controller.signal.aborted) return;
      setExpenses(previous=>previous && request>0 ? {...data,changes:refreshChanges(previous.rows,data.rows)} : data);
      setLoading(false);
      setSavedAt(data.savedAt);
    }).catch(reason => {
      if (controller.signal.aborted) return;
      setLoading(false);
      setError(reason instanceof SyntaxError ? "Expected JSON from the expense API." : reason.message);
    });
    return () => controller.abort();
  }, [request]);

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

  function refresh() {
    setLoading(true);
    setError("");
    setRequest(value => value + 1);
  }

  return <Privacy.Provider value={hidden}>
    {error && !rows ? <main className="wrap app-error" role="alert"><p>{error}</p><button onClick={refresh}>Retry</button><button onClick={onSignOut}>Sign out</button></main> :
      !rows ? <main className="wrap app-loading" role="status"><img src="./mark.svg" width="42" alt="" /> Loading expenses…<div className="gc-loading" /></main> :
      <Suspense fallback={<div className="gc-loading"/>}><Dashboard
        rows={rows}
        changes={expenses.changes}
        cardDetails={expenses.metadata?.cardDetails}
        loading={loading}
        error={error}
        savedAt={savedAt}
        onRefresh={refresh}
        settings={{ onSignOut, hidden, saveHidden, dark, saveDark, autoHide, saveAutoHide,
          install, setInstall, failed: privacyFailed || themeFailed || autoFailed }}
      /></Suspense>}
  </Privacy.Provider>;
}
