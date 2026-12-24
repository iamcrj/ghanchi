import { useState } from "react";
import Recurring from "./Recurring.jsx";
import Recap from "./Recap.jsx";
import Settings from "./Settings.jsx";


export function More({ rows, asOf, settings, recapYear, advanced }) {
  const [tab, setTab] = useState(recapYear ? "Year recap" : "Recurring");
  return <div className="redesign-more-panel">
    <div className="redesign-subtabs">
      {["Recurring", "Year recap", "Advanced reports", "Settings"].map(item =>
        <button key={item} aria-pressed={tab === item} onClick={() => setTab(item)}>{item}</button>)}
    </div>
    {tab === "Advanced reports" ? advanced : tab === "Settings" ? <Settings {...settings} rows={rows} /> :
      !rows.length ? <section>No expenses yet.</section> :
      tab === "Recurring" ? <Recurring rows={rows} asOf={asOf} /> : <Recap rows={rows} initialYear={recapYear} />}
  </div>;
}
