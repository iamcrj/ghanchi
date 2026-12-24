// Match the most specific sheet label first, then fall back to its category.
const icons = [
  ["petrol|fuel", "amber", "M3 21h12M5 21V4a1 1 0 0 1 1-1h7a1 1 0 0 1 1 1v17M5 10h9m0 3h1a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0V9l-4-4m2 2v3h2"],
  ["online groceries", "green", "M2 4h3l3 12h11l3-9H6m3 13h.2m8.8 0h.2M11 10h6m-3-3v6"],
  ["offline groceries|groceries", "green", "M2 10h20l-3 10H5zM6 10l4-7m8 7-4-7M9 14v3m6-3v3"],
  ["food delivery", "amber", "M3 16h18M5 16a7 7 0 0 1 14 0M12 9V6m-2 0h4M2 20h17M2 12h1"],
  ["dining out|dining|food", "amber", "M4 3v6a3 3 0 0 0 6 0V3M7 3v18M19 21V3q-5 3-5 11h5"],
  ["online shopping", "violet", "m3 7 9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M8 5l9 5v4"],
  ["offline shopping|shopping", "violet", "M4 8h16l1 13H3zM8 10V7a4 4 0 0 1 8 0v3"],
  ["electricity", "amber", "M14 2 4 14h7l-1 8 10-12h-7z"],
  ["gas", "amber", "M12 22C2 22 3 12 7 9l1 4Q14 8 11 2q6 3 6 9l2-2q6 12-7 13Z"],
  ["rent|home", "blue", "M2 11 12 3l10 8M5 9v12h5v-7h4v7h5V9"],
  ["medicines", "rose", "M4 13 13 4a5 5 0 0 1 7 7l-9 9a5 5 0 0 1-7-7ZM8 9l7 7"],
  ["hospital|medical|medical tests", "rose", "M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"],
  ["personal care", "rose", "M12 21Q1 20 2 9q8 1 10 12Zm0 0Q23 20 22 9q-8 1-10 12ZM8 11l4-8 4 8"],
  ["flights|flight", "blue", "m2 14 8-5V5a2 2 0 0 1 4 0v4l8 5v2l-8-2v4l2 2v1l-4-1-4 1v-1l2-2v-4l-8 2z"],
  ["metro|trains", "blue", "M5 5q0-3 7-3t7 3v11q0 2-2 2H7q-2 0-2-2ZM5 11h14m-11 3h.2m7.8 0h.2M8 18l-3 4m11-4 3 4"],
  ["cabs|auto|vehicle|travel|transport", "blue", "M3 17v-6l3-6h12l3 6v6H3ZM3 11h18M6 14h1m10 0h1M6 17v3m12-3v3"],
  ["vehicle service|maintenance", "amber", "M21 6a6 6 0 0 1-7 8l-7 7a3 3 0 0 1-4-4l7-7a6 6 0 0 1 8-7l-4 4 3 3z"],
  ["recharges", "blue", "M7 2h10v20H7zM11 18h2M10 9h4m-2-2v4"],
  ["subscriptions|ott|movies|entertainment|shows|comedy shows", "violet", "M3 5h18v13H3zM10 9l5 3-5 3zM8 21h8"],
];

const byLabel = new Map(icons.flatMap(([labels, tone, path]) =>
  labels.split("|").map(label => [label, { tone, path }])));

export default function TransactionIcon({ row }) {
  const { tone, path } = byLabel.get(row.subType?.toLowerCase()) ||
    byLabel.get(row.category.toLowerCase()) ||
    { tone: "violet", path: "M5 3h14v18l-4-2-3 2-3-2-4 2zM9 8h6m-6 5h4" };
  return <span className={`txn-icon txn-${tone}`} aria-hidden="true">
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d={path} />
    </svg>
  </span>;
}
