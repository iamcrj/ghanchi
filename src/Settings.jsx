import { Choice } from "./modern/Controls";
import { useEffect, useState } from "react";
import { available, views, cacheStatus, clearExpenseCache } from "./expenses.js";
import "./Settings.css";
import DataChecks from "./DataChecks.jsx";

const icons = {
  preferences: "M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm6 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z",
  startup: "M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z",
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

function DataSettings({ profile, rows, savedAt, loading, onRefresh, configSavedAt, refreshingConfig, configBusy, onRefreshConfig }) {
  const [confirm, setConfirm] = useState(false);
  const [notice, setNotice] = useState("");
  const cache = cacheStatus(profile);
  const date = time => new Date(time).toLocaleString("en-IN", {dateStyle:"medium", timeStyle:"short"});
  function clear() {
    try {
      clearExpenseCache(profile);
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
      <button className="pref-primary" disabled={loading} onClick={onRefresh}><Mark name="refresh" />{loading && !refreshingConfig ? "Refreshing…" : "Refresh expenses"}</button>
      {cache && <button disabled={loading} onClick={() => setConfirm(true)}><Mark name="trash" />Clear cache</button>}
    </div>}
    {notice && <p role="status">{notice}</p>}
    {configSavedAt && <div className="pref-config">
      <strong>Configuration</strong>
      <p>Last refreshed {date(configSavedAt)}</p>
      <p>Update transaction options, card rules, permissions and expenses for {profile==="Combined"?"both profiles":profile}.</p>
      <button disabled={loading || configBusy} onClick={onRefreshConfig}>
        <Mark name="refresh" />{refreshingConfig ? "Updating…" : "Refresh configuration"}
      </button>
    </div>}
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

export default function Settings({ defaultView, saveView, onSignOut, layout, dark, saveDark, hidden, saveHidden, autoHide, saveAutoHide, idleMinutes,saveIdle, preference, changePeriod, validationPeriod, selectValidation, failed, install, setInstall, ...data }) {
  const [checks, setChecks] = useState(false);
  return <div className="prefs">
    <div className="pref-heading"><h2>Settings</h2>
      <div className="pref-tabs" role="group" aria-label="Settings sections">
        <button aria-pressed={!checks} onClick={() => setChecks(false)}><Mark name="preferences" />Preferences</button>
        <button aria-pressed={checks} onClick={() => setChecks(true)}><Mark name="shield" />Data checks</button>
      </div>
      {!checks && failed && <p role="status">Browser storage is unavailable. Changes apply to this session only.</p>}
    </div>
    {checks ? <DataChecks rows={data.rows} period={validationPeriod} onPeriod={selectValidation} /> : <>
    <Group icon="startup" title="When you open GhanChi">
      <div className="pref-defaults">
        <div>
          <Choice label="Default expense view" value={defaultView} change={saveView}
            options={views.map(name=>[name,name,!available(name)])}/>
          <p>Choose whose expenses open first on this device. Combined is read-only.</p>
          {!available("Ghanishtha") && <p>Set a separate expense API URL to enable Ghanishtha and Combined.</p>}
        </div>
        <div>
          <Choice label="Default viewing period" value={preference} change={changePeriod}
            options={[["year","Latest year"],["month","Latest month"],["previous","Previous month"],["all","All time"]]}/>
          <p>Dates follow the latest transaction in your selected view.</p>
        </div>
      </div>
      {layout && <Switch label="Remember last page" value={layout.remember} save={layout.toggle}
        description="Reopen the page you last visited." />}
    </Group>
    <Group icon="sun" title="Appearance">
      <div className="pref-themes" role="group" aria-label="Theme">
        {[[false,"Light","sun"],[true,"Dark","moon"],["system","System","system"]].map(([value,label,icon]) =>
          <button key={label} className={"preview-" + icon} aria-pressed={layout?.palette!=="OLED" && dark === value} onClick={() => {
            if(layout?.palette==="OLED")layout.changePalette("Forest");
            saveDark(value);
          }}>
            <span className="pref-preview" aria-hidden="true"><i /><i /><i /></span>
            <span><Mark name={icon} />{label}</span>
          </button>)}
      </div>

      {layout && <>
        <strong>Colour palette</strong>
        <div className="ds-palettes" role="group" aria-label="Colour palette">
          {["Forest","Midnight","Ocean","Graphite","Aurora","Sand","OLED"].map(name=><button key={name} data-tone={name} aria-pressed={layout.palette===name} onClick={()=>layout.changePalette(name)}>{name}</button>)}
        </div>
        {layout.palette==="OLED" && <p>OLED uses a black background. Choose an appearance above to return to Forest.</p>}
        <Switch label="Compact layout" value={layout.compact} save={layout.density}
          description="Tighten spacing to fit more activity on screen." />
      </>}
    </Group>
    <Group icon="shield" title="Privacy">
      <Switch label="Hide amounts" description="Hold a masked summary amount to reveal it until you release." value={hidden} save={saveHidden} />
      <Switch label="Hide when away" description="Hide amounts when you switch tabs or minimize the app." value={autoHide} save={saveAutoHide} />
      <Choice label="Hide amounts after inactivity" value={idleMinutes} change={saveIdle}
        options={[[0,"Off"],[1,"1 minute"],[5,"5 minutes"],[15,"15 minutes"],[30,"30 minutes"]]}/>
      <div className="pref-actions"><button onClick={onSignOut}>Sign out</button></div>
    </Group>
    <DataSettings key={data.savedAt} {...data} />
    <Install install={install} setInstall={setInstall} />
    </>}
  </div>;
}
