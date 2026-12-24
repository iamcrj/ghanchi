import { breakdown, format, summarize } from "./analytics.js";

export const topics = {
  month: "This month · Top 3 categories",
  category: "This month · One category",
  today: "Today’s spend",
  total: "All-time spend",
  cashback: "This month · Cashback",
};

// Use calendar dates so a clock change doesn't move tomorrow's reminder.
export function nextDue(rule, after) {
  const [hour, minute] = rule.time.split(":").map(Number);
  const base = new Date(after);
  for (let offset = 0; offset <= 31; offset++) {
    const date = new Date(base.getFullYear(), base.getMonth(), base.getDate() + offset, hour, minute);
    if (date <= base) continue;
    if (rule.frequency === "weekly" && date.getDay() !== rule.weekday) continue;
    if (rule.frequency === "monthly") {
      const lastDay = new Date(date.getFullYear(), date.getMonth()+1, 0).getDate();
      if (date.getDate() !== Math.min(rule.day, lastDay)) continue;
    }
    return date.getTime();
  }
}

export function digest(rows, rule, now, privateMode) {
  if (privateMode) return "Your spending summary is ready. Open GhanChi to review it.";
  const day = [now.getFullYear(), now.getMonth()+1, now.getDate()].map(n => String(n).padStart(2,"0")).join("-");
  const { topic, category } = rule;
  const selected = topic === "total" ? rows : rows.filter(row =>
    row.date <= day && row.date.startsWith(topic === "today" ? day : day.slice(0,7)) &&
    (topic !== "category" || row.category === category));
  const { spend, cashNet, cashback } = summarize(selected);
  const label = topic === "category" ? category + " this month" : topics[topic].split(" · ")[0];
  if (!selected.length) return label + " · No recorded expenses";
  if (topic === "cashback") return "This month · " + format(cashback) + " cashback on " + format(spend);
  const top = topic === "month" ? breakdown(selected, "category").slice(0,3).map(group => group.name + " " + format(group.spend)) : [];
  return [label + " · " + format(spend) + " gross · " + format(cashNet) + " net", ...top].join("\n");
}
