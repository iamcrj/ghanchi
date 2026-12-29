import {SelectField} from "./modern/Controls"
import { useEffect, useState } from "react";
import { cacheStatus, clearExpenseCache } from "./expenses.js";
import "./Settings.css";
import { digest, nextDue, topics } from "./reminders.js";
import { notify } from "./useReminders.js";
import DataChecks from "./DataChecks.jsx";

const icons = {
  preferences: "M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm6 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
  bell: "M18 8a6 6 0 1 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4",
  sun: "M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  moon: "M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z",
  system: "M3 4h18v13H3zM12 17v4m-4 0h8",
  shield: "M12 2 3 6v5q0 7 9 11 9-4 9-11V6zM8 12l3 3 5-6",
  storage: "M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0Zm0 0v12a8 3 0 1 0 16 0V6M4 12a8 3 0 1 0 16 0",
  refresh: "M20 9a8 8 0 1 0 0 6M20 4v5h-5",
  trash: "M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7",
  phone: "M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2Zm4 17h2",
  download: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  check: "m5 12 4 4L19 6",
};

function Mark({ name }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={icons[name]} />
  </svg>;
}

function Group({ icon, title, children }) {
  return <section className={"pref-group pref-" + icon}>
    <h3><Mark name={icon} />{title}</h3>
    {children}
  </section>;
}

function Switch({ label, description, value, save }) {
  return <label className="pref-switch">
    <span><strong>{label}</strong><span>{description}</span></span>
    <input type="checkbox" role="switch" aria-label={label} checked={value} onChange={e => save(e.target.checked)} />
  </label>;
}

const weekdays = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
const initialRule = { topic:"month", frequency:"daily", time:"20:00", weekday:0, day:1, enabled:true };

function Notifications({ reminders, rows, hidden, autoHide }) {
  const { rules, system, details, error, update } = reminders;
  const [draft, setDraft] = useState(null);
  const [message, setMessage] = useState("");
  const [permission, setPermission] = useState(window.Notification?.permission);
  const categories = [...new Set(rows.map(row => row.category))].sort();
  const mask = hidden || autoHide;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const install = ios && !navigator.standalone && !matchMedia("(display-mode: standalone)").matches;
  useEffect(() => {
    const sync = () => setPermission(window.Notification?.permission);
    window.addEventListener("focus", sync);
    return () => window.removeEventListener("focus", sync);
  }, []);
  async function device(enabled) {
    setMessage("");
    if (!enabled) return update({ system:false, details:false });
    try {
      const result = await Notification.requestPermission();
      setPermission(result);
      if (result === "granted") update({ system:true });
      else setMessage("In-app reminders are still available.");
    } catch { setMessage("This browser couldn’t enable device notifications."); }
  }
  async function test() {
    try {
      await notify("Your GhanChi reminders are ready.", "ghanchi-test");
      setMessage("Test sent. Check your device’s notification centre.");
    } catch { setMessage("Couldn’t send a test. Check site permissions and try the installed app."); }
  }
  function submit(event) {
    event.preventDefault();
    const rule = { ...draft, id:draft.id || crypto.randomUUID?.() || String(Date.now()), since:Date.now() };
    if (rule.topic !== "category") delete rule.category;
    if (update({ rules:draft.id ? rules.map(r => r.id === rule.id ? rule : r) : [...rules, rule] })) setDraft(null);
  }
  const change = patch => setDraft({...draft, ...patch});
  return <Group icon="bell" title="Notifications">
    <p>Reminders use your device’s local time and the expenses loaded in GhanChi. Keep the app open for scheduled delivery. If it’s closed or suspended, you’ll get the latest summary when you return.</p>
    <div className="reminder-options">
      {install ? <p>On iPhone or iPad, add GhanChi to your Home Screen and open it there to enable device notifications.</p> :
        !permission ? <p>Only in-app reminders are available in this browser.</p> :
        permission === "denied" ? <p>Device notifications are blocked. Allow them in your browser’s site settings. In-app reminders still work.</p> :
        <Switch label="Device notifications" description="Also send reminders to this device’s notification centre." value={system && permission === "granted"} save={device} />}
      {system && permission === "granted" && <>
        <Switch label="Show spending details" description={mask ? "Your privacy settings keep notification details hidden." : "Amounts and category names may appear on your lock screen."} value={details} save={value => update({details:value})} />
        <button onClick={test}>Send test notification</button>
      </>}
      {message && <p role="status">{message}</p>}
    </div>
    <strong>In-app reminders · {rules.filter(r => r.enabled).length} active</strong>
    {rules.map(rule => <div key={rule.id} className="reminder-item">
      <Switch label={rule.topic === "category" ? rule.category + " this month" : topics[rule.topic]}
        description={(rule.frequency === "daily" ? "Daily" : rule.frequency === "weekly" ? "Every " + weekdays[rule.weekday] : "Monthly on day " + rule.day) + " · " + rule.time +
          (rule.enabled ? " · Next " + new Date(nextDue(rule, rule.since)).toLocaleDateString("en-IN",{day:"numeric",month:"short"}) : " · Paused")}
        value={rule.enabled} save={enabled => update({rules:rules.map(r => r.id === rule.id ? {...r, enabled, since:Date.now()} : r)})} />
      <div className="pref-actions">
        <button disabled={!!draft} onClick={() => setDraft(rule)}>Edit</button>
        <button className="pref-danger" disabled={!!draft} onClick={() => update({rules:rules.filter(r => r.id !== rule.id)})}><Mark name="trash" />Remove</button>
      </div>
    </div>)}
    {!draft ? <div className="pref-actions"><button className="pref-primary" onClick={() => setDraft({...initialRule,category:categories[0]})}>+ Add reminder</button></div> :
      <form className="reminder-form" onSubmit={submit}>
        <label>Summary<SelectField aria-label="Summary" value={draft.topic} onChange={e => change({topic:e.target.value, category:draft.category || categories[0]})}>
          {Object.entries(topics).map(([value,label]) => <option key={value} value={value} disabled={value === "category" && !categories.length}>{label}</option>)}
        </SelectField></label>
        {draft.topic === "category" && <label>Category<SelectField aria-label="Category" required value={draft.category} onChange={e => change({category:e.target.value})}>
          {!categories.includes(draft.category) && <option value={draft.category}>{draft.category}</option>}
          {categories.map(c => <option key={c}>{c}</option>)}
        </SelectField></label>}
        <label>Repeat<SelectField aria-label="Repeat" value={draft.frequency} onChange={e => change({frequency:e.target.value})}>
          <option value="daily">Daily</option><option value="weekly">Weekly</option><option value="monthly">Monthly</option>
        </SelectField></label>
        {draft.frequency === "weekly" && <label>Weekday<SelectField aria-label="Weekday" value={draft.weekday} onChange={e => change({weekday:Number(e.target.value)})}>
          {weekdays.map((day,i) => <option value={i} key={day}>{day}</option>)}
        </SelectField></label>}
        {draft.frequency === "monthly" && <label>Day of month<SelectField aria-label="Day of month" value={draft.day} onChange={e => change({day:Number(e.target.value)})}>
          {Array.from({length:31},(_,i) => <option key={i}>{i+1}</option>)}
        </SelectField>{draft.day > 28 && <small>Uses the last day in shorter months.</small>}</label>}
        <label>Local time<input required type="time" value={draft.time} onChange={e => change({time:e.target.value})} /></label>
        <div className="reminder-preview"><strong>In-app preview</strong><p>{digest(rows, draft, new Date(), hidden)}</p></div>
        <div className="pref-actions"><button type="button" onClick={() => setDraft(null)}>Cancel</button><button className="pref-primary">Save reminder</button></div>
      </form>}
    {error && <p role="alert">{error}</p>}
  </Group>;
}

function DataSettings({ rows, savedAt, loading, onRefresh }) {
  const [confirm, setConfirm] = useState(false);
  const [notice, setNotice] = useState("");
  const cache = cacheStatus();
  const date = time => new Date(time).toLocaleString("en-IN", {dateStyle:"medium", timeStyle:"short"});
  function clear() {
    try {
      clearExpenseCache();
      setNotice("Saved copy cleared. Expenses stay visible until you reload.");
    } catch {
      setNotice("Your browser could not clear the saved copy.");
    }
    setConfirm(false);
  }
  return <Group icon="storage" title="Expense data">
    <dl>
      <div><dt>Transactions</dt><dd>{rows.length.toLocaleString("en-IN")}</dd></div>
      <div><dt>Last refreshed</dt><dd>{savedAt ? date(savedAt) : "Sample data"}</dd></div>
      <div><dt>Saved copy expires</dt><dd>{cache ? date(cache.expires) : "No saved copy"}</dd></div>
    </dl>
    {confirm ? <div className="pref-confirm">
      <p>Clear the expense copy on this device? Your preferences and original expenses will stay intact. Reloading will require a connection.</p>
      <div className="pref-actions">
        <button onClick={() => setConfirm(false)}>Cancel</button>
        <button className="pref-danger" disabled={loading} onClick={clear}>Confirm clear</button>
      </div>
    </div> : <div className="pref-actions">
      <button className="pref-primary" disabled={loading} onClick={onRefresh}><Mark name="refresh" />{loading ? "Refreshing…" : "Refresh now"}</button>
      {cache && <button disabled={loading} onClick={() => setConfirm(true)}><Mark name="trash" />Clear cache</button>}
    </div>}
    {notice && <p role="status">{notice}</p>}
  </Group>;
}

function Install({ install, setInstall }) {
  const [installed, setInstalled] = useState(() => window.matchMedia("(display-mode: standalone)").matches || navigator.standalone);
  const [message, setMessage] = useState("");
  useEffect(() => {
    const done = () => setInstalled(true);
    window.addEventListener("appinstalled", done);
    return () => window.removeEventListener("appinstalled", done);
  }, []);
  async function promptInstall() {
    setInstall(null);
    try {
      await install.prompt();
      const choice = await install.userChoice;
      if (choice.outcome === "accepted") setMessage("Installation requested.");
    } catch {
      setMessage("Use the browser menu to install GhanChi.");
    }
  }
  return <Group icon="phone" title="Install GhanChi">
    {installed ? <p>GhanChi is installed on this device.</p> : <>
      <p>Open your dashboard directly from your home screen or desktop.</p>
      {install ? <button className="pref-primary" onClick={promptInstall}><Mark name="download" />Install app</button> :
        <details><summary>How to install</summary>
          <p><strong>iPhone or iPad</strong> · In Safari, tap Share → Add to Home Screen.</p>
          <p><strong>Android or desktop</strong> · Open the browser menu and choose Install app or Add to Home Screen, if available.</p>
        </details>}
      {message && <p role="status">{message}</p>}
    </>}
  </Group>;
}

export default function Settings({ layout, dark, saveDark, hidden, saveHidden, autoHide, saveAutoHide, latestMonth, changeLatestMonth, failed, install, setInstall, ...data }) {
  const [checks, setChecks] = useState(false);
  return <div className="prefs">
    <div className="pref-heading"><h2>Settings</h2>
      <div className="pref-tabs" role="group" aria-label="Settings sections">
        <button aria-pressed={!checks} onClick={() => setChecks(false)}><Mark name="preferences" />Preferences</button>
        <button aria-pressed={checks} onClick={() => setChecks(true)}><Mark name="shield" />Data checks</button>
      </div>
      {!checks && <p>{failed ? "Changes apply to this session only. Browser storage is unavailable." : "Preferences apply to this browser."}</p>}
    </div>
    {checks ? <DataChecks rows={data.rows} latestMonth={latestMonth} /> : <>
    <Group icon="sun" title="Appearance">
      <div className="pref-themes" role="group" aria-label="Theme">
        {[[false,"Light","sun"],[true,"Dark","moon"],["system","System","system"]].map(([value,label,icon]) =>
          <button key={label} className={"preview-" + icon} aria-pressed={dark === value} onClick={() => saveDark(value)}>
            <span className="pref-preview" aria-hidden="true"><i /><i /><i /></span>
            <span><Mark name={icon} />{label}</span>
          </button>)}
      </div>
      <p>System follows your device’s light and dark settings.</p>
      {layout && <>
        <div className="ds-palettes" role="group" aria-label="Colour palette">
          {["Forest","Midnight","Ocean","Graphite"].map(name=><button key={name} data-tone={name} aria-pressed={layout.palette===name} onClick={()=>layout.changePalette(name)}>{name}</button>)}
        </div>
        <Switch label="Compact layout" value={layout.compact} save={layout.density}
          description="Tighten spacing to fit more activity on screen." />
        <Switch label="Remember last page" value={layout.remember} save={layout.toggle}
          description="Start on the last page you visited in this browser." />
      </>}
      <Switch label="Always show current month" value={latestMonth} save={changeLatestMonth}
        description="Start Overview, Analytics, Cards and Pivot on the latest month with expenses. You can still change the period." />
      {layout && <button type="button" className="back-design" onClick={layout.classic}>Use previous design</button>}
    </Group>
    <Group icon="shield" title="Privacy">
      <Switch label="Hide amounts" description="Mask amounts and rates on screen." value={hidden} save={saveHidden} />
      <Switch label="Hide when away" description="Hide amounts when you switch tabs or minimize the app. Turn off Hide amounts to reveal them again." value={autoHide} save={saveAutoHide} />
      <p>Labels and charts remain visible. These controls don’t restrict access to stored data or the API.</p>
    </Group>
    <Notifications reminders={data.reminders} rows={data.rows} hidden={hidden} autoHide={autoHide} />
    <DataSettings key={data.savedAt} {...data} />
    <Install install={install} setInstall={setInstall} />
    </>}
  </div>;
}
