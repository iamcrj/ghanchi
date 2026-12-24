import { useEffect, useState, useSyncExternalStore } from "react";
import { digest, nextDue } from "./reminders.js";

const key = "ghanchi:reminders:v1";
function snapshot() {
  try { return localStorage.getItem(key); } catch { return null; }
}
function subscribe(sync) {
  window.addEventListener("storage", sync);
  window.addEventListener(key, sync);
  return () => {
    window.removeEventListener("storage", sync);
    window.removeEventListener(key, sync);
  };
}
function read(raw) {
  try {
    const value = JSON.parse(raw);
    if (Array.isArray(value?.rules)) return value;
  } catch { /* Ignore damaged browser data. */ }
  return { rules: [], system: false, details: false };
}
function save(value) {
  localStorage.setItem(key, JSON.stringify(value));
  window.dispatchEvent(new Event(key));
}

export async function notify(body, tag) {
  const options = { body, tag, icon: new URL("./icon-192.png", document.baseURI).href };
  const worker = await navigator.serviceWorker?.getRegistration("./");
  if (worker?.active && worker.showNotification) return worker.showNotification("GhanChi", options);
  const notification = new Notification("GhanChi", options);
  notification.onclick = () => { window.focus(); notification.close(); };
}

export function useReminders(rows, hidden, autoHide) {
  const raw = useSyncExternalStore(subscribe, snapshot);
  const prefs = read(raw);
  const [alerts, setAlerts] = useState([]);
  const [error, setError] = useState("");
  const active = prefs.rules.some(rule => rule.enabled);
  useEffect(() => {
    if (!active) return;
    let stopped = false;
    function check() {
      if (stopped) return;
      const current = read(snapshot());
      const now = new Date();
      const due = current.rules.filter(rule => rule.enabled && nextDue(rule, rule.since) <= now);
      if (!due.length) return;
      // Claim each due schedule before sending, even if several tabs are running.
      try {
        save({ ...current, rules: current.rules.map(rule => due.includes(rule) ? { ...rule, since: +now } : rule) });
      } catch {
        setError("Reminders paused. Allow browser storage to resume.");
        return;
      }
      setAlerts(old => [...old.filter(id => !due.some(r => r.id === id)), ...due.map(r => r.id)]);
      if (!current.system || window.Notification?.permission !== "granted") return;
      for (const rule of due) {
        const masked = !current.details || hidden || autoHide || localStorage.getItem("ghanchi:privacy") === "true" ||
          localStorage.getItem("ghanchi:autoHide") === "true";
        notify(digest(rows, rule, now, masked), "ghanchi-" + rule.id)
          .catch(() => setError("Device notification failed. Your summary is available in GhanChi."));
      }
    }
    const tick = () => navigator.locks ? navigator.locks.request(key, check) : check();
    tick();
    const timer = setInterval(tick, 15000);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      stopped = true;
      clearInterval(timer);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [active, rows, hidden, autoHide]);

  function update(patch) {
    try { save({ ...read(snapshot()), ...patch }); setError(""); return true; }
    catch { setError("Couldn’t save reminders. Check browser storage."); return false; }
  }
  return { ...prefs, update, error, alerts: prefs.rules.filter(r => r.enabled && alerts.includes(r.id)), dismiss: () => setAlerts([]) };
}
